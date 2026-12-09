import type { CameraFacing, CaptionPosition, ThemeId } from '../types';

const OUTPUT_SIZE = 720;
const JPEG_QUALITY = 0.78;

export interface ViewfinderController {
  setFacing(facing: CameraFacing): void;
  setTheme(theme: ThemeId): void;
  setActive(active: boolean): void;
  advance(deltaSeconds: number): void;
  retryCamera(): void;
  captureCleanSquare(): string;
  destroy(): void;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSimulatedScene(
  ctx: CanvasRenderingContext2D,
  size: number,
  phase: number,
  facing: CameraFacing,
  theme: ThemeId,
  withReticle: boolean
): void {
  const isPink = theme === 'PASTEL_PINK';
  const grad = ctx.createLinearGradient(0, 0, size, size);
  if (facing === 'USER') {
    grad.addColorStop(0, isPink ? '#7c3f63' : '#2c3e50');
    grad.addColorStop(1, isPink ? '#d98fb3' : '#4a69bd');
  } else {
    grad.addColorStop(0, isPink ? '#5c2d4a' : '#1b262c');
    grad.addColorStop(0.55, isPink ? '#a85781' : '#324b5c');
    grad.addColorStop(1, isPink ? '#e2a3c1' : '#785a40');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const orbCount = 5;
  for (let i = 0; i < orbCount; i += 1) {
    const angle = phase * (0.7 + i * 0.15) + i * 1.25;
    const cx = size * (0.5 + 0.28 * Math.cos(angle));
    const cy = size * (0.5 + 0.28 * Math.sin(angle * 0.85));
    const radius = size * (0.12 + (i % 3) * 0.04);
    ctx.fillStyle = isPink
      ? `rgba(255, 224, 240, ${0.14 + (i % 2) * 0.08})`
      : `rgba(255, 210, 110, ${0.12 + (i % 2) * 0.07})`;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const plateX = size * 0.5 + Math.sin(phase) * (size * 0.035);
  const plateY = size * 0.54 + Math.cos(phase * 0.9) * (size * 0.025);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(plateX, plateY, size * 0.21, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isPink ? '#b8457a' : '#e08b36';
  ctx.beginPath();
  ctx.arc(plateX, plateY, size * 0.155, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isPink ? '#ffe4f1' : '#f9d59b';
  ctx.beginPath();
  ctx.arc(plateX - size * 0.04, plateY - size * 0.04, size * 0.042, 0, Math.PI * 2);
  ctx.fill();

  const barX = size * 0.16 + ((phase * 38) % (size * 0.52));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  drawRoundedRectPath(ctx, barX, size * 0.14, size * 0.16, size * 0.03, size * 0.015);
  ctx.fill();

  if (withReticle) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = Math.max(2, size * 0.005);
    const pad = size * 0.08;
    const arm = size * 0.07;
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [size - pad, pad, -1, 1],
      [pad, size - pad, 1, -1],
      [size - pad, size - pad, -1, -1]
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * arm);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * arm, cy);
      ctx.stroke();
    }
  }
}

export function createViewfinderController(
  canvas: HTMLCanvasElement,
  onCameraStatus?: (status: 'OK' | 'DENIED' | 'UNAVAILABLE') => void
): ViewfinderController {
  const ctx = canvas.getContext('2d');
  let facing: CameraFacing = 'ENVIRONMENT';
  let theme: ThemeId = 'DARK_LOCKET';
  let active = true;
  let phase = 0.4;
  let rafId = 0;
  let lastTs = 0;
  let videoEl: HTMLVideoElement | null = null;
  let stream: MediaStream | null = null;
  let destroyed = false;

  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;

  const stopStream = (): void => {
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
      videoEl = null;
    }
  };

  const tryStartCamera = (): void => {
    const proto = typeof window !== 'undefined' ? window.location.protocol : '';
    if (proto !== 'http:' && proto !== 'https:' && proto !== 'capacitor:') {
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onCameraStatus?.('UNAVAILABLE');
      return;
    }
    stopStream();
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: facing === 'USER' ? 'user' : 'environment' },
        audio: false
      })
      .then((mediaStream) => {
        if (destroyed) {
          for (const t of mediaStream.getTracks()) t.stop();
          return;
        }
        stream = mediaStream;
        const vid = document.createElement('video');
        vid.playsInline = true;
        vid.muted = true;
        vid.srcObject = mediaStream;
        void vid.play().catch(() => {});
        videoEl = vid;
        onCameraStatus?.('OK');
      })
      .catch((err: unknown) => {
        stopStream();
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          onCameraStatus?.('DENIED');
        } else {
          onCameraStatus?.('UNAVAILABLE');
        }
      });
  };

  const renderFrame = (withReticle: boolean): void => {
    if (!ctx) return;
    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const side = Math.min(vw, vh);
      const sx = (vw - side) / 2;
      const sy = (vh - side) / 2;
      ctx.drawImage(videoEl, sx, sy, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      return;
    }
    drawSimulatedScene(ctx, OUTPUT_SIZE, phase, facing, theme, withReticle);
  };

  const loop = (ts: number): void => {
    if (destroyed) return;
    if (lastTs === 0) lastTs = ts;
    const dt = Math.min(0.1, Math.max(0.008, (ts - lastTs) / 1000));
    lastTs = ts;
    if (active) {
      phase += dt * 1.1;
      renderFrame(true);
    }
    rafId = window.requestAnimationFrame(loop);
  };

  renderFrame(true);
  tryStartCamera();
  rafId = window.requestAnimationFrame(loop);

  return {
    setFacing(nextFacing: CameraFacing): void {
      if (facing !== nextFacing) {
        facing = nextFacing;
        tryStartCamera();
        renderFrame(true);
      }
    },
    setTheme(nextTheme: ThemeId): void {
      theme = nextTheme;
      renderFrame(true);
    },
    setActive(nextActive: boolean): void {
      active = nextActive;
      if (active) {
        renderFrame(true);
      }
    },
    advance(deltaSeconds: number): void {
      const step = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 1;
      phase += Math.max(0.35, step * 0.65);
      renderFrame(true);
    },
    retryCamera(): void {
      tryStartCamera();
    },
    captureCleanSquare(): string {
      const offscreen = document.createElement('canvas');
      offscreen.width = OUTPUT_SIZE;
      offscreen.height = OUTPUT_SIZE;
      const octx = offscreen.getContext('2d');
      if (octx) {
        if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
          const vw = videoEl.videoWidth;
          const vh = videoEl.videoHeight;
          const side = Math.min(vw, vh);
          octx.drawImage(
            videoEl,
            (vw - side) / 2,
            (vh - side) / 2,
            side,
            side,
            0,
            0,
            OUTPUT_SIZE,
            OUTPUT_SIZE
          );
        } else {
          drawSimulatedScene(octx, OUTPUT_SIZE, phase, facing, theme, false);
        }
      }
      return offscreen.toDataURL('image/jpeg', JPEG_QUALITY);
    },
    destroy(): void {
      destroyed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      stopStream();
    }
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh.'));
    img.src = src;
  });
}

export async function cropFileToSquareDataUrl(file: File): Promise<string> {
  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(rawUrl);
    const offscreen = document.createElement('canvas');
    offscreen.width = OUTPUT_SIZE;
    offscreen.height = OUTPUT_SIZE;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return '';
    const side = Math.min(img.naturalWidth || OUTPUT_SIZE, img.naturalHeight || OUTPUT_SIZE);
    const sx = ((img.naturalWidth || side) - side) / 2;
    const sy = ((img.naturalHeight || side) - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    return offscreen.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}

export async function bakePhotoWithCaption(
  imageDataUrl: string,
  compactAmountLabel: string,
  note: string,
  captionPosition: CaptionPosition
): Promise<string> {
  const offscreen = document.createElement('canvas');
  offscreen.width = OUTPUT_SIZE;
  offscreen.height = OUTPUT_SIZE;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return imageDataUrl;

  try {
    const img = await loadImage(imageDataUrl);
    ctx.drawImage(img, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  } catch {
    drawSimulatedScene(ctx, OUTPUT_SIZE, 0.5, 'ENVIRONMENT', 'DARK_LOCKET', false);
  }

  const amountText = compactAmountLabel.trim();
  const noteText = note.trim().slice(0, 60);

  if (amountText || noteText) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (captionPosition === 'BOTTOM') {
      const boxW = Math.min(620, OUTPUT_SIZE - 80);
      const boxH = noteText ? 104 : 74;
      const boxX = (OUTPUT_SIZE - boxW) / 2;
      const boxY = OUTPUT_SIZE - boxH - 36;
      ctx.fillStyle = 'rgba(15, 16, 20, 0.78)';
      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 36);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 42px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(amountText, OUTPUT_SIZE / 2, noteText ? boxY + 36 : boxY + boxH / 2, boxW - 40);

      if (noteText) {
        ctx.fillStyle = '#f3f4f6';
        ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(noteText, OUTPUT_SIZE / 2, boxY + 76, boxW - 44);
      }
    } else {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.76)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 4;

      if (amountText) {
        ctx.font = '800 90px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const yPos = noteText ? OUTPUT_SIZE * 0.46 : OUTPUT_SIZE * 0.5;
        ctx.strokeText(amountText, OUTPUT_SIZE / 2, yPos, OUTPUT_SIZE - 80);
        ctx.fillText(amountText, OUTPUT_SIZE / 2, yPos, OUTPUT_SIZE - 80);
      }

      if (noteText) {
        ctx.font = '700 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const yNote = amountText ? OUTPUT_SIZE * 0.57 : OUTPUT_SIZE * 0.5;
        ctx.strokeText(noteText, OUTPUT_SIZE / 2, yNote, OUTPUT_SIZE - 96);
        ctx.fillText(noteText, OUTPUT_SIZE / 2, yNote, OUTPUT_SIZE - 96);
      }
      ctx.restore();
    }
  }

  return offscreen.toDataURL('image/jpeg', JPEG_QUALITY);
}
