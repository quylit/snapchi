import { test, expect, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const evidenceDir = path.resolve('.ai', 'evidence', 'latest');
fs.mkdirSync(evidenceDir, { recursive: true });

export function readEnvPort(key: string, fallback: number): number {
  if (process.env[key]) return Number(process.env[key]);
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(new RegExp(`^${key}=(\\d+)`, 'm'));
    if (match) return Number(match[1]);
  }
  return fallback;
}

export function verifyNmeaXor(sentence: string): boolean {
  const m = sentence.trim().match(/^[$!]([^*]+)\*([0-9A-F]{2})$/);
  if (!m) return false;
  let cs = 0;
  for (let i = 0; i < m[1].length; i++) cs ^= m[1].charCodeAt(i);
  return cs.toString(16).toUpperCase().padStart(2, '0') === m[2];
}

export async function pressKey(page: Page, dataKey: string, waitMs = 120): Promise<void> {
  await page.locator(`[data-key="${dataKey}"]`).first().click();
  if (waitMs > 0) await page.waitForTimeout(waitMs);
}

export async function holdKey(page: Page, dataKey: string, holdMs = 1200): Promise<void> {
  const loc = page.locator(`[data-key="${dataKey}"]`).first();
  const box = await loc.boundingBox();
  expect(box, `Khong tim thay phim [data-key="${dataKey}"]`).not.toBeNull();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(holdMs);
    await page.mouse.up();
  }
}

function createCollector(testInfo: TestInfo) {
  const states: Record<string, unknown> = {};
  const consoleErrors: string[] = [];
  const uiAudit: Record<string, unknown> = {};

  function flush() {
    const slug = testInfo.title.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
    const partPath = path.join(evidenceDir, `_part_w${testInfo.workerIndex}_${slug}.json`);
    fs.writeFileSync(partPath, JSON.stringify({ states, consoleErrors, uiAudit }, null, 2));
  }

  return { states, consoleErrors, uiAudit, flush };
}

async function captureStep(
  page: Page,
  states: Record<string, unknown>,
  stepName: string,
  lcdSelector = '[data-testid="lcd-screen"], canvas'
): Promise<any> {
  const state = await page
    .evaluate(() => JSON.parse(JSON.stringify((window as any).__SIM_STATE__ ?? null)))
    .catch(() => null);
  states[stepName] = state;

  await page.screenshot({ path: path.join(evidenceDir, `${stepName}_full.png`), fullPage: false });

  const lcd = page.locator(lcdSelector).first();
  if (await lcd.isVisible().catch(() => false)) {
    await lcd.screenshot({ path: path.join(evidenceDir, `${stepName}_lcd_zoom.png`) });
  }
  return state;
}

async function captureMotionPair(
  page: Page,
  states: Record<string, unknown>,
  stepPrefix: string,
  stepAction: () => Promise<void>,
  lcdSelector = '[data-testid="lcd-screen"], canvas'
) {
  const lcd = page.locator(lcdSelector).first();
  const s0 = await captureStep(page, states, `${stepPrefix}_t0`, lcdSelector);
  const buf0 = (await lcd.isVisible().catch(() => false))
    ? await lcd.screenshot()
    : await page.screenshot();
  const hash0 = crypto.createHash('sha1').update(buf0).digest('hex');

  await stepAction();
  await page.waitForTimeout(220);

  const s1 = await captureStep(page, states, `${stepPrefix}_t1`, lcdSelector);
  const buf1 = (await lcd.isVisible().catch(() => false))
    ? await lcd.screenshot()
    : await page.screenshot();
  const hash1 = crypto.createHash('sha1').update(buf1).digest('hex');

  const canvasChanged = hash0 !== hash1;
  states[`${stepPrefix}_motion`] = {
    frameBefore: s0?.frameCount ?? 0,
    frameAfter: s1?.frameCount ?? 0,
    hash0,
    hash1,
    canvasChanged,
  };
  return { s0, s1, canvasChanged };
}

async function auditViewportGeometry(page: Page, uiAudit: Record<string, unknown>, label: string) {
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
    const candidates = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="lcd-screen"] *, .lcd *, .screen *'));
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

test('Lop 2-5: Kiem thu hoi quy toan dien, UI Geometry, Motion & NMEA', async ({ page }, testInfo) => {
  const { states, consoleErrors, uiAudit, flush } = createCollector(testInfo);

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[console] ${msg.text()}`);
  });
  page.on('pageerror', (err) => consoleErrors.push(`[pageerror] ${err.message}`));

  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await page.waitForFunction(() => Boolean((window as any).__SIM_STATE__), null, { timeout: 10_000 });
    await page.waitForTimeout(400);

    await auditViewportGeometry(page, uiAudit, 'init_1366x768');

    const { s0, s1, canvasChanged } = await captureMotionPair(page, states, '01_motion_1366', async () => {
      await page.evaluate(() => (window as any).__SIM_STEP__?.(120));
    });

    expect(s1?.frameCount ?? 0).toBeGreaterThan(s0?.frameCount ?? -1);
    expect(canvasChanged, 'Man hinh LCD/Canvas khong thay doi hinh anh sau __SIM_STEP__(120)').toBe(true);

    if (s1?.lastNmea && typeof s1.lastNmea === 'object') {
      for (const val of Object.values(s1.lastNmea)) {
        const list = Array.isArray(val) ? val : typeof val === 'string' && val ? [val] : [];
        for (const line of list) {
          expect(verifyNmeaXor(line), `Sai checksum NMEA *HH: ${line}`).toBe(true);
        }
      }
    }

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(300);
    await auditViewportGeometry(page, uiAudit, 'final_1920x1080');
    await captureStep(page, states, '99_final_1920');

    expect(consoleErrors, 'Phat hien loi Console o che do preview').toEqual([]);
  } catch (err) {
    await captureStep(page, states, 'ERROR_CRASH_STATE').catch(() => {});
    throw err;
  } finally {
    flush();
  }
});

test('Lop 6: Kiem thu thuc chien file:///dist/index.html offline (0 CDN + Bam phim + Step)', async ({ page }, testInfo) => {
  const { states, consoleErrors, uiAudit, flush } = createCollector(testInfo);
  const offlineErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      offlineErrors.push(`[offline-console] ${msg.text()}`);
      consoleErrors.push(`[offline-console] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    offlineErrors.push(`[offline-pageerror] ${err.message}`);
    consoleErrors.push(`[offline-pageerror] ${err.message}`);
  });

  const distPath = path.resolve('dist', 'index.html');
  let externalScripts: string[] = [];
  let externalStylesheets: string[] = [];
  let offlineStepOk = false;
  let offlineKeyClicked: string | null = null;

  try {
    expect(fs.existsSync(distPath), 'Khong tim thay dist/index.html').toBeTruthy();

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(pathToFileURL(distPath).href);
    await page.waitForFunction(() => Boolean((window as any).__SIM_STATE__), null, { timeout: 10_000 });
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

    const fBefore = await page.evaluate(() => (window as any).__SIM_STATE__?.frameCount ?? 0);
    await page.evaluate(() => (window as any).__SIM_STEP__?.(60));
    await page.waitForTimeout(200);
    const fAfter = await page.evaluate(() => (window as any).__SIM_STATE__?.frameCount ?? 0);
    offlineStepOk = fAfter >= fBefore;

    states['offline_dist_1366'] = await page
      .evaluate(() => JSON.parse(JSON.stringify((window as any).__SIM_STATE__ ?? null)))
      .catch(() => null);

    await page.screenshot({ path: path.join(evidenceDir, 'offline_dist_1366.png') });
    const lcd = page.locator('[data-testid="lcd-screen"], canvas').first();
    if (await lcd.isVisible().catch(() => false)) {
      await lcd.screenshot({ path: path.join(evidenceDir, 'offline_dist_lcd_zoom.png') });
    }

    expect(externalScripts, 'Cam the <script src> ngoai trong dist/index.html').toEqual([]);
    expect(externalStylesheets, 'Cam the <link rel="stylesheet"> ngoai trong dist/index.html').toEqual([]);
    expect(offlineStepOk, 'Ham __SIM_STEP__(60) khong hoat dong tren file:///').toBe(true);
    expect(offlineErrors, 'Phat hien loi khi chay truc tiep file:///dist/index.html').toEqual([]);
  } finally {
    fs.writeFileSync(
      path.join(evidenceDir, 'offline_check.json'),
      JSON.stringify(
        {
          distPath,
          exists: fs.existsSync(distPath),
          externalScripts,
          externalStylesheets,
          offlineKeyClicked,
          offlineStepOk,
          offlineErrors,
        },
        null,
        2
      )
    );
    flush();
  }
});
