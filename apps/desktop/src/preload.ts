import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('lumenDesktop', {
  isDesktop: true,
  selectFolderAndListFiles: () => ipcRenderer.invoke('lumen:select-folder'),
  detectQuickFolders: () => ipcRenderer.invoke('lumen:detect-quick-folders'),
  listFolderFiles: (folderPath: string) =>
    ipcRenderer.invoke('lumen:list-folder', folderPath),
  readFileBase64: (filePath: string) =>
    ipcRenderer.invoke('lumen:read-file-base64', filePath),
  startLanSync: () => ipcRenderer.invoke('lumen:start-lan-sync'),
  stopLanSync: () => ipcRenderer.invoke('lumen:stop-lan-sync'),
  listUsbDevices: () => ipcRenderer.invoke('lumen:list-usb-devices'),
  pullUsbPhotos: (options?: {
    deviceId?: string;
    mode?: 'adb' | 'mtp';
    year?: number | 'auto' | 'all';
    max?: number;
  }) => ipcRenderer.invoke('lumen:pull-usb-photos', options ?? {}),
  onLanSyncPhoto: (cb: (photo: unknown) => void) => {
    const listener = (_: Electron.IpcRendererEvent, photo: unknown) => cb(photo);
    ipcRenderer.on('lumen:lan-photo', listener);
    return () => ipcRenderer.removeListener('lumen:lan-photo', listener);
  },
  onLanSyncFinished: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('lumen:lan-finished', listener);
    return () => ipcRenderer.removeListener('lumen:lan-finished', listener);
  },
});
