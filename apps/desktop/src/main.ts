import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { detectQuickFolders, listFolderImages } from './folderScanner';
import { LanSyncServer } from './lanSyncServer';
import { cleanupUsbTempDirs, listUsbDevices, pullUsbPhotos } from './usbScanner';

const isSmokeTest = process.argv.includes('--smoke-test');
let mainWindow: BrowserWindow | null = null;
const lanServer = new LanSyncServer();

function getWebDistIndex(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'web', 'index.html');
  }
  return path.join(__dirname, '..', '..', 'web', 'dist', 'index.html');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#09090B',
    show: !isSmokeTest,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#09090B',
      symbolColor: '#F2EDE4',
      height: 36,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const indexPath = getWebDistIndex();
  void mainWindow.loadFile(indexPath);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle('lumen:select-folder', async () => {
    const win = mainWindow;
    const result = win
      ? await dialog.showOpenDialog(win, {
          properties: ['openDirectory'],
          title: '选择相册文件夹',
        })
      : await dialog.showOpenDialog({
          properties: ['openDirectory'],
          title: '选择相册文件夹',
        });

    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true, files: [] };
    }
    const folderPath = result.filePaths[0];
    const files = await listFolderImages(folderPath);
    return { canceled: false, folderPath, files };
  });

  ipcMain.handle('lumen:detect-quick-folders', () => detectQuickFolders());
  ipcMain.handle('lumen:list-folder', (_e, folderPath: string) =>
    listFolderImages(folderPath)
  );
  ipcMain.handle('lumen:read-file-base64', async (_e, filePath: string) => {
    const buf = await fs.readFile(filePath);
    return buf.toString('base64');
  });

  ipcMain.handle('lumen:start-lan-sync', async () => {
    return lanServer.start({
      onPhoto: (photo) => {
        mainWindow?.webContents.send('lumen:lan-photo', photo);
      },
      onFinish: () => {
        mainWindow?.webContents.send('lumen:lan-finished');
      },
    });
  });

  ipcMain.handle('lumen:stop-lan-sync', () => lanServer.stop());
  ipcMain.handle('lumen:list-usb-devices', () => listUsbDevices());
  ipcMain.handle(
    'lumen:pull-usb-photos',
    (_e, opts?: { deviceId?: string; mode?: 'adb' | 'mtp'; year?: number | 'auto' | 'all'; max?: number }) =>
      pullUsbPhotos(opts ?? {})
  );
}

function httpRequest(
  url: string,
  method = 'GET',
  body?: string
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      url,
      {
        method,
        headers: body
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body),
            }
          : undefined,
      },
      (res) => {
        let text = '';
        res.on('data', (c) => (text += c.toString()));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, text }));
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runSmokeTest() {
  try {
    createWindow();
    const win = mainWindow!;
    await new Promise<void>((resolve) => {
      win.webContents.once('did-finish-load', () => resolve());
    });
    const title = await win.webContents.executeJavaScript('document.title');
    const hasBridge = await win.webContents.executeJavaScript(
      'Boolean(window.lumenDesktop && window.lumenDesktop.isDesktop)'
    );

    let received = 0;
    const session = await lanServer.start({
      onPhoto: () => {
        received += 1;
      },
      onFinish: () => {},
    });

    const health = await httpRequest(
      `http://127.0.0.1:${session.port}/api/health`
    );
    const syncPage = await httpRequest(
      `http://127.0.0.1:${session.port}/sync?token=${session.token}`
    );
    const upload = await httpRequest(
      `http://127.0.0.1:${session.port}/api/upload?token=${session.token}`,
      'POST',
      JSON.stringify({
        id: 'smoke-1',
        filename: 'IMG_20260814_190000.jpg',
        previewDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
        exif: { hasCameraExif: false },
      })
    );

    await lanServer.stop();
    const usbDevices = await listUsbDevices();
    const report = {
      ok:
        hasBridge === true &&
        health.status === 200 &&
        syncPage.status === 200 &&
        upload.status === 200 &&
        received === 1,
      title,
      hasBridge,
      healthStatus: health.status,
      syncPageStatus: syncPage.status,
      uploadStatus: upload.status,
      receivedCount: received,
      lanIp: session.ip,
      lanPort: session.port,
      usbDevices,
    };
    console.log('LUMEN_DESKTOP_SMOKE=' + JSON.stringify(report));
    app.exit(report.ok ? 0 : 1);
  } catch (err) {
    console.error('SMOKE_FAILED:', err);
    app.exit(1);
  }
}

app.whenReady().then(() => {
  registerIpc();
  if (isSmokeTest) {
    void runSmokeTest();
  } else {
    createWindow();
  }
});

app.on('window-all-closed', () => {
  void lanServer.stop();
  void cleanupUsbTempDirs();
  if (process.platform !== 'darwin') app.quit();
});
