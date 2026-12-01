import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

function readPreviewPort(): number {
  if (process.env.PREVIEW_PORT) return Number(process.env.PREVIEW_PORT);
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(/^PREVIEW_PORT=(\d+)/m);
    if (match) return Number(match[1]);
  }
  return 4201;
}

const previewPort = readPreviewPort();

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  testIgnore: [/unit\.(test|spec)\.ts$/, /\.vitest\.ts$/, /\/unit\//, /\\unit\\/],
  workers: 2,
  fullyParallel: true,
  retries: 0,
  timeout: 120_000,
  globalSetup: './tests/qa-lock.mjs',
  globalTeardown: './tests/qa-teardown.mjs',
  use: {
    baseURL: `http://127.0.0.1:${previewPort}`,
    headless: true,
    trace: 'retain-on-failure',
    video: {
      mode: 'on',
      size: { width: 1366, height: 768 },
    },
    launchOptions: {
      slowMo: 60,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--autoplay-policy=no-user-gesture-required',
        '--use-gl=angle',
        '--use-angle=d3d11',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--enable-gpu-rasterization',
        '--enable-zero-copy',
      ],
    },
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${previewPort} --strictPort`,
    url: `http://127.0.0.1:${previewPort}`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
