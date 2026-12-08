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
  cycleStartDateKey?: string;
  cycleEndDateKey?: string;
}

interface MailocketSimState extends SimStateSnapshot {
  frameCount: number;
  audio: { beepCount: number; alarmActive: boolean };
  activeView: string;
  summarySubView: string;
  settingsSubTab: string;
  language: 'VI' | 'EN';
  viewedWeekStartDateKey: string;
  viewedMonthKey: string;
  cycleStartDay: number;
  redDayMarkMode: boolean;
  redDaysCount: number;
  spendingMarker: string;
  categoriesCount: number;
  categoryLabels: string[];
  editingCategoryId: string;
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

function projectCompactState(
  st: MailocketSimState | null,
  stepName = '',
  includeLabels = false
): Record<string, unknown> | null {
  if (!st) return null;
  if (stepName.endsWith('_t0') || stepName.endsWith('_t1')) {
    return {
      frameCount: st.frameCount,
      audio: st.audio,
      activeView: st.activeView,
      captureStage: st.captureStage,
    };
  }
  const base: Record<string, unknown> = {
    frameCount: st.frameCount,
    audio: st.audio,
    activeView: st.activeView,
    language: st.language,
    theme: st.theme,
    expensesCount: st.expensesCount,
  };
  if (
    stepName.startsWith('01_') ||
    st.activeView === 'SETTINGS' ||
    stepName.startsWith('15_') ||
    stepName.includes('offline')
  ) {
    base.paletteMode = st.paletteMode;
  }
  const keepFullTotals =
    stepName.startsWith('01_') ||
    stepName.startsWith('05_') ||
    stepName.startsWith('08_') ||
    stepName.startsWith('10_') ||
    stepName.startsWith('15_') ||
    stepName.startsWith('18_') ||
    stepName.startsWith('19_') ||
    stepName.startsWith('23_') ||
    stepName.includes('offline');
  if (keepFullTotals) {
    base.totals = st.totals;
  } else if (st.expensesCount > 0) {
    base.totalMonth = st.totals.month;
  }
  if (st.categoriesCount !== 5 || st.activeView === 'SETTINGS' || stepName.startsWith('01_')) {
    base.categoriesCount = st.categoriesCount;
  }
  if (st.cycleStartDay !== 1 || st.activeView === 'SUMMARY' || st.activeView === 'SETTINGS') {
    base.cycleStartDay = st.cycleStartDay;
  }
  if (st.spendingMarker !== 'DOT' || st.activeView === 'SUMMARY' || st.activeView === 'SETTINGS') {
    base.spendingMarker = st.spendingMarker;
  }
  if (st.redDayMarkMode || st.redDaysCount > 0 || st.activeView === 'SUMMARY') {
    base.redDayMarkMode = st.redDayMarkMode;
    base.redDaysCount = st.redDaysCount;
  }
  if (st.activeView === 'CAPTURE') {
    base.captureStage = st.captureStage;
    if (st.captureStage === 'COMPOSE') {
      base.captionPosition = st.captionPosition;
      base.selectedCategory = st.selectedCategory;
    }
  }
  if (st.activeView === 'SUMMARY') {
    base.summarySubView = st.summarySubView;
    base.viewedWeekStartDateKey = st.viewedWeekStartDateKey;
    base.viewedMonthKey = st.viewedMonthKey;
    if (st.summaryMoreOpen) base.summaryMoreOpen = true;
    if (st.smallWinsCount > 0) base.smallWinsCount = st.smallWinsCount;
    if (st.monthlyBudget > 0) {
      base.monthlyBudget = st.monthlyBudget;
      base.budgetStatus = st.budgetStatus;
    }
    if (st.summarySubView === 'REVIEW') {
      base.mottoVi = st.mottoVi;
      base.habitStats = st.habitStats;
    }
  }
  if (st.activeView === 'SETTINGS') {
    base.settingsSubTab = st.settingsSubTab;
    if (st.settingsSubTab === 'CATEGORIES') {
      base.editingCategoryId = st.editingCategoryId;
    }
  }
  if (st.activeView.startsWith('HISTORY')) {
    base.historyFilterDate = st.historyFilterDate;
  }
  if (st.guideOpen) base.guideOpen = true;
  if (st.customBgActive) base.customBgActive = true;
  if (st.ocrStatus !== 'IDLE') base.ocrStatus = st.ocrStatus;
  if (includeLabels) {
    base.categoryLabels = st.categoryLabels;
  }
  return base;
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
  includeFull = false,
  lcdSelector = '[data-testid="lcd-screen"], canvas'
): Promise<MailocketSimState | null> {
  const state = await page
    .evaluate(() => {
      const st = (window as unknown as MailocketWindow).__SIM_STATE__;
      return st ? (JSON.parse(JSON.stringify(st)) as MailocketSimState) : null;
    })
    .catch(() => null);
  states[stepName] = projectCompactState(state, stepName, includeFull);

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

test('Lop 2-4: UI Geometry, Axe WCAG, Full Screen/V1.2 Sweep, Motion & Audio', async ({ page }, testInfo) => {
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
    expect(initState.language).toBe('VI');
    expect(initState.categoriesCount).toBe(5);
    expect(initState.cycleStartDay).toBe(1);
    expect(initState.spendingMarker).toBe('DOT');
    expect(initState.redDayMarkMode).toBe(false);
    expect(initState.redDaysCount).toBe(0);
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
    await pressKey(page, 'GUIDE_TOGGLE', 140);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).guideOpen).toBe(true);
    await auditViewportGeometry(page, uiAudit, 'capture_1366x768_guide_open');
    await captureStep(page, states, '03_capture_guide_open');
    await pressKey(page, 'GUIDE_TOGGLE', 100);
    expect((await readSimState(page)).guideOpen).toBe(false);

    const facingBefore = (await readSimState(page)).cameraFacing;
    await pressKey(page, 'CAMERA_FLIP', 100);
    expect((await readSimState(page)).cameraFacing).not.toBe(facingBefore);
    await pressKey(page, 'CAMERA_FLIP', 100);

    // SHUTTER_CAPTURE -> RETAKE_PHOTO -> SHUTTER_CAPTURE -> COMPOSE + CR-12 placeholder check
    const beepBeforeShutter = (await readSimState(page)).audio.beepCount;
    await pressKey(page, 'SHUTTER_CAPTURE', 150);
    await collectSeenDataKeys(page, seenKeys);
    const afterShutter = await readSimState(page);
    expect(afterShutter.captureStage).toBe('COMPOSE');
    expect(afterShutter.audio.beepCount).toBeGreaterThan(beepBeforeShutter);

    await pressKey(page, 'RETAKE_PHOTO', 120);
    expect((await readSimState(page)).captureStage).toBe('VIEWFINDER');
    await pressKey(page, 'SHUTTER_CAPTURE', 150);
    expect((await readSimState(page)).captureStage).toBe('COMPOSE');

    // CR-12: Kiem tra AMOUNT_INPUT placeholder === 'Nhap so tien' va 0 chua 'vd:' / '800k'
    const amountPlaceholderVi = await page.locator('[data-key="AMOUNT_INPUT"]').getAttribute('placeholder');
    expect(amountPlaceholderVi).toBe('Nhập số tiền');
    const emptyComposeText = await page.locator('[data-testid="lcd-screen"]').innerText();
    expect(emptyComposeText.toLowerCase()).not.toContain('vd:');
    expect(emptyComposeText.toLowerCase()).not.toContain('800k');

    await page.locator('[data-key="AMOUNT_INPUT"]').fill('800k');
    await page.locator('[data-key="NOTE_INPUT"]').fill('Bún bò Huế');

    await pressKey(page, 'CAPTION_POS_BOTTOM', 100);
    expect((await readSimState(page)).captionPosition).toBe('BOTTOM');
    await captureStep(page, states, '04_compose_caption_bottom');

    await pressKey(page, 'CAPTION_POS_CENTER', 100);
    expect((await readSimState(page)).captionPosition).toBe('CENTER');

    for (const idx of [1, 2, 3, 4, 0]) {
      await pressKey(page, `CAT_SELECT_${idx}`, 70);
    }
    expect((await readSimState(page)).selectedCategory).toBe('FOOD');
    await auditViewportGeometry(page, uiAudit, 'compose_5cats_1366x768');
    await captureStep(page, states, '05_compose_800k_center');

    const dlPromise1 = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await pressKey(page, 'DOWNLOAD_PHOTO', 100);
    await dlPromise1;

    const beepBeforeSave1 = (await readSimState(page)).audio.beepCount;
    await pressKey(page, 'SAVE_EXPENSE', 180);
    const afterSave1 = await readSimState(page);
    expect(afterSave1.expensesCount).toBe(1);
    expect(afterSave1.totals.day).toBe(800_000);
    expect(afterSave1.audio.beepCount).toBeGreaterThan(beepBeforeSave1);

    // Man hinh 4: SETTINGS — Tab 4A DISPLAY (5 bang mau, anh nen, chu ky, dau chi tieu, VI/EN)
    await pressKey(page, 'NAV_SETTINGS', 150);
    await collectSeenDataKeys(page, seenKeys);
    const settingsInit = await readSimState(page);
    expect(settingsInit.activeView).toBe('SETTINGS');
    expect(settingsInit.settingsSubTab).toBe('DISPLAY');
    await auditViewportGeometry(page, uiAudit, 'settings_display_1366x768');

    await pressKey(page, 'THEME_WARM_CREAM', 110);
    expect((await readSimState(page)).theme).toBe('WARM_CREAM');
    expect((await readSimState(page)).paletteMode).toBe('DAY');
    await captureStep(page, states, '06_settings_warm_cream_day');

    await pressKey(page, 'THEME_MINT_FRESH', 110);
    expect((await readSimState(page)).theme).toBe('MINT_FRESH');
    expect((await readSimState(page)).paletteMode).toBe('DUSK');
    await captureStep(page, states, '07_settings_mint_dusk');

    await pressKey(page, 'THEME_SOFT_LAVENDER', 110);
    expect((await readSimState(page)).theme).toBe('SOFT_LAVENDER');
    expect((await readSimState(page)).paletteMode).toBe('DUSK');

    await pressKey(page, 'THEME_DARK_LOCKET', 110);
    expect((await readSimState(page)).theme).toBe('DARK_LOCKET');
    expect((await readSimState(page)).paletteMode).toBe('NIGHT');

    await pressKey(page, 'THEME_PASTEL_PINK', 130);
    expect((await readSimState(page)).theme).toBe('PASTEL_PINK');
    expect((await readSimState(page)).paletteMode).toBe('DAY');
    await runAxeAudit(page, uiAudit, 'axe_settings_display_pastel');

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
    await pressKey(page, 'BG_RESET', 120);
    expect((await readSimState(page)).customBgActive).toBe(false);

    // CR-09: 5 nut MARKER_*
    for (const mk of ['MARKER_FLOWER', 'MARKER_SPARKLE', 'MARKER_BOW', 'MARKER_DOT', 'MARKER_STAR'] as const) {
      await pressKey(page, mk, 70);
    }
    expect((await readSimState(page)).spendingMarker).toBe('STAR');

    // CR-07: SETTINGS_CYCLE_DAY_INPUT & SAVE
    await page.locator('[data-key="SETTINGS_CYCLE_DAY_INPUT"]').fill('5');
    await pressKey(page, 'SETTINGS_CYCLE_DAY_SAVE', 100);
    expect((await readSimState(page)).cycleStartDay).toBe(5);
    await page.locator('[data-key="SETTINGS_CYCLE_DAY_INPUT"]').fill('1');
    await pressKey(page, 'SETTINGS_CYCLE_DAY_SAVE', 100);
    expect((await readSimState(page)).cycleStartDay).toBe(1);

    // Tab 4B: SETTINGS_TAB_CATEGORIES (CR-10 — Them toi da 12 nhom, sua ten, 12 icon, xoa an toan)
    await pressKey(page, 'SETTINGS_TAB_CATEGORIES', 140);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).settingsSubTab).toBe('CATEGORIES');

    // Chon nhom OTHER (index 4) -> CAT_DELETE bi khoa hoac an
    await pressKey(page, 'CAT_TARGET_4', 90);
    const deleteLoc = page.locator('[data-key="CAT_DELETE"]').first();
    const otherDelDisabledOrHidden =
      !(await deleteLoc.isVisible().catch(() => false)) || (await deleteLoc.isDisabled().catch(() => false));
    expect(otherDelDisabledOrHidden, 'Nhom OTHER phai khoa hoac an nut CAT_DELETE').toBe(true);

    // Them nhom 'Mỹ phẩm' voi icon COSMETIC + them tiep 6 nhom cho du 12 nhom
    await page.locator('[data-key="CAT_ADD_NAME_INPUT"]').fill('Mỹ phẩm');
    await pressKey(page, 'CAT_ICON_PICK_COSMETIC', 70);
    await pressKey(page, 'CAT_ADD_SUBMIT', 120);
    expect((await readSimState(page)).categoriesCount).toBe(6);

    const extraNames = ['Cà phê', 'Sách vở', 'Quà tặng', 'Thể thao', 'Thuốc men', 'Giải trí'];
    for (const extra of extraNames) {
      await page.locator('[data-key="CAT_ADD_NAME_INPUT"]').fill(extra);
      await pressKey(page, 'CAT_ADD_SUBMIT', 90);
    }
    expect((await readSimState(page)).categoriesCount).toBe(12);
    await collectSeenDataKeys(page, seenKeys);

    // Chon CAT_TARGET_6 ('Cà phê') sua ten thanh 'Cà phê sáng' & duyet du 12 CAT_ICON_PICK_*
    await pressKey(page, 'CAT_TARGET_6', 80);
    await page.locator('[data-key="CAT_EDIT_NAME_INPUT"]').fill('Cà phê sáng');
    await pressKey(page, 'CAT_EDIT_SAVE', 110);
    expect((await readSimState(page)).categoryLabels).toContain('Cà phê sáng');

    await pressKey(page, 'CAT_TARGET_5', 80);
    const all12Icons = [
      'CAT_ICON_PICK_FOOD_BOWL',
      'CAT_ICON_PICK_MILK_TEA',
      'CAT_ICON_PICK_SHOPPING_BAG',
      'CAT_ICON_PICK_SCOOTER',
      'CAT_ICON_PICK_COFFEE',
      'CAT_ICON_PICK_BOOK',
      'CAT_ICON_PICK_GIFT',
      'CAT_ICON_PICK_PASTEL_DOT',
      'CAT_ICON_PICK_STAR',
      'CAT_ICON_PICK_MINI_HEART',
      'CAT_ICON_PICK_FLOWER',
      'CAT_ICON_PICK_COSMETIC',
    ];
    for (const iconKey of all12Icons) {
      await pressKey(page, iconKey, 50);
    }

    await auditViewportGeometry(page, uiAudit, 'settings_categories_12_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_settings_categories_pastel');
    await captureStep(page, states, '08_settings_categories_12_pastel', true);

    // Chup & luu khoan chi #2 (250k, Son duong moi) thuoc nhom tuy chinh 'Mỹ phẩm' (CAT_SELECT_5) khi co du 12 nhom
    await pressKey(page, 'NAV_CAPTURE', 120);
    await pressKey(page, 'SHUTTER_CAPTURE', 140);
    await collectSeenDataKeys(page, seenKeys);
    await auditViewportGeometry(page, uiAudit, 'compose_12cats_1366x768');
    await pressKey(page, 'CAT_SELECT_5', 80);
    await page.locator('[data-key="AMOUNT_INPUT"]').fill('250k');
    await page.locator('[data-key="NOTE_INPUT"]').fill('Son dưỡng môi');
    await pressKey(page, 'SAVE_EXPENSE', 180);
    expect((await readSimState(page)).expensesCount).toBe(2);
    expect((await readSimState(page)).totals.day).toBe(1_050_000);

    // CR-11: Chuyen sang English (LANG_EN) -> kiem tra dich nhan, giu nguyen ten nhom tu dat, placeholder 'Amount'
    await pressKey(page, 'NAV_SETTINGS', 130);
    await pressKey(page, 'SETTINGS_TAB_DISPLAY', 110);
    await pressKey(page, 'LANG_EN', 140);
    const enState = await readSimState(page);
    expect(enState.language).toBe('EN');
    expect(enState.categoryLabels).toEqual(expect.arrayContaining(['Food', 'Shopping', 'Other', 'Mỹ phẩm', 'Cà phê sáng']));
    await auditViewportGeometry(page, uiAudit, 'settings_display_en_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_settings_display_en');
    await captureStep(page, states, '09_settings_display_english', true);

    // Khoan chi #3 qua PICK_GALLERY o che do English (kiem tra placeholder 'Amount')
    await pressKey(page, 'NAV_CAPTURE', 120);
    const [galleryChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      pressKey(page, 'PICK_GALLERY', 80),
    ]);
    await galleryChooser.setFiles({
      name: 'matcha.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect.poll(async () => (await readSimState(page)).captureStage).toBe('COMPOSE');
    expect(await page.locator('[data-key="AMOUNT_INPUT"]').getAttribute('placeholder')).toBe('Amount');
    await page.locator('[data-key="AMOUNT_INPUT"]').fill('200k');
    await page.locator('[data-key="NOTE_INPUT"]').fill('Matcha Latte');
    await pressKey(page, 'CAT_SELECT_3', 80);
    await captureStep(page, states, '10_compose_english_amount');
    await pressKey(page, 'SAVE_EXPENSE', 180);
    expect((await readSimState(page)).expensesCount).toBe(3);
    expect((await readSimState(page)).totals.day).toBe(1_250_000);

    // Kiem tra SUMMARY_TAB_WEEK o English (Mon..Sun) roi chuyen lai LANG_VI
    await pressKey(page, 'NAV_SUMMARY', 130);
    await pressKey(page, 'SUMMARY_TAB_WEEK', 130);
    const weekEnText = await page.locator('[data-testid="lcd-screen"]').innerText();
    expect(weekEnText).toContain('Mon');
    expect(weekEnText).toContain('Sun');
    await captureStep(page, states, '11_summary_week_english');

    await pressKey(page, 'NAV_SETTINGS', 130);
    await pressKey(page, 'SETTINGS_TAB_DISPLAY', 100);
    await pressKey(page, 'LANG_VI', 140);
    expect((await readSimState(page)).language).toBe('VI');

    // CR-10: Xoa nhom 'Mỹ phẩm' (CAT_TARGET_5 -> CAT_DELETE), xac nhan khoan chi 250k chuyen an toan ve Khac (0 mat tien), roi them lai cho du 12 nhom
    await pressKey(page, 'SETTINGS_TAB_CATEGORIES', 120);
    await pressKey(page, 'CAT_TARGET_5', 80);
    await pressKey(page, 'CAT_DELETE', 130);
    const afterCatDel = await readSimState(page);
    expect(afterCatDel.categoriesCount).toBe(11);
    expect(afterCatDel.expensesCount).toBe(3);
    expect(afterCatDel.totals.day).toBe(1_250_000);

    await page.locator('[data-key="CAT_ADD_NAME_INPUT"]').fill('Mỹ phẩm');
    await pressKey(page, 'CAT_ICON_PICK_COSMETIC', 70);
    await pressKey(page, 'CAT_ADD_SUBMIT', 110);
    expect((await readSimState(page)).categoriesCount).toBe(12);

    // Tab 4C: SETTINGS_TAB_DATA (Gemini key, Backup JSON export/import + nap du >=10 anh de phu GRID_ITEM_0..8 & phan trang, Safari guide)
    await pressKey(page, 'SETTINGS_TAB_DATA', 130);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).settingsSubTab).toBe('DATA');
    await auditViewportGeometry(page, uiAudit, 'settings_data_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_settings_data_pastel');

    await page.locator('[data-key="GEMINI_KEY_INPUT"]').fill('AIzaSyTestDoNotLeak999');
    await pressKey(page, 'GEMINI_KEY_SAVE', 110);

    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      pressKey(page, 'BACKUP_EXPORT_JSON', 110),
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
    const parsedExport = JSON.parse(exportedJsonText);
    expect(parsedExport.schemaVersion).toBe(1);
    expect(parsedExport.settings.categories.length).toBe(12);
    expect(
      parsedExport.expenses.find((e: { note?: string; category?: string }) => e.note === 'Son dưỡng môi')?.category
    ).toBe('OTHER');

    await pressKey(page, 'GEMINI_KEY_CLEAR', 100);
    await pressKey(page, 'BACKUP_IMPORT_MODE_REPLACE', 90);
    await pressKey(page, 'BACKUP_IMPORT_MODE_MERGE', 90);

    // Nap gop 8 khoan chi ngay 01/12 qua BACKUP_IMPORT_JSON de co 11 anh (phu 100% GRID_ITEM_0..8 + GRID_PAGE_NEXT/PREV + 1 item de xoa)
    const dec01Base = new Date(new Date(initState.simTime).getFullYear(), new Date(initState.simTime).getMonth(), 1, 9, 0, 0).getTime();
    const extraSeedExpenses = Array.from({ length: 8 }, (_, idx) => ({
      ...parsedExport.expenses[0],
      id: `seed_grid_item_${idx + 1}`,
      amount: 10_000,
      compactAmountLabel: '10k',
      note: `Khoản mẫu lưới ${idx + 1}`,
      category: 'FOOD',
      createdAt: dec01Base + idx * 60_000,
    }));
    const mergeSeedJson = JSON.stringify({
      ...parsedExport,
      expenses: [...parsedExport.expenses, ...extraSeedExpenses],
    });

    const [importChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      pressKey(page, 'BACKUP_IMPORT_JSON', 80),
    ]);
    await importChooser.setFiles({
      name: 'mailocket_backup_seed.json',
      mimeType: 'application/json',
      buffer: Buffer.from(mergeSeedJson, 'utf8'),
    });
    await expect.poll(async () => (await readSimState(page)).expensesCount).toBe(11);

    await pressKey(page, 'SAFARI_GUIDE_TOGGLE', 130);
    await captureStep(page, states, '12_settings_data_safari_guide');
    await pressKey(page, 'SAFARI_GUIDE_TOGGLE', 100);

    // Them 1 khoan tam 50k de test HISTORY_DELETE ma van con du 11 anh
    await pressKey(page, 'NAV_CAPTURE', 120);
    await pressKey(page, 'SHUTTER_CAPTURE', 140);
    await page.locator('[data-key="AMOUNT_INPUT"]').fill('50000');
    await page.locator('[data-key="NOTE_INPUT"]').fill('Gửi xe phố đi bộ');
    await pressKey(page, 'CAT_SELECT_2', 70);
    await pressKey(page, 'SAVE_EXPENSE', 180);
    expect((await readSimState(page)).expensesCount).toBe(12);

    // Man hinh 2: HISTORY_FEED & HISTORY_GRID (du 9 o GRID_ITEM_0..8 + phan trang + sua/xoa)
    if ((await readSimState(page)).activeView !== 'CAPTURE') {
      await pressKey(page, 'NAV_CAPTURE', 110);
    }
    await pressKey(page, 'SWIPE_FEED', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).activeView).toBe('HISTORY_FEED');
    await auditViewportGeometry(page, uiAudit, 'history_feed_1366x768');
    await captureStep(page, states, '13_history_feed');

    await pressKey(page, 'FEED_NEXT', 100);
    await pressKey(page, 'FEED_PREV', 100);

    await pressKey(page, 'VIEW_MODE_GRID', 140);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).activeView).toBe('HISTORY_GRID');
    await auditViewportGeometry(page, uiAudit, 'history_grid_1366x768');
    await captureStep(page, states, '14_history_grid_full_page');

    await pressKey(page, 'GRID_PAGE_NEXT', 120);
    await pressKey(page, 'GRID_PAGE_PREV', 120);

    await pressKey(page, 'VIEW_MODE_FEED', 110);
    expect((await readSimState(page)).activeView).toBe('HISTORY_FEED');
    await pressKey(page, 'NAV_CAPTURE', 110);
    await pressKey(page, 'OPEN_GRID', 140);
    expect((await readSimState(page)).activeView).toBe('HISTORY_GRID');

    await pressKey(page, 'HISTORY_MONTH_PREV', 110);
    await pressKey(page, 'HISTORY_MONTH_NEXT', 110);

    await pressKey(page, 'GRID_ITEM_0', 140);
    await collectSeenDataKeys(page, seenKeys);

    await pressKey(page, 'HISTORY_EDIT', 140);
    await collectSeenDataKeys(page, seenKeys);
    await pressKey(page, 'HISTORY_EDIT_CANCEL', 110);

    await pressKey(page, 'HISTORY_EDIT', 140);
    const editPlaceholders = await page
      .locator('[data-testid="lcd-screen"] input')
      .evaluateAll((els) => els.map((el) => (el.getAttribute('placeholder') || '').toLowerCase()));
    for (const ph of editPlaceholders) {
      expect(ph).not.toContain('vd:');
      expect(ph).not.toContain('800k');
      expect(ph).not.toContain('250k');
    }
    await pressKey(page, 'HISTORY_EDIT_SAVE', 160);

    const dlPromiseHist = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await pressKey(page, 'HISTORY_DOWNLOAD', 110);
    await dlPromiseHist;

    await pressKey(page, 'HISTORY_DELETE', 160);
    expect((await readSimState(page)).expensesCount).toBe(11);
    expect((await readSimState(page)).totals.day).toBe(1_250_000);

    // Man hinh 3: SUMMARY V1.2 (4 tab TODAY/WEEK/MONTH/REVIEW, T2..CN, RED_DAY ❤️, SUMMARY_MORE_TOGGLE 12 nhom, chu ky 10, alarm)
    await pressKey(page, 'NAV_SUMMARY', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).activeView).toBe('SUMMARY');

    await pressKey(page, 'MOTTO_EDIT_TOGGLE', 130);
    await collectSeenDataKeys(page, seenKeys);
    await page.locator('[data-key="MOTTO_INPUT"]').fill('Chi tiêu thông minh, ví xinh rủng rỉnh 🎀');
    await pressKey(page, 'MOTTO_SAVE', 140);
    expect((await readSimState(page)).mottoVi).toBe('Chi tiêu thông minh, ví xinh rủng rỉnh 🎀');

    // Tab 3A: TODAY + 3 Small Wins de phu SMALL_WIN_DELETE_0..2
    await pressKey(page, 'SUMMARY_TAB_TODAY', 130);
    expect((await readSimState(page)).summarySubView).toBe('TODAY');
    const beepBeforeWin = (await readSimState(page)).audio.beepCount;
    for (const winText of ['Tự pha cà phê sáng', 'Đi bộ 30 phút', 'Mang cơm trưa đi làm']) {
      await page.locator('[data-key="SMALL_WIN_INPUT"]').fill(winText);
      await pressKey(page, 'SMALL_WIN_ADD', 120);
    }
    await collectSeenDataKeys(page, seenKeys);
    const afterWins = await readSimState(page);
    expect(afterWins.smallWinsCount).toBe(3);
    expect(afterWins.audio.beepCount).toBeGreaterThan(beepBeforeWin);
    await pressKey(page, 'SMALL_WIN_DELETE_0', 120);
    expect((await readSimState(page)).smallWinsCount).toBe(2);

    await auditViewportGeometry(page, uiAudit, 'summary_today_pastel_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_today_pastel');
    await captureStep(page, states, '15_summary_today_pastel');

    // Tab 3B: WEEK (CR-06 T2..CN, WEEK_PREV/NEXT/TODAY, CR-08 RED_DAY_MODE_TOGGLE ❤️)
    await pressKey(page, 'SUMMARY_TAB_WEEK', 140);
    await collectSeenDataKeys(page, seenKeys);
    const weekInit = await readSimState(page);
    expect(weekInit.summarySubView).toBe('WEEK');
    const baseWeekStart = weekInit.viewedWeekStartDateKey;

    await pressKey(page, 'WEEK_PREV', 110);
    expect((await readSimState(page)).viewedWeekStartDateKey).not.toBe(baseWeekStart);
    await pressKey(page, 'WEEK_NEXT', 110);
    expect((await readSimState(page)).viewedWeekStartDateKey).toBe(baseWeekStart);
    await pressKey(page, 'WEEK_PREV', 110);
    await pressKey(page, 'WEEK_TODAY', 110);
    expect((await readSimState(page)).viewedWeekStartDateKey).toBe(baseWeekStart);

    const todayDay = new Date(weekInit.simTime).getDate();
    await pressKey(page, 'RED_DAY_MODE_TOGGLE', 120);
    expect((await readSimState(page)).redDayMarkMode).toBe(true);
    await pressKey(page, `HEART_DAY_${todayDay}`, 130);
    const afterRedMark = await readSimState(page);
    expect(afterRedMark.activeView).toBe('SUMMARY');
    expect(afterRedMark.redDaysCount).toBe(1);

    await auditViewportGeometry(page, uiAudit, 'summary_week_red_day_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_week_pastel');
    await captureStep(page, states, '16_summary_week_red_day_pastel');

    await pressKey(page, 'RED_DAY_MODE_TOGGLE', 120);
    expect((await readSimState(page)).redDayMarkMode).toBe(false);

    // Tab 3C: MONTH (HEART_DAY_1..31, leadingEmptyCells, mo HISTORY_GRID theo ngay)
    await pressKey(page, 'SUMMARY_TAB_MONTH', 140);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).summarySubView).toBe('MONTH');
    const currentMonthKey = (await readSimState(page)).viewedMonthKey;
    await pressKey(page, 'SUMMARY_MONTH_PREV', 110);
    expect((await readSimState(page)).viewedMonthKey).not.toBe(currentMonthKey);
    await pressKey(page, 'SUMMARY_MONTH_NEXT', 110);
    expect((await readSimState(page)).viewedMonthKey).toBe(currentMonthKey);

    await auditViewportGeometry(page, uiAudit, 'summary_month_pastel_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_month_pastel');
    await captureStep(page, states, '17_summary_month_hearts_pastel');

    await pressKey(page, `HEART_DAY_${todayDay}`, 150);
    await collectSeenDataKeys(page, seenKeys);
    const filteredState = await readSimState(page);
    expect(filteredState.activeView).toBe('HISTORY_GRID');
    expect(filteredState.historyFilterDate).toBeTruthy();

    await pressKey(page, 'HISTORY_CLEAR_DATE_FILTER', 120);
    expect((await readSimState(page)).historyFilterDate).toBeNull();
    await pressKey(page, 'HISTORY_BACK_CALENDAR', 140);
    expect((await readSimState(page)).activeView).toBe('SUMMARY');

    // Tab 3D: REVIEW (The 2x2 Tong ket ky & Phan bo 12 nhom)
    await pressKey(page, 'SUMMARY_TAB_REVIEW', 140);
    await collectSeenDataKeys(page, seenKeys);
    const reviewState = await readSimState(page);
    expect(reviewState.summarySubView).toBe('REVIEW');
    expect(reviewState.habitStats.recordedDaysCount).toBeGreaterThanOrEqual(2);
    await auditViewportGeometry(page, uiAudit, 'summary_review_12cats_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_review_pastel');
    await captureStep(page, states, '18_summary_review_pastel');

    // SUMMARY_MORE_TOGGLE voi du 12 chip FILTER_CAT_0..11 + Chu ky 10 + Han muc 500k (OVER_100) + BUDGET_ALARM_ACK
    await pressKey(page, 'SUMMARY_MORE_TOGGLE', 150);
    await collectSeenDataKeys(page, seenKeys);
    expect((await readSimState(page)).summaryMoreOpen).toBe(true);
    const budgetPlaceholder = (await page.locator('[data-key="BUDGET_INPUT"]').getAttribute('placeholder')) || '';
    expect(budgetPlaceholder.toLowerCase()).not.toContain('vd:');
    expect(budgetPlaceholder.toLowerCase()).not.toContain('800k');

    await auditViewportGeometry(page, uiAudit, 'summary_more_12cats_1366x768');
    await runAxeAudit(page, uiAudit, 'axe_summary_more_open_pastel');

    await page.locator('[data-key="SUMMARY_CYCLE_DAY_INPUT"]').fill('10');
    await pressKey(page, 'SUMMARY_CYCLE_DAY_SAVE', 130);
    expect((await readSimState(page)).cycleStartDay).toBe(10);

    await page.locator('[data-key="BUDGET_INPUT"]').fill('500k');
    await pressKey(page, 'BUDGET_SAVE', 150);
    await collectSeenDataKeys(page, seenKeys);
    const alarmState = await readSimState(page);
    expect(alarmState.monthlyBudget).toBe(500_000);
    expect(alarmState.budgetStatus).toBe('OVER_100');
    expect(alarmState.audio.alarmActive).toBe(true);
    await captureStep(page, states, '19_summary_cycle10_budget_alarm');

    await pressKey(page, 'BUDGET_ALARM_ACK', 140);
    expect((await readSimState(page)).audio.alarmActive).toBe(false);

    for (const fKey of ['FILTER_CAT_0', 'FILTER_CAT_5', 'FILTER_CAT_11', 'FILTER_CAT_ALL']) {
      await pressKey(page, fKey, 70);
    }
    await pressKey(page, 'FILTER_DATE_TODAY', 90);
    await pressKey(page, 'FILTER_DATE_TODAY', 90);
    await pressKey(page, 'SUMMARY_MORE_TOGGLE', 130);
    expect((await readSimState(page)).summaryMoreOpen).toBe(false);

    // Khoi phuc 5 nhom mac dinh (CAT_RESET_DEFAULTS) + THEME_CYCLE + Da man hinh 1920x1080 & 390x844
    await pressKey(page, 'NAV_SETTINGS', 120);
    await pressKey(page, 'SETTINGS_TAB_CATEGORIES', 110);
    await pressKey(page, 'CAT_RESET_DEFAULTS', 130);
    expect((await readSimState(page)).categoriesCount).toBe(5);

    await pressKey(page, 'THEME_CYCLE', 110);
    expect((await readSimState(page)).theme).not.toBe('PASTEL_PINK');
    await pressKey(page, 'SETTINGS_TAB_DISPLAY', 100);
    await pressKey(page, 'THEME_PASTEL_PINK', 110);
    await pressKey(page, 'NAV_CAPTURE', 130);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(220);
    await auditViewportGeometry(page, uiAudit, 'desktop_1920x1080_guide_closed');
    await pressKey(page, 'GUIDE_TOGGLE', 120);
    await auditViewportGeometry(page, uiAudit, 'desktop_1920x1080_guide_open');
    await pressKey(page, 'GUIDE_TOGGLE', 100);
    await captureStep(page, states, '20_desktop_1920x1080');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(220);
    await auditViewportGeometry(page, uiAudit, 'mobile_390x844');
    await captureStep(page, states, '21_mobile_390x844');

    uiAudit.seenDataKeysSummary = {
      count: seenKeys.size,
      keys: Array.from(seenKeys).sort(),
    };
    expect(seenKeys.size, 'Phai phu du 180 phim data-key trong Hop dong V1.2').toBe(180);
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
    await captureStep(page, states, '22_ocr_http_success_8101');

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
    await captureStep(page, states, '23_ocr_http_timeout_fallback');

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
    await captureStep(page, states, '24_ws_isolated_8101');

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

test('Lop 6: Kiem thu thuc chien file:///dist/index.html offline, Persistence V1.2 reload() & XSS', async ({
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

    // 1. Luu chi tieu + XSS note tren file:///
    await pressKey(page, 'SHUTTER_CAPTURE', 150);
    offlineKeyClicked = 'SHUTTER_CAPTURE';
    await page.locator('[data-key="AMOUNT_INPUT"]').fill('800k');
    await page.locator('[data-key="NOTE_INPUT"]').fill('<img src=x onerror=alert(1)>');
    await pressKey(page, 'SAVE_EXPENSE', 180);

    // 2. Vao SETTINGS: them nhom moi 'Mỹ phẩm', doi dau STAR (★), dat cycleStartDay = 10, bat LANG_EN, doi mau
    await pressKey(page, 'NAV_SETTINGS', 140);
    await pressKey(page, 'SETTINGS_TAB_CATEGORIES', 120);
    await page.locator('[data-key="CAT_ADD_NAME_INPUT"]').fill('Mỹ phẩm');
    await pressKey(page, 'CAT_ICON_PICK_COSMETIC', 70);
    await pressKey(page, 'CAT_ADD_SUBMIT', 120);

    await pressKey(page, 'SETTINGS_TAB_DISPLAY', 110);
    await pressKey(page, 'MARKER_STAR', 90);
    await page.locator('[data-key="SETTINGS_CYCLE_DAY_INPUT"]').fill('10');
    await pressKey(page, 'SETTINGS_CYCLE_DAY_SAVE', 110);
    await pressKey(page, 'LANG_EN', 130);
    await pressKey(page, 'THEME_PASTEL_PINK', 120);
    offlinePaletteClicked = 'THEME_PASTEL_PINK';

    // 3. Sang SUMMARY: them Small Win XSS + bat ngay den do ❤️
    await pressKey(page, 'NAV_SUMMARY', 140);
    await pressKey(page, 'SUMMARY_TAB_TODAY', 110);
    await page.locator('[data-key="SMALL_WIN_INPUT"]').fill('<script>alert(2)</script>');
    await pressKey(page, 'SMALL_WIN_ADD', 140);

    await pressKey(page, 'SUMMARY_TAB_WEEK', 120);
    await pressKey(page, 'RED_DAY_MODE_TOGGLE', 110);
    await page.locator('[data-key^="HEART_DAY_"]').first().click();
    await page.waitForTimeout(120);

    // 4. Reload kiem chung toan bo du lieu V1.2 ben vung va XSS vo hai
    await page.reload();
    await page.waitForFunction(() => Boolean((window as unknown as MailocketWindow).__SIM_STATE__), null, {
      timeout: 10_000,
    });
    await page.waitForTimeout(300);

    const afterReload = await readSimState(page);
    persistedAfterReload =
      afterReload.expensesCount === 1 &&
      afterReload.totals.day === 800_000 &&
      afterReload.smallWinsCount === 1 &&
      afterReload.categoriesCount === 6 &&
      afterReload.categoryLabels.includes('Mỹ phẩm') &&
      afterReload.language === 'EN' &&
      afterReload.cycleStartDay === 10 &&
      afterReload.spendingMarker === 'STAR' &&
      afterReload.redDaysCount === 1;

    await pressKey(page, 'NAV_SUMMARY', 140);
    const domSafeSummary = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="lcd-screen"]') ?? document.body;
      const badImg = root.querySelectorAll('img[onerror]').length;
      const badScript = root.querySelectorAll('script').length;
      const text = root.textContent || '';
      return badImg === 0 && badScript === 0 && text.includes('<script>alert(2)</script>');
    });

    await pressKey(page, 'NAV_CAPTURE', 120);
    await pressKey(page, 'SWIPE_FEED', 140);
    const domSafeFeed = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="lcd-screen"]') ?? document.body;
      const badImg = root.querySelectorAll('img[onerror]').length;
      const text = root.textContent || '';
      return badImg === 0 && text.includes('<img src=x onerror=alert(1)>');
    });
    xssNeutralized = !xssDialogTriggered && domSafeSummary && domSafeFeed;

    // 5. Ve CAPTURE va goi __SIM_STEP__(60) tren file:///
    await pressKey(page, 'NAV_CAPTURE', 130);
    const fBefore = (await readSimState(page)).frameCount;
    await page.evaluate(() => (window as unknown as MailocketWindow).__SIM_STEP__?.(60));
    await page.waitForTimeout(220);
    const fAfter = (await readSimState(page)).frameCount;
    offlineStepOk = fAfter > fBefore;

    await auditViewportGeometry(page, uiAudit, 'offline_final_1366x768');
    states.offline_dist_1366 = projectCompactState(await readSimState(page), 'offline_dist_1366', true);

    await page.screenshot({ path: path.join(evidenceDir, 'offline_dist_1366.png') });
    const lcd = page.locator('[data-testid="lcd-screen"], canvas').first();
    if (await lcd.isVisible().catch(() => false)) {
      await lcd.screenshot({ path: path.join(evidenceDir, 'offline_dist_lcd_zoom.png') });
    }

    expect(externalScripts, 'Cam the <script src> ngoai trong dist/index.html').toEqual([]);
    expect(externalStylesheets, 'Cam the <link rel="stylesheet"> ngoai trong dist/index.html').toEqual([]);
    expect(pwaMetaOk, 'Thieu meta iOS Safari PWA trong dist/index.html').toBe(true);
    expect(persistedAfterReload, 'Du lieu V1.2 khong ben vung sau reload() tren file:///').toBe(true);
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
