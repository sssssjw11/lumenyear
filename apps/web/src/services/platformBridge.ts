export interface SyncedPhotoEvent {
  id: string;
  filename: string;
  previewDataUrl: string;
  thumbDataUrl?: string;
  exifHeaderBase64?: string;
  exif?: {
    capturedAt?: string;
    width?: number;
    height?: number;
    cameraMake?: string;
    cameraModel?: string;
    focalLength35mm?: number;
    aperture?: number;
    shutterSpeed?: string;
    iso?: number;
    gps?: { lat: number; lng: number };
    hasCameraExif?: boolean;
  };
}

export interface LanSyncInfo {
  url: string;
  qrDataUrl: string;
  ip: string;
  port: number;
  token: string;
  receivedCount: number;
}

export interface UsbPhoneDevice {
  id: string;
  name: string;
  mode: 'adb' | 'mtp';
}

export interface LumenDesktopBridge {
  isDesktop: true;
  selectFolderAndListFiles: () => Promise<{
    canceled: boolean;
    folderPath?: string;
    files: Array<{ name: string; path: string; size: number; lastModified: number }>;
  }>;
  detectQuickFolders: () => Promise<Array<{ label: string; path: string }>>;
  listFolderFiles: (folderPath: string) => Promise<
    Array<{ name: string; path: string; size: number; lastModified: number }>
  >;
  readFileBase64: (filePath: string) => Promise<string>;
  startLanSync: () => Promise<LanSyncInfo>;
  stopLanSync: () => Promise<void>;
  listUsbDevices: () => Promise<UsbPhoneDevice[]>;
  pullUsbPhotos: (options?: {
    deviceId?: string;
    mode?: 'adb' | 'mtp';
    year?: number | 'auto' | 'all';
    max?: number;
  }) => Promise<{
    ok: boolean;
    deviceName?: string;
    mode?: 'adb' | 'mtp';
    files: Array<{ name: string; path: string; size: number; lastModified: number }>;
    error?: string;
  }>;
  onLanSyncPhoto: (cb: (photo: SyncedPhotoEvent) => void) => () => void;
  onLanSyncFinished: (cb: () => void) => () => void;
}

export interface LumenGalleryPluginLike {
  getPhotosByYear: (options: { year?: number; limit?: number }) => Promise<{
    photos: SyncedPhotoEvent[];
    permissionDenied?: boolean;
  }>;
}

declare global {
  interface Window {
    lumenDesktop?: LumenDesktopBridge;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        LumenGallery?: LumenGalleryPluginLike;
      };
    };
  }
}

export function getDesktopBridge(): LumenDesktopBridge | undefined {
  return window.lumenDesktop;
}

export function getNativeGalleryPlugin(): LumenGalleryPluginLike | undefined {
  if (
    window.Capacitor?.isNativePlatform?.() &&
    window.Capacitor?.Plugins?.LumenGallery
  ) {
    return window.Capacitor.Plugins.LumenGallery;
  }
  return undefined;
}

export function detectPlatform(): 'desktop' | 'mobile-native' | 'web' {
  if (getDesktopBridge()) return 'desktop';
  if (getNativeGalleryPlugin()) return 'mobile-native';
  return 'web';
}

/** 通用文件下载触发器（Web / Electron 均可用） */
export function triggerDownload(
  content: Blob | string,
  filename: string,
  mimeType = 'application/octet-stream'
) {
  const blob =
    typeof content === 'string'
      ? new Blob([content], { type: mimeType })
      : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
