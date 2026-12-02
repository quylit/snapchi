import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Page, expect } from '@playwright/test';

export interface SimAudioState {
  beepCount?: number;
  alarmActive?: boolean;
}

export interface SimStateSnapshot {
  frameCount?: number;
  audio?: SimAudioState;
  [key: string]: unknown;
}

type SimWindow = {
  __SIM_STATE__?: SimStateSnapshot;
  __SIM_STEP__?: (dtSec: number) => void;
};

export async function pressKey(page: Page, dataKey: string, waitMs = 120): Promise<void> {
  await page.locator(`[data-key="${dataKey}"]`).first().click();
  if (waitMs > 0) await page.waitForTimeout(waitMs);
}

export async function auditViewportGeometry(
  page: Page,
  uiAudit: Record<string, unknown>,
  label: string
) {
  const report = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sw = document.documentElement.scrollWidth;
    const sh = document.documentElement.scrollHeight;

    const blockedKeys: string[] = [];
    const clippedKeys: string[] = [];
    const keyEls = Array.from(document.querySelectorAll<HTMLElement>('[data-key]'));

    for (const el of keyEls) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const keyId = el.getAttribute('data-key') || 'UNKNOWN';
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
        clippedKeys.push(`${keyId}(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`);
        continue;
      }
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && !el.contains(topEl) && !topEl.contains(el)) {
        blockedKeys.push(`${keyId}<-${topEl.tagName}.${topEl.className}`);
      }
    }

    const leafBoxes: { text: string; r: DOMRect }[] = [];
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>('[data-testid="lcd-screen"] *, .lcd *, .screen *')
    );
    for (const el of candidates) {
      if (el.children.length > 0) continue;
      const txt = (el.textContent || '').trim();
      if (!txt) continue;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 2 && r.height > 2) leafBoxes.push({ text: txt.slice(0, 24), r });
    }

    const overlapPairs: string[] = [];
    for (let i = 0; i < leafBoxes.length; i++) {
      for (let j = i + 1; j < leafBoxes.length; j++) {
        const a = leafBoxes[i].r;
        const b = leafBoxes[j].r;
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const area = ix * iy;
        const minArea = Math.min(a.width * a.height, b.width * b.height);
        if (minArea > 0 && area / minArea > 0.22) {
          overlapPairs.push(`"${leafBoxes[i].text}" <> "${leafBoxes[j].text}"`);
        }
      }
    }

    return {
      viewport: `${vw}x${vh}`,
      scrollSize: `${sw}x${sh}`,
      overflowX: sw > vw + 1,
      overflowY: sh > vh + 1,
      visibleKeyCount: keyEls.length,
      clippedKeys,
      blockedKeys,
      overlapPairs,
    };
  });

  uiAudit[label] = report;
  expect(report.overflowX, `[${label}] Tran chieu ngang (${report.scrollSize} > ${report.viewport})`).toBe(false);
  expect(report.overflowY, `[${label}] Tran chieu doc (${report.scrollSize} > ${report.viewport})`).toBe(false);
  expect(report.clippedKeys, `[${label}] Phim cung bi cat ngoai khung hinh`).toEqual([]);
  expect(report.blockedKeys, `[${label}] Phim cung bi phan tu khac che khuat`).toEqual([]);
  expect(report.overlapPairs, `[${label}] Phat hien chu DOM de len nhau`).toEqual([]);
  return report;
}

export function assertAudioTelemetry(state: SimStateSnapshot | null | undefined, contextLabel: string): void {
  expect(state?.audio, `[${contextLabel}] Thieu truong .audio trong __SIM_STATE__`).toBeTruthy();
  expect(typeof state?.audio?.beepCount, `[${contextLabel}] .audio.beepCount phai la so`).toBe('number');
  expect(typeof state?.audio?.alarmActive, `[${contextLabel}] .audio.alarmActive phai la boolean`).toBe('boolean');
}

export interface OfflineAuditOptions {
  distPath?: string;
  evidenceDir?: string;
  lcdSelector?: string;
  paletteKey?: string;
}

export async function runOfflineFileAudit(page: Page, opts: OfflineAuditOptions = {}) {
  const distPath = opts.distPath ?? path.resolve('dist', 'index.html');
  const evidenceDir = opts.evidenceDir ?? path.resolve('.ai', 'evidence', 'latest');
  const lcdSelector = opts.lcdSelector ?? '[data-testid="lcd-screen"], canvas';
  fs.mkdirSync(evidenceDir, { recursive: true });

  const uiAudit: Record<string, unknown> = {};
  const offlineErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') offlineErrors.push(`[offline-console] ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    offlineErrors.push(`[offline-pageerror] ${err.message}`);
  });

  let externalScripts: string[] = [];
  let externalStylesheets: string[] = [];
  let offlineKeyClicked: string | null = null;
  let offlinePaletteClicked: string | null = null;
  let offlineStepOk = false;
  let state: SimStateSnapshot | null = null;

  try {
    expect(fs.existsSync(distPath), 'Khong tim thay dist/index.html').toBeTruthy();

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(pathToFileURL(distPath).href);
    await page.waitForFunction(() => Boolean((window as unknown as SimWindow).__SIM_STATE__), null, {
      timeout: 10_000,
    });
    await page.waitForTimeout(400);

    const domLinks = await page.evaluate(() => ({
      scripts: Array.from(document.querySelectorAll('script[src]')).map((el) => el.getAttribute('src') || ''),
      links: Array.from(document.querySelectorAll('link[rel="stylesheet"][href]')).map(
        (el) => el.getAttribute('href') || ''
      ),
    }));
    externalScripts = domLinks.scripts;
    externalStylesheets = domLinks.links;

    await auditViewportGeometry(page, uiAudit, 'offline_1366x768');

    const safeKey = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll<HTMLElement>('[data-key]'));
      for (const el of els) {
        const k = el.getAttribute('data-key') || '';
        const r = el.getBoundingClientRect();
        if (r.width > 8 && r.height > 8 && !/^(PWR|OFF|POWER)$/i.test(k)) return k;
      }
      return null;
    });

    if (safeKey) {
      await pressKey(page, safeKey, 150);
      offlineKeyClicked = safeKey;
    }

    const palKey =
      opts.paletteKey ??
      (await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll<HTMLElement>('[data-key]'));
        for (const el of els) {
          const k = el.getAttribute('data-key') || '';
          const r = el.getBoundingClientRect();
          if (r.width > 8 && r.height > 8 && /(BRILL|PALETTE|THEME|DAY_NIGHT)/i.test(k)) return k;
        }
        return null;
      }));

    if (palKey) {
      await pressKey(page, palKey, 150);
      offlinePaletteClicked = palKey;
    }

    const fBefore = await page.evaluate(() => (window as unknown as SimWindow).__SIM_STATE__?.frameCount ?? 0);
    await page.evaluate(() => (window as unknown as SimWindow).__SIM_STEP__?.(60));
    await page.waitForTimeout(220);
    const fAfter = await page.evaluate(() => (window as unknown as SimWindow).__SIM_STATE__?.frameCount ?? 0);
    offlineStepOk = fAfter > fBefore;

    state = await page
      .evaluate(() => JSON.parse(JSON.stringify((window as unknown as SimWindow).__SIM_STATE__ ?? null)) as SimStateSnapshot | null)
      .catch(() => null);

    await page.screenshot({ path: path.join(evidenceDir, 'offline_dist_1366.png') });
    const lcd = page.locator(lcdSelector).first();
    if (await lcd.isVisible().catch(() => false)) {
      await lcd.screenshot({ path: path.join(evidenceDir, 'offline_dist_lcd_zoom.png') });
    }

    expect(externalScripts, 'Cam the <script src> ngoai trong dist/index.html').toEqual([]);
    expect(externalStylesheets, 'Cam the <link rel="stylesheet"> ngoai trong dist/index.html').toEqual([]);
    expect(offlineStepOk, 'Ham __SIM_STEP__(60) khong tang frameCount tren file:///').toBe(true);
    expect(offlineErrors, 'Phat hien loi khi chay truc tiep file:///dist/index.html').toEqual([]);
  } finally {
    const offlineCheck = {
      distPath,
      exists: fs.existsSync(distPath),
      externalScripts,
      externalStylesheets,
      offlineKeyClicked,
      offlinePaletteClicked,
      offlineStepOk,
      offlineErrors,
    };
    fs.writeFileSync(path.join(evidenceDir, 'offline_check.json'), JSON.stringify(offlineCheck, null, 2));
  }

  return { uiAudit, state };
}
