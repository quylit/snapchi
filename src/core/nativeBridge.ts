import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

interface SnapChiNativeMediaBridge {
  saveImageToGallery: (base64Data: string, filename: string) => string;
}

export type SaveImageResult = 'GALLERY' | 'DOCUMENTS' | 'IOS_SHARE' | 'SHARED' | 'SAVED' | 'CANCELLED';
export type SaveTextResult = 'DOCUMENTS' | 'SHARED' | 'SAVED' | 'CANCELLED';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isIosWeb(): boolean {
  if (isNativeAndroid()) return false;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isClassicIos = /iPad|iPhone|iPod/i.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
  return isClassicIos || isIpadOs;
}

export function isInAppBrowser(): boolean {
  if (isNativeAndroid()) return false;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|musical_ly/i.test(ua);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const nav = navigator as Navigator & { standalone?: boolean };
    if (nav.standalone === true) return true;
    return window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  } catch {
    return false;
  }
}

function getNativeMediaBridge(): SnapChiNativeMediaBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as Window & { SnapChiMedia?: SnapChiNativeMediaBridge }).SnapChiMedia;
  if (candidate && typeof candidate.saveImageToGallery === 'function') {
    return candidate;
  }
  return null;
}

function triggerWebDownload(url: string, filename: string, revoke = false): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (revoke) {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function extractBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

export async function saveOrShareImage(
  dataUrl: string,
  filename: string,
  mode: 'SAVE' | 'SHARE',
  title: string
): Promise<SaveImageResult> {
  if (isNativeAndroid()) {
    const base64 = extractBase64(dataUrl);
    if (mode === 'SAVE') {
      try {
        const mediaBridge = getNativeMediaBridge();
        if (mediaBridge) {
          const res = mediaBridge.saveImageToGallery(base64, filename);
          if (typeof res === 'string' && res.startsWith('OK:')) {
            return 'GALLERY';
          }
        }
      } catch {
        // Fallback to Documents/SnapChi below
      }
      try {
        await Filesystem.writeFile({
          path: `SnapChi/${filename}`,
          data: base64,
          directory: Directory.Documents,
          recursive: true,
        });
        return 'DOCUMENTS';
      } catch {
        // Fallback to web download if native plugin fails
      }
    } else {
      try {
        const written = await Filesystem.writeFile({
          path: filename,
          data: base64,
          directory: Directory.Cache,
        });
        await Share.share({
          title,
          url: written.uri,
          dialogTitle: title,
        });
        return 'SHARED';
      } catch {
        // Fallback to web share/download
      }
    }
  }

  const preferIosPhotoShare = mode === 'SAVE' && isIosWeb();
  if (
    (mode === 'SHARE' || preferIosPhotoShare) &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return preferIosPhotoShare ? 'IOS_SHARE' : 'SHARED';
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'CANCELLED';
      }
      // Fallback to download
    }
  }

  triggerWebDownload(dataUrl, filename);
  return 'SAVED';
}

export async function saveOrShareTextFile(
  content: string,
  filename: string,
  mode: 'SAVE' | 'SHARE',
  title: string
): Promise<SaveTextResult> {
  if (isNativeAndroid()) {
    try {
      if (mode === 'SHARE') {
        const written = await Filesystem.writeFile({
          path: filename,
          data: content,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({
          title,
          url: written.uri,
          dialogTitle: title,
        });
        return 'SHARED';
      }
      await Filesystem.writeFile({
        path: `SnapChi/${filename}`,
        data: content,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      return 'DOCUMENTS';
    } catch {
      // Fallback to web download
    }
  }

  if (mode === 'SHARE' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([content], filename, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return 'SHARED';
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'CANCELLED';
      }
      // Fallback to download
    }
  }

  const blob = new Blob([content], { type: 'application/json' });
  const blobUrl = URL.createObjectURL(blob);
  triggerWebDownload(blobUrl, filename, true);
  return 'SAVED';
}

export function registerAndroidBackHandler(onBack: () => boolean): () => void {
  if (!isNativeAndroid()) {
    return () => {};
  }
  let removeFn: (() => void) | null = null;
  void CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.exitApp();
    }
  }).then((handle) => {
    removeFn = () => {
      void handle.remove();
    };
  });
  return () => {
    if (removeFn) {
      removeFn();
      removeFn = null;
    }
  };
}
