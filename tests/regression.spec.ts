import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { pathToFileURL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Page, type TestInfo, expect, test } from '@playwright/test';
import {
  type SimStateSnapshot,
  assertAudioTelemetry,
  auditViewportGeometry,
  pressKey,
} from './qa-helpers';

const evidenceDir = path.resolve('.ai', 'evidence', 'latest');
fs.mkdirSync(evidenceDir, { recursive: true });

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR4nGP8z8DAwMDAxAAG/wH+un6pAAAAAElFTkSuQmCC',
  'base64'
);

interface MailocketHabitStats {
  recordedDaysCount: number;
  withinBudgetDaysCount: number;
  longestKeepWalletStreak: number;
  currentKeepWalletStreak: number;
}

interface MailocketSimState extends SimStateSnapshot {
  frameCount: number;
  audio: { beepCount: number; alarmActive: boolean };
  activeView: string;
  summarySubView: string;
  selectedWeek: number;
  viewedMonthKey: string;
  historyFilterDate: string | null;
  summaryMoreOpen: boolean;
  captureStage: string;
  theme: string;
  paletteMode: string;
  customBgActive: boolean;
  guideOpen: boolean;
  expensesCount: number;
  smallWinsCount: number;
  mottoVi: string;
  habitStats: MailocketHabitStats;
  totals: { day: number; week: number; month: number };
  monthlyBudget: number;
  budgetStatus: string;
  ocrStatus: string;
  online: boolean;
  simTime: number;
  selectedCategory: string;
  filterCategory: string;
  filterTodayOnly: boolean;
  captionPosition: string;
  cameraFacing: string;
  lastToastVi: string;
}

type MailocketWindow = {
  __SIM_STATE__?: MailocketSimState;
  __SIM_STEP__?: (dtSec: number) => void;
};

function readEnvPort(key: string, fallback: number): number {
  if (process.env[key]) return Number(process.env[key]);
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(new RegExp(`^${key}=(\\d+)`, 'm'));
    if (match) return Number(match[1]);
  }
  return fallback;
}

async function readSimState(page: Page): Promise<MailocketSimState> {
  const raw = await page.evaluate(() => {
    const st = (window as unknown as MailocketWindow).__SIM_STATE__;
    return st ? (JSON.parse(JSON.stringify(st)) as MailocketSimState) : null;
  });
  expect(raw, 'Khong doc duoc window.__SIM_STATE__').not.toBeNull();
  return raw!;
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

async function collectSeenDataKeys(page: Page, bucket: Set<string>): Promise<void> {
  const keys = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-key]'))
      .map((el) => el.getAttribute('data-key') || '')
      .filter(Boolean)
  );
  for (const k of keys) bucket.add(k);
}

async function captureStep(
  page: Page,
  states: Record<string, unknown>,
  stepName: string,
  lcdSelector = '[data-testid="lcd-screen"], canvas'
): Promise<MailocketSimState | null> {
  const state = await page
    .evaluate(() => {
      const st = (window as unknown as MailocketWindow).__SIM_STATE__;
      return st ? (JSON.parse(JSON.stringify(st)) as MailocketSimState) : null;
    })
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
  stepAction: () => Promise<void>
) {
  const camCanvas = page.locator('[data-testid="camera-canvas"]').first();
  const lcd = page.locator('[data-testid="lcd-screen"]').first();

  const s0 = await captureStep(page, states, `${stepPrefix}_t0`);
  const buf0 = (await camCanvas.isVisible().catch(() => false))
    ? await camCanvas.screenshot()
    : await lcd.screenshot();
  const hash0 = crypto.createHash('sha1').update(buf0).digest('hex');

  await stepAction();
  await page.waitForTimeout(220);

  const s1 = await captureStep(page, states, `${stepPrefix}_t1`);
  const buf1 = (await camCanvas.isVisible().catch(() => false))
    ? await camCanvas.screenshot()
    : await lcd.screenshot();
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

async function runAxeAudit(page: Page, uiAudit: Record<string, unknown>, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  uiAudit[label] = {
    totalViolations: results.violations.length,
    severeCount: severe.length,
    severeViolations: severe.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => n.html),
    })),
  };
  expect(severe, `[${label}] Vi pham WCAG 2.2 AA critical/serious`).toEqual([]);
}

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(payload.length, 2);
  return Buffer.concat([header, payload]);
}

test('Lop 2-4: UI Geometry, Axe WCAG, Full Screen/Theme Sweep, Motion & Audio', async ({ page }, testInfo) => {
  const { states, consoleErrors, uiAudit, flush } = createCollector(testInfo);
  const seenKeys = new Set<string>();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[console] ${msg.text()}`);
  });
  page.on('pageerror', (err) => consoleErrors.push(`[pageerror] ${err.message}`));

  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await page.waitForFunction(() => Boolean((window as unknown as MailocketWindow).__SIM_STATE__), null, {
      timeout: 10_000,
    });
    await page.waitForTimeout(300);

    const initState = await readSimState(page);
    assertAudioTelemetry(initState, 'init_dark_locket');
    expect(initState.activeView).toBe('CAPTURE');
    expect(initState.captureStage).toBe('VIEWFINDER');
    expect(initState.theme).toBe('DARK_LOCKET');
    expect(initState.paletteMode).toBe('NIGHT');
    expect(initState.audio.alarmActive).toBe(false);

    await collectSeenDataKeys(page, seenKeys);
    await auditViewportGeometry(page, uiAudit, 'capture_1366x768_guide_closed');
    await runAxeAudit(page, uiAudit, 'axe_capture_dark_locket');
    await captureStep(page, states, '01_capture_viewfinder_dark');

    // Lop 4: Motion pair t0 -> __SIM_STEP__(120) -> t1
    const { s0, s1, canvasChanged } = await captureMotionPair(page, states, '02_motion_1366', async () => {
      await page.evaluate(() => (window as unknown as MailocketWindow).__SIM_STEP__?.(120));
    });
    expect(s1?.frameCount ?? 0).toBeGreaterThan(s0?.frameCount ?? -1);
    expect(canvasChanged, 'Canvas camera-canvas khong thay doi pixel sau __SIM_STEP__(120)').toBe(true);

    // GUIDE_TOGGLE Docked Flex Panel + CAMERA_FLIP
    await pressKey(page, 'GUIDE_TOGGLE', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).guideOpen).toBe(true);
    await auditViewportGeometry(page, uiAudit, 'capture_1366x768_guide_open');
    await captureStep(page, states, '03_capture_guide_open');
    await pressKey(page, 'GUIDE_TOGGLE', 120);
    expect((await readSimState(page)).guideOpen).toBe(false);

    const facingBefore = (await readSimState(page)).cameraFacing;
    await pressKey(page, 'CAMERA_FLIP', 120);
    expect((await readSimState(page)).cameraFacing).not.toBe(facingBefore);
    await pressKey(page, 'CAMERA_FLIP', 120);

    // SHUTTER_CAPTURE -> RETAKE_PHOTO -> SHUTTER_CAPTURE -> COMPOSE Expense #1 (800k, Bun bo)
    const beepBeforeShutter = (await readSimState(page)).audio.beepCount;
    await pressKey(page, 'SHUTTER_CAPTURE', 160);
    await collectSeenDataKeys(page, seenKeys);
    const afterShutter = await readSimState(page);
    expect(afterShutter.captureStage).toBe('COMPOSE');
    expect(afterShutter.audio.beepCount).toBeGreaterThan(beepBeforeShutter);

    await pressKey(page, 'RETAKE_PHOTO', 140);
    expect((await readSimState(page)).captureStage).toBe('VIEWFINDER');
    await pressKey(page, 'SHUTTER_CAPTURE', 160);
    expect((await readSimState(page)).captureStage).toBe('COMPOSE');

    await page.locator('[data-key="AMOUNT_INPUT"]').fill('800k');
    await page.locator('[data-key="NOTE_INPUT"]').fill('Bún bò');

    await pressKey(page, 'CAPTION_POS_BOTTOM', 120);
    expect((await readSimState(page)).captionPosition).toBe('BOTTOM');
    await captureStep(page, states, '04_compose_caption_bottom');

    await pressKey(page, 'CAPTION_POS_CENTER', 120);
    expect((await readSimState(page)).captionPosition).toBe('CENTER');

    for (const catKey of ['CAT_SHOPPING', 'CAT_TRANSPORT', 'CAT_BUBBLE_TEA', 'CAT_OTHER', 'CAT_FOOD']) {
      await pressKey(page, catKey, 80);
    }
    expect((await readSimState(page)).selectedCategory).toBe('FOOD');
    await auditViewportGeometry(page, uiAudit, 'compose_1366x768');
    await captureStep(page, states, '05_compose_800k_center');

    const dlPromise1 = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await pressKey(page, 'DOWNLOAD_PHOTO', 120);
    await dlPromise1;

    const beepBeforeSave1 = (await readSimState(page)).audio.beepCount;
    await pressKey(page, 'SAVE_EXPENSE', 200);
    const afterSave1 = await readSimState(page);
    expect(afterSave1.expensesCount).toBe(1);
    expect(afterSave1.totals.day).toBe(800_000);
    expect(afterSave1.audio.beepCount).toBeGreaterThan(beepBeforeSave1);

    // Expense #2 via PICK_GALLERY (450k, Tra sua, BUBBLE_TEA -> total 1.25tr)
    if ((await readSimState(page)).activeView !== 'CAPTURE') {
      await pressKey(page, 'NAV_CAPTURE', 120);
    }
    const [galleryChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      pressKey(page, 'PICK_GALLERY', 80),
    ]);
    await galleryChooser.setFiles({
      name: 'tra_sua.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect.poll(async () => (await readSimState(page)).captureStage).toBe('COMPOSE');
    await page.locator('[data-key="AMOUNT_INPUT"]').fill('450k');
    await page.locator('[data-key="NOTE_INPUT"]').fill('Trà sữa kem cheese');
    await pressKey(page, 'CAT_BUBBLE_TEA', 80);
    await pressKey(page, 'SAVE_EXPENSE', 200);
    expect((await readSimState(page)).expensesCount).toBe(2);
    expect((await readSimState(page)).totals.day).toBe(1_250_000);

    // Expense #3 temporary item to test HISTORY_DELETE cleanly
    if ((await readSimState(page)).activeView !== 'CAPTURE') {
      await pressKey(page, 'NAV_CAPTURE', 120);
    }
    await pressKey(page, 'SHUTTER_CAPTURE', 150);
    await page.locator('[data-key="AMOUNT_INPUT"]').fill('50000');
    await page.locator('[data-key="NOTE_INPUT"]').fill('Gửi xe phố đi bộ');
    await pressKey(page, 'CAT_TRANSPORT', 80);
    await pressKey(page, 'SAVE_EXPENSE', 200);
    expect((await readSimState(page)).expensesCount).toBe(3);

    // Man hinh 2: HISTORY_FEED & HISTORY_GRID
    if ((await readSimState(page)).activeView !== 'CAPTURE') {
      await pressKey(page, 'NAV_CAPTURE', 120);
    }
    await pressKey(page, 'SWIPE_FEED', 160);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).activeView).toBe('HISTORY_FEED');
    await auditViewportGeometry(page, uiAudit, 'history_feed_1366x768');
    await captureStep(page, states, '06_history_feed');

    await pressKey(page, 'FEED_NEXT', 120);
    await pressKey(page, 'FEED_PREV', 120);

    await pressKey(page, 'VIEW_MODE_GRID', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).activeView).toBe('HISTORY_GRID');
    await auditViewportGeometry(page, uiAudit, 'history_grid_1366x768');
    await captureStep(page, states, '07_history_grid');

    await pressKey(page, 'VIEW_MODE_FEED', 120);
    expect((await readSimState(page)).activeView).toBe('HISTORY_FEED');
    await pressKey(page, 'NAV_CAPTURE', 120);
    await pressKey(page, 'OPEN_GRID', 150);
    expect((await readSimState(page)).activeView).toBe('HISTORY_GRID');

    await pressKey(page, 'HISTORY_MONTH_PREV', 120);
    await pressKey(page, 'HISTORY_MONTH_NEXT', 120);

    // Click GRID_ITEM_0 -> Edit -> Cancel -> Edit -> Save -> Download -> Delete temporary item
    await pressKey(page, 'GRID_ITEM_0', 150);
    await collectSeenDataKeys(page, seenKeys);

    await pressKey(page, 'HISTORY_EDIT', 150);
    await collectSeenDataKeys(page, seenKeys);
    await pressKey(page, 'HISTORY_EDIT_CANCEL', 120);

    await pressKey(page, 'HISTORY_EDIT', 150);
    await pressKey(page, 'HISTORY_EDIT_SAVE', 180);

    const dlPromiseHist = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await pressKey(page, 'HISTORY_DOWNLOAD', 120);
    await dlPromiseHist;

    await pressKey(page, 'HISTORY_DELETE', 180);
    expect((await readSimState(page)).expensesCount).toBe(2);
    expect((await readSimState(page)).totals.day).toBe(1_250_000);

    // Man hinh 4: SETTINGS (5 bang mau, hinh nen, Gemini key, Safari guide, Backup JSON)
    await pressKey(page, 'NAV_SETTINGS', 160);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).activeView).toBe('SETTINGS');
    await auditViewportGeometry(page, uiAudit, 'settings_1366x768');

    await pressKey(page, 'THEME_WARM_CREAM', 140);
    expect((await readSimState(page)).theme).toBe('WARM_CREAM');
    expect((await readSimState(page)).paletteMode).toBe('DAY');
    await captureStep(page, states, '08_settings_warm_cream_day');

    await pressKey(page, 'THEME_MINT_FRESH', 140);
    expect((await readSimState(page)).theme).toBe('MINT_FRESH');
    expect((await readSimState(page)).paletteMode).toBe('DUSK');
    await captureStep(page, states, '09_settings_mint_dusk');

    await pressKey(page, 'THEME_SOFT_LAVENDER', 140);
    expect((await readSimState(page)).theme).toBe('SOFT_LAVENDER');
    expect((await readSimState(page)).paletteMode).toBe('DUSK');
    await captureStep(page, states, '10_settings_lavender_dusk');

    await pressKey(page, 'THEME_DARK_LOCKET', 140);
    expect((await readSimState(page)).theme).toBe('DARK_LOCKET');
    expect((await readSimState(page)).paletteMode).toBe('NIGHT');

    await pressKey(page, 'THEME_PASTEL_PINK', 150);
    expect((await readSimState(page)).theme).toBe('PASTEL_PINK');
    expect((await readSimState(page)).paletteMode).toBe('DAY');
    await runAxeAudit(page, uiAudit, 'axe_settings_pastel_pink');
    await captureStep(page, states, '11_settings_pastel_pink_day');

    const [bgChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      pressKey(page, 'BG_UPLOAD', 80),
    ]);
    await bgChooser.setFiles({
      name: 'custom_bg.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect.poll(async () => (await readSimState(page)).customBgActive).toBe(true);
    await pressKey(page, 'BG_RESET', 140);
    expect((await readSimState(page)).customBgActive).toBe(false);

    await page.locator('[data-key="GEMINI_KEY_INPUT"]').fill('AIzaSyTestDoNotLeak999');
    await pressKey(page, 'GEMINI_KEY_SAVE', 120);

    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      pressKey(page, 'BACKUP_EXPORT_JSON', 120),
    ]);
    const backupStream = await backupDownload.createReadStream();
    const chunks: Buffer[] = [];
    if (backupStream) {
      for await (const chunk of backupStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    }
    const exportedJsonText = Buffer.concat(chunks).toString('utf8');
    expect(exportedJsonText).not.toContain('AIzaSyTestDoNotLeak999');
    expect(JSON.parse(exportedJsonText).schemaVersion).toBe(1);

    await pressKey(page, 'GEMINI_KEY_CLEAR', 120);
    await pressKey(page, 'BACKUP_IMPORT_MODE_REPLACE', 100);
    await pressKey(page, 'BACKUP_IMPORT_MODE_MERGE', 100);

    const [importChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      pressKey(page, 'BACKUP_IMPORT_JSON', 80),
    ]);
    await importChooser.setFiles({
      name: 'mailocket_backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportedJsonText, 'utf8'),
    });
    await page.waitForTimeout(200);
    expect((await readSimState(page)).expensesCount).toBe(2);

    await pressKey(page, 'SAFARI_GUIDE_TOGGLE', 140);
    await captureStep(page, states, '12_settings_safari_guide');
    await pressKey(page, 'SAFARI_GUIDE_TOGGLE', 120);

    // Man hinh 3: SUMMARY tren bang mau PASTEL_PINK (CR-05 full sweep + Axe WCAG AA)
    await pressKey(page, 'NAV_SUMMARY', 160);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).activeView).toBe('SUMMARY');
    expect((await readSimState(page)).theme).toBe('PASTEL_PINK');

    // Sua cau nhan dong luc (MOTTO_*)
    await pressKey(page, 'MOTTO_EDIT_TOGGLE', 140);
    await collectSeenDataKeys(page, seenKeys);
    await page.locator('[data-key="MOTTO_INPUT"]').fill('Chi tiêu thông minh, ví xinh rủng rỉnh 🎀');
    await pressKey(page, 'MOTTO_SAVE', 150);
    expect((await readSimState(page)).mottoVi).toBe('Chi tiêu thông minh, ví xinh rủng rỉnh 🎀');

    // Tab 3A: TODAY + Chien thang nho (SMALL_WIN_*)
    await pressKey(page, 'SUMMARY_TAB_TODAY', 140);
    expect((await readSimState(page)).summarySubView).toBe('TODAY');
    const beepBeforeWin = (await readSimState(page)).audio.beepCount;
    await page.locator('[data-key="SMALL_WIN_INPUT"]').fill('Tự pha cà phê sáng tại nhà');
    await pressKey(page, 'SMALL_WIN_ADD', 150);
    const afterWin1 = await readSimState(page);
    expect(afterWin1.smallWinsCount).toBe(1);
    expect(afterWin1.audio.beepCount).toBeGreaterThan(beepBeforeWin);

    await page.locator('[data-key="SMALL_WIN_INPUT"]').fill('Đi bộ thay vì đặt xe');
    await pressKey(page, 'SMALL_WIN_ADD', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).smallWinsCount).toBe(2);
    await pressKey(page, 'SMALL_WIN_DELETE_0', 140);
    expect((await readSimState(page)).smallWinsCount).toBe(1);

    await auditViewportGeometry(page, uiAudit, 'summary_today_pastel_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_today_pastel');
    await captureStep(page, states, '13_summary_today_pastel');

    // Tab 3B: WEEK + WEEK_SELECT_1..4
    await pressKey(page, 'SUMMARY_TAB_WEEK', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).summarySubView).toBe('WEEK');
    for (const wk of [1, 2, 3, 4] as const) {
      await pressKey(page, `WEEK_SELECT_${wk}`, 100);
      expect((await readSimState(page)).selectedWeek).toBe(wk);
    }
    const simNow = new Date((await readSimState(page)).simTime);
    const todayDay = simNow.getDate();
    const currentWeekIdx = Math.min(4, Math.ceil(todayDay / 7));
    await pressKey(page, `WEEK_SELECT_${currentWeekIdx}`, 100);
    await auditViewportGeometry(page, uiAudit, 'summary_week_pastel_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_week_pastel');
    await captureStep(page, states, '14_summary_week_pastel');

    // Tab 3C: MONTH + SUMMARY_MONTH_PREV/NEXT + HEART_DAY_<today> -> HISTORY_GRID
    await pressKey(page, 'SUMMARY_TAB_MONTH', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).summarySubView).toBe('MONTH');
    const currentMonthKey = (await readSimState(page)).viewedMonthKey;
    await pressKey(page, 'SUMMARY_MONTH_PREV', 120);
    expect((await readSimState(page)).viewedMonthKey).not.toBe(currentMonthKey);
    await pressKey(page, 'SUMMARY_MONTH_NEXT', 120);
    expect((await readSimState(page)).viewedMonthKey).toBe(currentMonthKey);

    await auditViewportGeometry(page, uiAudit, 'summary_month_pastel_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_month_pastel');
    await captureStep(page, states, '15_summary_month_hearts_pastel');

    await pressKey(page, `HEART_DAY_${todayDay}`, 160);
    await collectSeenDataKeys(page, seenKeys);
    const filteredState = await readSimState(page);
    expect(filteredState.activeView).toBe('HISTORY_GRID');
    expect(filteredState.historyFilterDate).toBeTruthy();
    await captureStep(page, states, '16_history_grid_filtered_heart_day');

    await pressKey(page, 'HISTORY_CLEAR_DATE_FILTER', 140);
    expect((await readSimState(page)).historyFilterDate).toBeNull();

    await pressKey(page, 'NAV_SUMMARY', 140);
    await pressKey(page, 'SUMMARY_TAB_MONTH', 140);
    await pressKey(page, `HEART_DAY_${todayDay}`, 160);
    expect((await readSimState(page)).activeView).toBe('HISTORY_GRID');
    await pressKey(page, 'HISTORY_BACK_CALENDAR', 150);
    expect((await readSimState(page)).activeView).toBe('SUMMARY');

    // Tab 3D: REVIEW (The 2x2 Tong ket thang & Chuoi ngay giu vi)
    await pressKey(page, 'SUMMARY_TAB_REVIEW', 150);
    await collectSeenDataKeys(page, seenKeys);
    const reviewState = await readSimState(page);
    expect(reviewState.summarySubView).toBe('REVIEW');
    expect(reviewState.habitStats.recordedDaysCount).toBeGreaterThanOrEqual(1);
    await auditViewportGeometry(page, uiAudit, 'summary_review_pastel_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_review_pastel');
    await captureStep(page, states, '17_summary_review_pastel');

    // SUMMARY_MORE_TOGGLE -> Dat han muc 1tr (OVER_100) -> BUDGET_ALARM_ACK -> Filter
    await pressKey(page, 'SUMMARY_MORE_TOGGLE', 160);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).summaryMoreOpen).toBe(true);
    await auditViewportGeometry(page, uiAudit, 'summary_more_open_pastel_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_more_open_pastel');

    await page.locator('[data-key="BUDGET_INPUT"]').fill('1tr');
    await pressKey(page, 'BUDGET_SAVE', 160);
    await collectSeenDataKeys(page, seenKeys);
    const alarmState = await readSimState(page);
    expect(alarmState.monthlyBudget).toBe(1_000_000);
    expect(alarmState.budgetStatus).toBe('OVER_100');
    expect(alarmState.audio.alarmActive).toBe(true);
    await captureStep(page, states, '18_summary_budget_over100_alarm');

    await pressKey(page, 'BUDGET_ALARM_ACK', 150);
    expect((await readSimState(page)).audio.alarmActive).toBe(false);

    for (const fKey of [
      'FILTER_CAT_FOOD',
      'FILTER_CAT_SHOPPING',
      'FILTER_CAT_TRANSPORT',
      'FILTER_CAT_BUBBLE_TEA',
      'FILTER_CAT_OTHER',
      'FILTER_CAT_ALL',
    ]) {
      await pressKey(page, fKey, 80);
    }
    await pressKey(page, 'FILTER_DATE_TODAY', 100);
    await pressKey(page, 'FILTER_DATE_TODAY', 100);
    await pressKey(page, 'SUMMARY_MORE_TOGGLE', 140);
    expect((await readSimState(page)).summaryMoreOpen).toBe(false);

    // THEME_CYCLE tren Top Bar + Da kich thuoc man hinh 1920x1080 & 390x844
    await pressKey(page, 'THEME_CYCLE', 120);
    expect((await readSimState(page)).theme).not.toBe('PASTEL_PINK');
    await pressKey(page, 'NAV_SETTINGS', 120);
    await pressKey(page, 'THEME_PASTEL_PINK', 120);
    await pressKey(page, 'NAV_CAPTURE', 140);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(250);
    await auditViewportGeometry(page, uiAudit, 'desktop_1920x1080');
    await captureStep(page, states, '19_desktop_1920x1080');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await auditViewportGeometry(page, uiAudit, 'mobile_390x844');
    await captureStep(page, states, '20_mobile_390x844');

    uiAudit.seenDataKeysSummary = {
      count: seenKeys.size,
      keys: Array.from(seenKeys).sort(),
    };

    expect(consoleErrors, 'Phat hien loi Console o che do preview').toEqual([]);
  } catch (err) {
    await captureStep(page, states, 'ERROR_CRASH_LOP2_4').catch(() => {});
    throw err;
  } finally {
    flush();
  }
});

test('Lop 5: Isolated Live OCR Endpoint & WS Port tren NMEA_WS_PORT (8101)', async ({ page }, testInfo) => {
  const { states, consoleErrors, uiAudit, flush } = createCollector(testInfo);
  const ocrPort = readEnvPort('NMEA_WS_PORT', 8101);

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[ocr-console] ${msg.text()}`);
  });
  page.on('pageerror', (err) => consoleErrors.push(`[ocr-pageerror] ${err.message}`));

  let serverMode: 'FAST_OK' | 'SLOW_TIMEOUT' = 'FAST_OK';
  let ocrRequestCount = 0;
  let serverAbortElapsedMs = 0;
  let wsConnectedCount = 0;
  const openWsSockets = new Set<Duplex>();

  const mockServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    req.on('data', () => {});
    req.on('end', () => {
      ocrRequestCount += 1;
      if (serverMode === 'FAST_OK') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            requestId: `ocr-fast-${ocrRequestCount}`,
            amount: 125_000,
            note: 'Cà phê muối',
            category: 'BUBBLE_TEA',
          })
        );
      } else {
        const reqStartedAt = performance.now();
        const timer = setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ amount: 99_000, note: 'Quá hạn', category: 'FOOD' }));
          }
        }, 2500);
        req.on('close', () => {
          serverAbortElapsedMs = Math.round(performance.now() - reqStartedAt);
          clearTimeout(timer);
        });
      }
    });
  });

  mockServer.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string') {
      socket.destroy();
      return;
    }
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n')
    );
    wsConnectedCount += 1;
    openWsSockets.add(socket);
    socket.on('close', () => openWsSockets.delete(socket));
    socket.on('error', () => openWsSockets.delete(socket));

    const dupPayload = JSON.stringify({
      requestId: 'ws-echo-guard-01',
      amount: 95_000,
      note: 'Trà đào cam sả',
      category: 'BUBBLE_TEA',
    });
    setTimeout(() => {
      if (!socket.destroyed) {
        socket.write(encodeWsTextFrame(dupPayload));
        socket.write(encodeWsTextFrame(dupPayload));
      }
    }, 120);
  });

  await new Promise<void>((resolve, reject) => {
    mockServer.once('error', reject);
    mockServer.listen(ocrPort, '127.0.0.1', () => resolve());
  });

  try {
    await page.setViewportSize({ width: 1366, height: 768 });
    const endpointUrl = encodeURIComponent(`http://127.0.0.1:${ocrPort}/ocr`);
    await page.goto(`/?ocrEndpoint=${endpointUrl}`);
    await page.waitForFunction(() => Boolean((window as unknown as MailocketWindow).__SIM_STATE__), null, {
      timeout: 10_000,
    });
    await page.waitForTimeout(250);

    // Case 1: Mock HTTP OCR thanh cong (125k + "Ca phe muoi")
    await pressKey(page, 'SHUTTER_CAPTURE', 160);
    expect((await readSimState(page)).captureStage).toBe('COMPOSE');

    serverMode = 'FAST_OK';
    await pressKey(page, 'OCR_SCAN', 100);
    await expect.poll(async () => (await readSimState(page)).ocrStatus, { timeout: 2500 }).toBe('SUCCESS');

    const amountVal = await page.locator('[data-key="AMOUNT_INPUT"]').inputValue();
    const noteVal = await page.locator('[data-key="NOTE_INPUT"]').inputValue();
    expect(amountVal.toLowerCase()).toMatch(/125/);
    expect(noteVal).toContain('Cà phê muối');
    expect((await readSimState(page)).selectedCategory).toBe('BUBBLE_TEA');
    await captureStep(page, states, '21_ocr_http_success_8101');

    // Case 2: Mock HTTP OCR tra cham 2500ms -> tu ngat < 1.5s sang FALLBACK_MANUAL
    serverMode = 'SLOW_TIMEOUT';
    await page.locator('[data-key="OCR_SCAN"]').first().click();
    const afterClickAt = performance.now();
    await expect
      .poll(async () => (await readSimState(page)).ocrStatus, { timeout: 2000, intervals: [40] })
      .toBe('FALLBACK_MANUAL');
    const elapsedMs = Math.round(performance.now() - afterClickAt);
    expect(elapsedMs, 'OCR fallback phai chuyen ve FALLBACK_MANUAL trong < 1500ms').toBeLessThan(1500);

    await page.locator('[data-key="AMOUNT_INPUT"]').fill('125k');
    await pressKey(page, 'SAVE_EXPENSE', 180);
    expect((await readSimState(page)).expensesCount).toBe(1);
    expect((await readSimState(page)).totals.day).toBe(125_000);
    await captureStep(page, states, '22_ocr_http_timeout_fallback');

    // Case 3: Isolated ?wsPort=8101 connection, duplicate requestId guard & disconnect fallback 2s
    await page.goto(`/?wsPort=${ocrPort}`);
    await page.waitForFunction(() => Boolean((window as unknown as MailocketWindow).__SIM_STATE__), null, {
      timeout: 10_000,
    });
    await page.waitForTimeout(350);

    for (const sock of openWsSockets) {
      if (!sock.destroyed) {
        sock.write(Buffer.from([0x88, 0x00]));
        sock.end();
      }
    }
    await page.waitForTimeout(2100);
    await auditViewportGeometry(page, uiAudit, 'ws_isolated_1366x768');
    await captureStep(page, states, '23_ws_isolated_8101');

    states.layer5_network_summary = {
      ocrPort,
      ocrRequestCount,
      wsConnectedCount,
      timeoutElapsedMs: elapsedMs,
      serverAbortElapsedMs,
    };

    expect(ocrRequestCount).toBeGreaterThanOrEqual(2);
    expect(consoleErrors, 'Phat hien loi Console khi kiem thu OCR/WS co lap').toEqual([]);
  } catch (err) {
    await captureStep(page, states, 'ERROR_CRASH_LOP5').catch(() => {});
    throw err;
  } finally {
    for (const sock of openWsSockets) sock.destroy();
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    flush();
  }
});

test('Lop 6: Kiem thu thuc chien file:///dist/index.html offline, Persistence reload() & XSS', async ({
  page,
}, testInfo) => {
  const { states, consoleErrors, uiAudit, flush } = createCollector(testInfo);
  const offlineErrors: string[] = [];
  let xssDialogTriggered = false;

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
  page.on('dialog', async (dialog) => {
    xssDialogTriggered = true;
    offlineErrors.push(`[offline-dialog] Unexpected ${dialog.type()}: ${dialog.message()}`);
    await dialog.dismiss();
  });

  const distPath = path.resolve('dist', 'index.html');
  let externalScripts: string[] = [];
  let externalStylesheets: string[] = [];
  let pwaMetaOk = false;
  let offlineStepOk = false;
  let persistedAfterReload = false;
  let xssNeutralized = false;
  let offlineKeyClicked: string | null = null;
  let offlinePaletteClicked: string | null = null;

  try {
    expect(fs.existsSync(distPath), 'Khong tim thay dist/index.html').toBeTruthy();

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(pathToFileURL(distPath).href);
    await page.waitForFunction(() => Boolean((window as unknown as MailocketWindow).__SIM_STATE__), null, {
      timeout: 10_000,
    });
    await page.waitForTimeout(350);

    const domAudit = await page.evaluate(() => {
      const scripts = Array.from(document.querySelectorAll('script[src]')).map((el) => el.getAttribute('src') || '');
      const links = Array.from(document.querySelectorAll('link[rel="stylesheet"][href]')).map(
        (el) => el.getAttribute('href') || ''
      );
      const capable = document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute('content');
      const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
      return {
        scripts,
        links,
        pwaMetaOk: Boolean(capable) && viewport.includes('viewport-fit=cover'),
      };
    });
    externalScripts = domAudit.scripts;
    externalStylesheets = domAudit.links;
    pwaMetaOk = domAudit.pwaMetaOk;

    await auditViewportGeometry(page, uiAudit, 'offline_init_1366x768');

    // Thao tac that tren file:///: Chup anh + nhap 800k + chuoi XSS + Luu chi tieu
    await pressKey(page, 'SHUTTER_CAPTURE', 160);
    offlineKeyClicked = 'SHUTTER_CAPTURE';
    await page.locator('[data-key="AMOUNT_INPUT"]').fill('800k');
    await page.locator('[data-key="NOTE_INPUT"]').fill('<img src=x onerror=alert(1)>');
    await pressKey(page, 'SAVE_EXPENSE', 200);

    // Sang SUMMARY them Chien thang nho chua chuoi <script>alert(2)</script>
    await pressKey(page, 'NAV_SUMMARY', 160);
    await page.locator('[data-key="SMALL_WIN_INPUT"]').fill('<script>alert(2)</script>');
    await pressKey(page, 'SMALL_WIN_ADD', 160);

    // Doi bang mau ngay tren file:///
    const themeBefore = (await readSimState(page)).theme;
    await pressKey(page, 'THEME_CYCLE', 150);
    offlinePaletteClicked = 'THEME_CYCLE';
    expect((await readSimState(page)).theme).not.toBe(themeBefore);

    // Reload kiem chung luu tru ben vung va XSS vo hai
    await page.reload();
    await page.waitForFunction(() => Boolean((window as unknown as MailocketWindow).__SIM_STATE__), null, {
      timeout: 10_000,
    });
    await page.waitForTimeout(300);

    const afterReload = await readSimState(page);
    persistedAfterReload =
      afterReload.expensesCount === 1 &&
      afterReload.totals.day === 800_000 &&
      afterReload.smallWinsCount === 1;

    // Mo lai SUMMARY va HISTORY_FEED de chac chan chuoi XSS render dang text vo hai, 0 the doc hai
    await pressKey(page, 'NAV_SUMMARY', 150);
    const domSafeSummary = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="lcd-screen"]') ?? document.body;
      const badImg = root.querySelectorAll('img[onerror]').length;
      const badScript = root.querySelectorAll('script').length;
      const text = root.textContent || '';
      return badImg === 0 && badScript === 0 && text.includes('<script>alert(2)</script>');
    });

    await pressKey(page, 'NAV_CAPTURE', 120);
    await pressKey(page, 'SWIPE_FEED', 150);
    const domSafeFeed = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="lcd-screen"]') ?? document.body;
      const badImg = root.querySelectorAll('img[onerror]').length;
      const text = root.textContent || '';
      return badImg === 0 && text.includes('<img src=x onerror=alert(1)>');
    });
    xssNeutralized = !xssDialogTriggered && domSafeSummary && domSafeFeed;

    // Ve CAPTURE va goi __SIM_STEP__(60) tren file:///
    await pressKey(page, 'NAV_CAPTURE', 140);
    const fBefore = (await readSimState(page)).frameCount;
    await page.evaluate(() => (window as unknown as MailocketWindow).__SIM_STEP__?.(60));
    await page.waitForTimeout(220);
    const fAfter = (await readSimState(page)).frameCount;
    offlineStepOk = fAfter > fBefore;

    await auditViewportGeometry(page, uiAudit, 'offline_final_1366x768');
    states.offline_dist_1366 = await readSimState(page);

    await page.screenshot({ path: path.join(evidenceDir, 'offline_dist_1366.png') });
    const lcd = page.locator('[data-testid="lcd-screen"], canvas').first();
    if (await lcd.isVisible().catch(() => false)) {
      await lcd.screenshot({ path: path.join(evidenceDir, 'offline_dist_lcd_zoom.png') });
    }

    expect(externalScripts, 'Cam the <script src> ngoai trong dist/index.html').toEqual([]);
    expect(externalStylesheets, 'Cam the <link rel="stylesheet"> ngoai trong dist/index.html').toEqual([]);
    expect(pwaMetaOk, 'Thieu meta iOS Safari PWA trong dist/index.html').toBe(true);
    expect(persistedAfterReload, 'Du lieu chi tieu / Chien thang nho khong ben vung sau reload() tren file:///').toBe(
      true
    );
    expect(xssNeutralized, 'Chuoi XSS khong duoc escape an toan tren giao dien').toBe(true);
    expect(offlineStepOk, 'Ham __SIM_STEP__(60) khong tang frameCount tren file:///').toBe(true);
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
          pwaMetaOk,
          offlineKeyClicked,
          offlinePaletteClicked,
          persistedAfterReload,
          xssNeutralized,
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
