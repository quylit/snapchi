import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, rx, ry, rw, rh, rad) {
  const cx = Math.max(rx + rad, Math.min(x, rx + rw - rad));
  const cy = Math.max(ry + rad, Math.min(y, ry + rh - rad));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function renderSnapChiIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size / 512;

  for (let py = 0; py < size; py += 1) {
    const y = py / s;
    for (let px = 0; px < size; px += 1) {
      const x = px / s;
      const t = Math.max(0, Math.min(1, (x + y) / 1024));

      // Background gradient (#ff6b9d -> #e14b80 -> #7c2ae8)
      let r;
      let g;
      let b;
      if (t < 0.55) {
        const lt = t / 0.55;
        r = lerp(255, 225, lt);
        g = lerp(107, 75, lt);
        b = lerp(157, 128, lt);
      } else {
        const lt = (t - 0.55) / 0.45;
        r = lerp(225, 124, lt);
        g = lerp(75, 42, lt);
        b = lerp(128, 232, lt);
      }

      // White camera body + top viewfinder bump
      const inBody = inRoundedRect(x, y, 78, 138, 356, 248, 56);
      const inBump = y >= 100 && y <= 144 && x >= 186 && x <= 326 && inRoundedRect(x, y, 186, 100, 140, 54, 18);
      if (inBody || inBump) {
        r = 252;
        g = 250;
        b = 253;
      }

      // Pink flash dot (top right) & gold dot (top left)
      const dFlash = Math.hypot(x - 374, y - 192);
      if (dFlash <= 16) {
        r = 255;
        g = 107;
        b = 157;
      }
      const dGoldDot = Math.hypot(x - 130, y - 188);
      if (dGoldDot <= 11) {
        r = 255;
        g = 213;
        b = 79;
      }

      // Camera lens outer dark circle + gold ring + inner dot
      const dLens = Math.hypot(x - 256, y - 262);
      if (dLens <= 82) {
        r = 36;
        g = 25;
        b = 33;
      }
      if (dLens >= 58 && dLens <= 70) {
        r = 255;
        g = 202;
        b = 58;
      }
      if (dLens <= 24) {
        r = 255;
        g = 255;
        b = 255;
      }
      if (dLens <= 12) {
        r = 225;
        g = 75;
        b = 128;
      }

      const idx = (py * size + px) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

const outDir = path.resolve('public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon-180.png'), renderSnapChiIcon(180));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderSnapChiIcon(512));
console.log('Generated public/icon-180.png and public/icon-512.png');
