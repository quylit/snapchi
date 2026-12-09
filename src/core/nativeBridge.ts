import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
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
): Promise<'SAVED' | 'SHARED'> {
  if (isNativeAndroid()) {
    try {
      const base64 = extractBase64(dataUrl);
      const directory = mode === 'SHARE' ? Directory.Cache : Directory.Documents;
      const written = await Filesystem.writeFile({
        path: filename,
        data: base64,
        directory,
      });
      if (mode === 'SHARE') {
        await Share.share({
          title,
          url: written.uri,
          dialogTitle: title,
        });
        return 'SHARED';
      }
      return 'SAVED';
    } catch {
      // Fallback to web download if native plugin fails
    }
  }

  if (mode === 'SHARE' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return 'SHARED';
      }
    } catch {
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
): Promise<'SAVED' | 'SHARED'> {
  if (isNativeAndroid()) {
    try {
      const directory = mode === 'SHARE' ? Directory.Cache : Directory.Documents;
      const written = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory,
        encoding: Encoding.UTF8,
      });
      if (mode === 'SHARE') {
        await Share.share({
          title,
          url: written.uri,
          dialogTitle: title,
        });
        return 'SHARED';
      }
      return 'SAVED';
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
    } catch {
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
