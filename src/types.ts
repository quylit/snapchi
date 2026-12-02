export type ActiveView =
  | 'CAPTURE'
  | 'HISTORY_FEED'
  | 'HISTORY_GRID'
  | 'SUMMARY'
  | 'SETTINGS';

export type SummarySubView = 'TODAY' | 'WEEK' | 'MONTH' | 'REVIEW';

export type MonthWeekIndex = 1 | 2 | 3 | 4;

export type HeartCellStatus = 'EMPTY' | 'WITHIN_BUDGET' | 'RECORDED' | 'OVER_DAILY';

export type CaptureStage = 'VIEWFINDER' | 'COMPOSE';

export type ExpenseCategory =
  | 'FOOD'
  | 'SHOPPING'
  | 'TRANSPORT'
  | 'BUBBLE_TEA'
  | 'OTHER';

export type CaptionPosition = 'CENTER' | 'BOTTOM';

export type ThemeId =
  | 'DARK_LOCKET'
  | 'PASTEL_PINK'
  | 'WARM_CREAM'
  | 'MINT_FRESH'
  | 'SOFT_LAVENDER';

export type PaletteMode = 'DAY' | 'DUSK' | 'NIGHT';

export type BudgetStatus = 'UNSET' | 'OK' | 'WARN_80' | 'OVER_100';

export type OcrStatus = 'IDLE' | 'SCANNING' | 'SUCCESS' | 'FALLBACK_MANUAL';

export type BackupImportMode = 'MERGE' | 'REPLACE';

export type CameraFacing = 'ENVIRONMENT' | 'USER';

export type DataKey =
  | 'NAV_CAPTURE'
  | 'NAV_SUMMARY'
  | 'THEME_CYCLE'
  | 'NAV_SETTINGS'
  | 'GUIDE_TOGGLE'
  | 'PICK_GALLERY'
  | 'SHUTTER_CAPTURE'
  | 'CAMERA_FLIP'
  | 'SWIPE_FEED'
  | 'OPEN_GRID'
  | 'AMOUNT_INPUT'
  | 'NOTE_INPUT'
  | 'CAPTION_POS_CENTER'
  | 'CAPTION_POS_BOTTOM'
  | 'OCR_SCAN'
  | 'CAT_FOOD'
  | 'CAT_SHOPPING'
  | 'CAT_TRANSPORT'
  | 'CAT_BUBBLE_TEA'
  | 'CAT_OTHER'
  | 'SAVE_EXPENSE'
  | 'DOWNLOAD_PHOTO'
  | 'RETAKE_PHOTO'
  | 'VIEW_MODE_FEED'
  | 'VIEW_MODE_GRID'
  | 'FEED_PREV'
  | 'FEED_NEXT'
  | 'HISTORY_MONTH_PREV'
  | 'HISTORY_MONTH_NEXT'
  | 'HISTORY_CLEAR_DATE_FILTER'
  | 'HISTORY_BACK_CALENDAR'
  | 'GRID_PAGE_PREV'
  | 'GRID_PAGE_NEXT'
  | 'GRID_ITEM_0'
  | 'GRID_ITEM_1'
  | 'GRID_ITEM_2'
  | 'GRID_ITEM_3'
  | 'GRID_ITEM_4'
  | 'GRID_ITEM_5'
  | 'GRID_ITEM_6'
  | 'GRID_ITEM_7'
  | 'GRID_ITEM_8'
  | 'HISTORY_EDIT'
  | 'HISTORY_EDIT_SAVE'
  | 'HISTORY_EDIT_CANCEL'
  | 'HISTORY_DOWNLOAD'
  | 'HISTORY_DELETE'
  | 'SUMMARY_TAB_TODAY'
  | 'SUMMARY_TAB_WEEK'
  | 'SUMMARY_TAB_MONTH'
  | 'SUMMARY_TAB_REVIEW'
  | 'SUMMARY_MONTH_PREV'
  | 'SUMMARY_MONTH_NEXT'
  | 'WEEK_SELECT_1'
  | 'WEEK_SELECT_2'
  | 'WEEK_SELECT_3'
  | 'WEEK_SELECT_4'
  | 'HEART_DAY_1'
  | 'HEART_DAY_2'
  | 'HEART_DAY_3'
  | 'HEART_DAY_4'
  | 'HEART_DAY_5'
  | 'HEART_DAY_6'
  | 'HEART_DAY_7'
  | 'HEART_DAY_8'
  | 'HEART_DAY_9'
  | 'HEART_DAY_10'
  | 'HEART_DAY_11'
  | 'HEART_DAY_12'
  | 'HEART_DAY_13'
  | 'HEART_DAY_14'
  | 'HEART_DAY_15'
  | 'HEART_DAY_16'
  | 'HEART_DAY_17'
  | 'HEART_DAY_18'
  | 'HEART_DAY_19'
  | 'HEART_DAY_20'
  | 'HEART_DAY_21'
  | 'HEART_DAY_22'
  | 'HEART_DAY_23'
  | 'HEART_DAY_24'
  | 'HEART_DAY_25'
  | 'HEART_DAY_26'
  | 'HEART_DAY_27'
  | 'HEART_DAY_28'
  | 'HEART_DAY_29'
  | 'HEART_DAY_30'
  | 'HEART_DAY_31'
  | 'MOTTO_EDIT_TOGGLE'
  | 'MOTTO_INPUT'
  | 'MOTTO_SAVE'
  | 'SMALL_WIN_INPUT'
  | 'SMALL_WIN_ADD'
  | 'SMALL_WIN_DELETE_0'
  | 'SMALL_WIN_DELETE_1'
  | 'SMALL_WIN_DELETE_2'
  | 'SUMMARY_MORE_TOGGLE'
  | 'FILTER_CAT_ALL'
  | 'FILTER_CAT_FOOD'
  | 'FILTER_CAT_SHOPPING'
  | 'FILTER_CAT_TRANSPORT'
  | 'FILTER_CAT_BUBBLE_TEA'
  | 'FILTER_CAT_OTHER'
  | 'FILTER_DATE_TODAY'
  | 'BUDGET_INPUT'
  | 'BUDGET_SAVE'
  | 'BUDGET_ALARM_ACK'
  | 'THEME_DARK_LOCKET'
  | 'THEME_PASTEL_PINK'
  | 'THEME_WARM_CREAM'
  | 'THEME_MINT_FRESH'
  | 'THEME_SOFT_LAVENDER'
  | 'BG_UPLOAD'
  | 'BG_RESET'
  | 'GEMINI_KEY_INPUT'
  | 'GEMINI_KEY_SAVE'
  | 'GEMINI_KEY_CLEAR'
  | 'BACKUP_EXPORT_JSON'
  | 'BACKUP_IMPORT_MODE_MERGE'
  | 'BACKUP_IMPORT_MODE_REPLACE'
  | 'BACKUP_IMPORT_JSON'
  | 'SAFARI_GUIDE_TOGGLE';

export interface ExpenseRecord {
  id: string;
  amount: number;
  compactAmountLabel: string;
  note: string;
  category: ExpenseCategory;
  captionPosition: CaptionPosition;
  imageDataUrl: string;
  bakedImageDataUrl: string;
  createdAt: number;
  updatedAt: number;
}

export interface ExpenseDraftInput {
  amount: number;
  compactAmountLabel: string;
  note: string;
  category: ExpenseCategory;
  captionPosition: CaptionPosition;
  imageDataUrl: string;
  bakedImageDataUrl: string;
  createdAt?: number;
}

export interface ExpenseUpdatePatch {
  amount: number;
  compactAmountLabel: string;
  note: string;
  category: ExpenseCategory;
  captionPosition: CaptionPosition;
  bakedImageDataUrl: string;
}

export interface SmallWinItem {
  id: string;
  text: string;
  dateKey: string;
  createdAt: number;
}

export interface AppSettings {
  theme: ThemeId;
  customBgDataUrl: string | null;
  monthlyBudget: number;
  mottoVi: string;
  geminiApiKey: string;
  soundEnabled: boolean;
  preferBackupMode: BackupImportMode;
}

export interface BackupPayloadV1 {
  schemaVersion: 1;
  exportedAt: string;
  app: 'mailocket';
  settings: Omit<AppSettings, 'geminiApiKey'>;
  expenses: ExpenseRecord[];
  smallWins?: SmallWinItem[];
}

export type AmountParseResult =
  | {
      ok: true;
      amount: number;
      compactLabel: string;
      fullLabel: string;
    }
  | {
      ok: false;
      error: string;
    };

export interface SummaryTotals {
  day: number;
  week: number;
  month: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  labelVi: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface HeartDayCell {
  dateKey: string;
  dayOfMonth: number;
  weekdayShortVi: string;
  weekIndex: MonthWeekIndex;
  totalAmount: number;
  compactAmountLabel: string;
  expenseCount: number;
  smallWinCount: number;
  heartLit: boolean;
  status: HeartCellStatus;
  isToday: boolean;
}

export interface WeekRhythmSummary {
  weekIndex: MonthWeekIndex;
  labelVi: string;
  rangeLabelVi: string;
  totalAmount: number;
  recordedDaysCount: number;
  heartDaysCount: number;
  days: HeartDayCell[];
}

export interface MonthlyHabitStats {
  monthKey: string;
  daysInMonth: number;
  dailyBudgetLimit: number;
  monthTotal: number;
  recordedDaysCount: number;
  withinBudgetDaysCount: number;
  longestKeepWalletStreak: number;
  currentKeepWalletStreak: number;
  smallWinsCount: number;
}

export interface SummaryReport {
  totals: SummaryTotals;
  monthlyBudget: number;
  budgetUsedRatio: number;
  budgetStatus: BudgetStatus;
  budgetMessageVi: string;
  byCategory: Record<ExpenseCategory, number>;
  breakdown: CategoryBreakdownItem[];
  filteredExpenses: ExpenseRecord[];
  viewedMonthKey: string;
  selectedWeek: MonthWeekIndex;
  habitStats: MonthlyHabitStats;
  heartCalendarDays: HeartDayCell[];
  weeks: WeekRhythmSummary[];
  todaySmallWins: SmallWinItem[];
  monthSmallWins: SmallWinItem[];
}

export interface OcrExtractPayload {
  amount: number;
  note: string;
  category: ExpenseCategory;
}

export type OcrScanOutcome =
  | {
      ok: true;
      data: OcrExtractPayload;
      source: 'ENDPOINT' | 'GEMINI' | 'WS';
    }
  | {
      ok: false;
      status: 'FALLBACK_MANUAL';
      messageVi: string;
    };

export interface SimAudioState {
  beepCount: number;
  alarmActive: boolean;
}

export interface SimState {
  frameCount: number;
  audio: SimAudioState;
  activeView: ActiveView;
  summarySubView: SummarySubView;
  selectedWeek: MonthWeekIndex;
  viewedMonthKey: string;
  historyFilterDate: string | null;
  summaryMoreOpen: boolean;
  captureStage: CaptureStage;
  theme: ThemeId;
  paletteMode: PaletteMode;
  customBgActive: boolean;
  guideOpen: boolean;
  expensesCount: number;
  smallWinsCount: number;
  mottoVi: string;
  habitStats: MonthlyHabitStats;
  totals: SummaryTotals;
  monthlyBudget: number;
  budgetStatus: BudgetStatus;
  ocrStatus: OcrStatus;
  online: boolean;
  simTime: number;
  selectedCategory: ExpenseCategory;
  filterCategory: ExpenseCategory | 'ALL';
  filterTodayOnly: boolean;
  captionPosition: CaptionPosition;
  cameraFacing: CameraFacing;
  lastToastVi: string;
}

export interface StoreSnapshot {
  expenses: ExpenseRecord[];
  smallWins: SmallWinItem[];
  settings: AppSettings;
  summary: SummaryReport;
  viewedMonthKey: string;
  selectedWeek: MonthWeekIndex;
  historyFilterDate: string | null;
  simTime: number;
  ocrStatus: OcrStatus;
  online: boolean;
  budgetAlarmAcknowledged: boolean;
  lastToastVi: string;
}

export interface MailocketCoreApi {
  init(): Promise<StoreSnapshot>;
  getSnapshot(): StoreSnapshot;
  subscribe(listener: (snapshot: StoreSnapshot) => void): () => void;
  parseAmountInput(raw: string): AmountParseResult;
  formatCompactVnd(amount: number): string;
  formatFullVnd(amount: number): string;
  addExpense(draft: ExpenseDraftInput): Promise<ExpenseRecord>;
  updateExpense(id: string, patch: ExpenseUpdatePatch): Promise<ExpenseRecord | null>;
  deleteExpense(id: string): Promise<boolean>;
  setMotto(mottoVi: string): Promise<string>;
  addSmallWin(text: string): Promise<SmallWinItem>;
  deleteSmallWin(id: string): Promise<boolean>;
  setViewedMonth(monthKey: string): void;
  shiftViewedMonth(deltaMonths: -1 | 1): string;
  setSelectedWeek(week: MonthWeekIndex): void;
  setHistoryFilterDate(dateKey: string | null): void;
  getExpensesForDate(dateKey: string): ExpenseRecord[];
  setTheme(theme: ThemeId): Promise<void>;
  cycleTheme(): Promise<ThemeId>;
  setCustomBackground(dataUrl: string | null): Promise<void>;
  setMonthlyBudget(budget: number): Promise<void>;
  acknowledgeBudgetAlarm(): void;
  setGeminiApiKey(apiKey: string): Promise<void>;
  setPreferBackupMode(mode: BackupImportMode): Promise<void>;
  exportBackupJson(): string;
  importBackupJson(
    rawJson: string,
    mode: BackupImportMode
  ): Promise<{ importedCount: number; totalCount: number }>;
  scanReceipt(
    imageDataUrl: string,
    options?: { ocrEndpoint?: string | null; timeoutMs?: number }
  ): Promise<OcrScanOutcome>;
  setQueryFilters(category: ExpenseCategory | 'ALL', todayOnly: boolean): void;
  stepSimulation(deltaSeconds: number): StoreSnapshot;
  getPaletteMode(theme: ThemeId): PaletteMode;
}

export interface MailocketUiApi {
  mount(root: HTMLElement): void;
  syncFromCore(snapshot: StoreSnapshot): void;
  advanceVisualFrame(deltaSeconds: number): void;
  getSimState(): SimState;
  destroy(): void;
}

declare global {
  interface Window {
    __SIM_STATE__: SimState;
    __SIM_STEP__: (deltaSeconds: number) => void;
  }
}
