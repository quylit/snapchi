export type ActiveView =
  | 'CAPTURE'
  | 'HISTORY_FEED'
  | 'HISTORY_GRID'
  | 'SUMMARY'
  | 'SETTINGS';

export type SummarySubView = 'TODAY' | 'WEEK' | 'MONTH' | 'REVIEW';

export type SettingsSubTab = 'DISPLAY' | 'CATEGORIES' | 'DATA';

export type AppLanguage = 'VI' | 'EN';

export type HeartCellStatus = 'EMPTY' | 'WITHIN_BUDGET' | 'RECORDED' | 'OVER_DAILY';

export type SpendingMarkerId = 'DOT' | 'STAR' | 'FLOWER' | 'SPARKLE' | 'BOW';

export type CategoryIconId =
  | 'FOOD_BOWL'
  | 'MILK_TEA'
  | 'SHOPPING_BAG'
  | 'SCOOTER'
  | 'COFFEE'
  | 'BOOK'
  | 'COSMETIC'
  | 'GIFT'
  | 'PASTEL_DOT'
  | 'STAR'
  | 'MINI_HEART'
  | 'FLOWER';

export type CaptureStage = 'VIEWFINDER' | 'COMPOSE';

export type BuiltinCategoryId =
  | 'FOOD'
  | 'SHOPPING'
  | 'TRANSPORT'
  | 'BUBBLE_TEA'
  | 'OTHER';

export type ExpenseCategory = string;

export interface CategoryDefinition {
  id: ExpenseCategory;
  name: string;
  iconId: CategoryIconId;
  isBuiltin: boolean;
  isCustomName: boolean;
  deletable: boolean;
}

export type CategoryMutationResult =
  | {
      ok: true;
      category: CategoryDefinition;
      categories: CategoryDefinition[];
    }
  | {
      ok: false;
      error: string;
    };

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
  | 'CAT_SELECT_0'
  | 'CAT_SELECT_1'
  | 'CAT_SELECT_2'
  | 'CAT_SELECT_3'
  | 'CAT_SELECT_4'
  | 'CAT_SELECT_5'
  | 'CAT_SELECT_6'
  | 'CAT_SELECT_7'
  | 'CAT_SELECT_8'
  | 'CAT_SELECT_9'
  | 'CAT_SELECT_10'
  | 'CAT_SELECT_11'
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
  | 'WEEK_PREV'
  | 'WEEK_TODAY'
  | 'WEEK_NEXT'
  | 'RED_DAY_MODE_TOGGLE'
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
  | 'SUMMARY_CYCLE_DAY_INPUT'
  | 'SUMMARY_CYCLE_DAY_SAVE'
  | 'FILTER_CAT_ALL'
  | 'FILTER_CAT_0'
  | 'FILTER_CAT_1'
  | 'FILTER_CAT_2'
  | 'FILTER_CAT_3'
  | 'FILTER_CAT_4'
  | 'FILTER_CAT_5'
  | 'FILTER_CAT_6'
  | 'FILTER_CAT_7'
  | 'FILTER_CAT_8'
  | 'FILTER_CAT_9'
  | 'FILTER_CAT_10'
  | 'FILTER_CAT_11'
  | 'FILTER_DATE_TODAY'
  | 'BUDGET_INPUT'
  | 'BUDGET_SAVE'
  | 'BUDGET_ALARM_ACK'
  | 'SETTINGS_TAB_DISPLAY'
  | 'SETTINGS_TAB_CATEGORIES'
  | 'SETTINGS_TAB_DATA'
  | 'LANG_VI'
  | 'LANG_EN'
  | 'THEME_DARK_LOCKET'
  | 'THEME_PASTEL_PINK'
  | 'THEME_WARM_CREAM'
  | 'THEME_MINT_FRESH'
  | 'THEME_SOFT_LAVENDER'
  | 'BG_UPLOAD'
  | 'BG_RESET'
  | 'SETTINGS_CYCLE_DAY_INPUT'
  | 'SETTINGS_CYCLE_DAY_SAVE'
  | 'MARKER_DOT'
  | 'MARKER_STAR'
  | 'MARKER_FLOWER'
  | 'MARKER_SPARKLE'
  | 'MARKER_BOW'
  | 'CAT_TARGET_0'
  | 'CAT_TARGET_1'
  | 'CAT_TARGET_2'
  | 'CAT_TARGET_3'
  | 'CAT_TARGET_4'
  | 'CAT_TARGET_5'
  | 'CAT_TARGET_6'
  | 'CAT_TARGET_7'
  | 'CAT_TARGET_8'
  | 'CAT_TARGET_9'
  | 'CAT_TARGET_10'
  | 'CAT_TARGET_11'
  | 'CAT_EDIT_NAME_INPUT'
  | 'CAT_EDIT_SAVE'
  | 'CAT_DELETE'
  | 'CAT_ICON_PICK_FOOD_BOWL'
  | 'CAT_ICON_PICK_MILK_TEA'
  | 'CAT_ICON_PICK_SHOPPING_BAG'
  | 'CAT_ICON_PICK_SCOOTER'
  | 'CAT_ICON_PICK_COFFEE'
  | 'CAT_ICON_PICK_BOOK'
  | 'CAT_ICON_PICK_COSMETIC'
  | 'CAT_ICON_PICK_GIFT'
  | 'CAT_ICON_PICK_PASTEL_DOT'
  | 'CAT_ICON_PICK_STAR'
  | 'CAT_ICON_PICK_MINI_HEART'
  | 'CAT_ICON_PICK_FLOWER'
  | 'CAT_ADD_NAME_INPUT'
  | 'CAT_ADD_SUBMIT'
  | 'CAT_RESET_DEFAULTS'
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
  language: AppLanguage;
  theme: ThemeId;
  customBgDataUrl: string | null;
  monthlyBudget: number;
  cycleStartDay: number;
  spendingMarker: SpendingMarkerId;
  categories: CategoryDefinition[];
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
  redDays?: string[];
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
  iconId: CategoryIconId;
  icon: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface HeartDayCell {
  dateKey: string;
  dayOfMonth: number;
  monthOfYear: number;
  weekdayIndex: number;
  weekdayShortVi: string;
  totalAmount: number;
  compactAmountLabel: string;
  expenseCount: number;
  smallWinCount: number;
  heartLit: boolean;
  isRedDay: boolean;
  markerSymbol: string;
  status: HeartCellStatus;
  isToday: boolean;
}

export interface RealWeekSummary {
  weekStartDateKey: string;
  weekEndDateKey: string;
  labelVi: string;
  rangeLabelVi: string;
  isCurrentWeek: boolean;
  totalAmount: number;
  recordedDaysCount: number;
  keepWalletDaysCount: number;
  redDaysCount: number;
  days: HeartDayCell[];
}

export interface MonthlyHabitStats {
  monthKey: string;
  cycleStartDateKey: string;
  cycleEndDateKey: string;
  cycleLabelVi: string;
  daysInMonth: number;
  dailyBudgetLimit: number;
  monthTotal: number;
  recordedDaysCount: number;
  withinBudgetDaysCount: number;
  redDaysCount: number;
  longestKeepWalletStreak: number;
  currentKeepWalletStreak: number;
  smallWinsCount: number;
}

export interface SummaryReport {
  totals: SummaryTotals;
  monthlyBudget: number;
  cycleStartDay: number;
  activeCycleKey: string;
  activeCycleLabelVi: string;
  budgetUsedRatio: number;
  budgetStatus: BudgetStatus;
  budgetMessageVi: string;
  byCategory: Record<string, number>;
  breakdown: CategoryBreakdownItem[];
  filteredExpenses: ExpenseRecord[];
  viewedMonthKey: string;
  viewedWeekStartDateKey: string;
  leadingEmptyCells: number;
  habitStats: MonthlyHabitStats;
  heartCalendarDays: HeartDayCell[];
  viewedWeek: RealWeekSummary;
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
  settingsSubTab: SettingsSubTab;
  language: AppLanguage;
  viewedWeekStartDateKey: string;
  viewedMonthKey: string;
  cycleStartDay: number;
  redDayMarkMode: boolean;
  redDaysCount: number;
  spendingMarker: SpendingMarkerId;
  categoriesCount: number;
  categoryLabels: string[];
  editingCategoryId: ExpenseCategory;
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
  redDays: string[];
  settings: AppSettings;
  summary: SummaryReport;
  viewedMonthKey: string;
  viewedWeekStartDateKey: string;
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
  shiftViewedWeek(deltaWeeks: -1 | 1): string;
  resetViewedWeekToToday(): string;
  setCycleStartDay(day: number): Promise<number>;
  toggleRedDay(dateKey: string): Promise<boolean>;
  isRedDay(dateKey: string): boolean;
  setSpendingMarker(marker: SpendingMarkerId): Promise<void>;
  setLanguage(language: AppLanguage): Promise<void>;
  getCategories(): CategoryDefinition[];
  getCategoryDisplay(categoryId: ExpenseCategory): {
    id: ExpenseCategory;
    label: string;
    iconId: CategoryIconId;
    icon: string;
  };
  addCategory(name: string, iconId?: CategoryIconId): Promise<CategoryMutationResult>;
  renameCategory(categoryId: ExpenseCategory, newName: string): Promise<CategoryMutationResult>;
  setCategoryIcon(categoryId: ExpenseCategory, iconId: CategoryIconId): Promise<boolean>;
  deleteCategory(categoryId: ExpenseCategory): Promise<{ ok: boolean; reassignedCount: number }>;
  resetCategoriesToDefault(): Promise<CategoryDefinition[]>;
  getCategoryIconSymbol(categoryId: ExpenseCategory): string;
  getSpendingMarkerSymbol(marker?: SpendingMarkerId): string;
  getAmountPlaceholder(language?: AppLanguage): string;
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
