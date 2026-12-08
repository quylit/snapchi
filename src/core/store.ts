import type {
  AppLanguage,
  AppSettings,
  BackupImportMode,
  BackupPayloadV1,
  BudgetStatus,
  CategoryDefinition,
  CategoryIconId,
  CategoryMutationResult,
  ExpenseCategory,
  ExpenseDraftInput,
  ExpenseRecord,
  ExpenseUpdatePatch,
  MailocketCoreApi,
  OcrScanOutcome,
  OcrStatus,
  PaletteMode,
  SmallWinItem,
  SpendingMarkerId,
  StoreSnapshot,
  SummaryReport,
  ThemeId,
} from '../types.ts';
import { formatCompactVnd, formatFullVnd, parseAmountInput } from './amountParser.ts';
import {
  CATEGORY_ICON_SYMBOLS,
  SPENDING_MARKER_SYMBOLS,
  getAmountPlaceholder,
  resolveCategoryLabel,
} from './i18n.ts';
import {
  type OcrWsBridge,
  createOptionalOcrWsBridge,
  mergeApiKeys,
  parseDualApiKeys,
  runReceiptOcr,
} from './ocrClient.ts';
import {
  MAX_CATEGORIES,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_EXPENSE_AMOUNT,
  clampCycleStartDay,
  createDefaultAppSettings,
  createDefaultCategories,
  isValidCategoryIconId,
  normalizeCategoryKey,
  normalizeMottoVi,
  normalizeRedDays,
  normalizeSmallWinText,
  sanitizeBackupPayload,
} from './schemas.ts';
import { type PersistedState, createStorageAdapter } from './storage.ts';
import {
  buildSummaryReport,
  filterExpensesForDate,
  getMondayDateKey,
  parseMonthKey,
  resolveActiveCycleKey,
  shiftDateKey,
  shiftMonthKey,
  toLocalDateKey,
} from './summaryEngine.ts';

const THEME_ORDER: readonly ThemeId[] = [
  'DARK_LOCKET',
  'PASTEL_PINK',
  'WARM_CREAM',
  'MINT_FRESH',
  'SOFT_LAVENDER',
];

const THEME_PALETTE_MAP: Record<ThemeId, PaletteMode> = {
  DARK_LOCKET: 'NIGHT',
  PASTEL_PINK: 'DAY',
  WARM_CREAM: 'DAY',
  MINT_FRESH: 'DUSK',
  SOFT_LAVENDER: 'DUSK',
};

let idCounter = 0;

function generateId(prefix: string): string {
  idCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${idCounter}`;
}

function dedupeById<T extends { id: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
}

function msg(lang: AppLanguage, vi: string, en: string): string {
  return lang === 'EN' ? en : vi;
}

export function createMailocketCore(options?: {
  initialSimTime?: number;
  forceMemoryStorage?: boolean;
}): MailocketCoreApi {
  const storage = createStorageAdapter(options?.forceMemoryStorage ?? false);

  let simTime = options?.initialSimTime ?? Date.now();
  let expenses: ExpenseRecord[] = [];
  let smallWins: SmallWinItem[] = [];
  let redDays: string[] = [];
  let settings: AppSettings = createDefaultAppSettings();
  let viewedMonthKey = resolveActiveCycleKey(simTime, settings.cycleStartDay);
  let viewedWeekStartDateKey = getMondayDateKey(simTime);
  let historyFilterDate: string | null = null;
  let filterCategory: ExpenseCategory | 'ALL' = 'ALL';
  let filterTodayOnly = false;
  let ocrStatus: OcrStatus = 'IDLE';
  let online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  let budgetAlarmAcknowledged = false;
  let lastToastVi = '';
  let prevBudgetStatus: BudgetStatus = 'UNSET';
  let ocrRequestSeq = 0;
  let initialized = false;
  let wsBridge: OcrWsBridge | null = null;

  const listeners = new Set<(snapshot: StoreSnapshot) => void>();

  const resolveValidExpenseCategory = (rawCategory: string): ExpenseCategory => {
    const valid = settings.categories.some((c) => c.id === rawCategory);
    if (valid) {
      return rawCategory;
    }
    return settings.categories.some((c) => c.id === 'OTHER')
      ? 'OTHER'
      : (settings.categories[0]?.id ?? 'OTHER');
  };

  const computeSummary = (): SummaryReport =>
    buildSummaryReport({
      expenses,
      smallWins,
      redDays,
      categories: settings.categories,
      language: settings.language,
      theme: settings.theme,
      spendingMarker: settings.spendingMarker,
      cycleStartDay: settings.cycleStartDay,
      monthlyBudget: settings.monthlyBudget,
      simTime,
      viewedMonthKey,
      viewedWeekStartDateKey,
      filterCategory,
      filterTodayOnly,
    });

  let cachedSummary: SummaryReport = computeSummary();

  const syncBudgetAlarmState = (
    summary: SummaryReport,
    forceResetOnOver = false
  ): void => {
    if (summary.budgetStatus !== 'OVER_100') {
      budgetAlarmAcknowledged = false;
    } else if (forceResetOnOver || prevBudgetStatus !== 'OVER_100') {
      budgetAlarmAcknowledged = false;
    }
    prevBudgetStatus = summary.budgetStatus;
  };

  const getSnapshot = (): StoreSnapshot => ({
    expenses: [...expenses],
    smallWins: [...smallWins],
    redDays: [...redDays],
    settings: {
      ...settings,
      categories: settings.categories.map((cat) => ({ ...cat })),
    },
    summary: cachedSummary,
    viewedMonthKey,
    viewedWeekStartDateKey,
    historyFilterDate,
    simTime,
    ocrStatus,
    online,
    budgetAlarmAcknowledged,
    lastToastVi,
  });

  const emit = (forceResetOnOver = false): void => {
    cachedSummary = computeSummary();
    syncBudgetAlarmState(cachedSummary, forceResetOnOver);
    const snapshot = getSnapshot();
    for (const listener of listeners) {
      listener(snapshot);
    }
  };

  const persistState = async (): Promise<void> => {
    const data: PersistedState = {
      expenses: [...expenses],
      smallWins: [...smallWins],
      redDays: [...redDays],
      settings: {
        ...settings,
        categories: settings.categories.map((cat) => ({ ...cat })),
      },
    };
    await storage.save(data);
  };

  const bindBrowserListeners = (): void => {
    if (initialized || typeof window === 'undefined') {
      return;
    }
    initialized = true;
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('online', () => {
        online = true;
        emit();
      });
      window.addEventListener('offline', () => {
        online = false;
        emit();
      });
    }
    wsBridge = createOptionalOcrWsBridge(
      (outcome) => {
        if (outcome.ok) {
          ocrStatus = 'SUCCESS';
          lastToastVi = msg(
            settings.language,
            'Đã nhận dữ liệu hóa đơn.',
            'Received receipt data.'
          );
          emit();
        }
      },
      () => settings.categories
    );
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('beforeunload', () => {
        wsBridge?.destroy();
        wsBridge = null;
      });
    }
  };

  const hasDuplicateCategoryName = (
    candidateName: string,
    excludeId?: string
  ): boolean => {
    const key = normalizeCategoryKey(candidateName);
    return settings.categories.some((cat) => {
      if (excludeId && cat.id === excludeId) {
        return false;
      }
      const localizedName = resolveCategoryLabel(cat, settings.language);
      return (
        normalizeCategoryKey(localizedName) === key ||
        normalizeCategoryKey(cat.name) === key
      );
    });
  };

  return {
    async init(): Promise<StoreSnapshot> {
      const loaded = await storage.load();
      expenses = loaded.expenses;
      smallWins = loaded.smallWins;
      redDays = normalizeRedDays(loaded.redDays);
      settings = {
        ...loaded.settings,
        mottoVi: normalizeMottoVi(loaded.settings.mottoVi),
        categories: loaded.settings.categories.map((cat) => ({ ...cat })),
      };
      viewedMonthKey = resolveActiveCycleKey(simTime, settings.cycleStartDay);
      viewedWeekStartDateKey = getMondayDateKey(simTime);
      online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      bindBrowserListeners();
      emit();
      return getSnapshot();
    },

    getSnapshot,

    subscribe(listener: (snapshot: StoreSnapshot) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    parseAmountInput: (raw: string) => parseAmountInput(raw, settings.language),
    formatCompactVnd,
    formatFullVnd,

    async addExpense(draft: ExpenseDraftInput): Promise<ExpenseRecord> {
      const rawAmount = Number.isFinite(draft.amount) ? Math.round(draft.amount) : 1;
      const safeAmount = Math.min(Math.max(rawAmount, 1), MAX_EXPENSE_AMOUNT);
      const createdAt = draft.createdAt ?? simTime;
      const record: ExpenseRecord = {
        id: generateId('exp'),
        amount: safeAmount,
        compactAmountLabel:
          draft.compactAmountLabel.trim() || formatCompactVnd(safeAmount),
        note: draft.note.trim().slice(0, 300),
        category: resolveValidExpenseCategory(draft.category),
        captionPosition: draft.captionPosition,
        imageDataUrl: draft.imageDataUrl,
        bakedImageDataUrl: draft.bakedImageDataUrl,
        createdAt,
        updatedAt: createdAt,
      };
      expenses = [record, ...expenses];
      lastToastVi = msg(
        settings.language,
        'Đã lưu chi tiêu mới.',
        'Saved new expense.'
      );
      await persistState();
      emit();
      return record;
    },

    async updateExpense(
      id: string,
      patch: ExpenseUpdatePatch
    ): Promise<ExpenseRecord | null> {
      const idx = expenses.findIndex((item) => item.id === id);
      if (idx === -1) {
        return null;
      }
      const existing = expenses[idx];
      const rawAmount = Number.isFinite(patch.amount)
        ? Math.round(patch.amount)
        : existing.amount;
      const safeAmount = Math.min(Math.max(rawAmount, 1), MAX_EXPENSE_AMOUNT);
      const updated: ExpenseRecord = {
        ...existing,
        amount: safeAmount,
        compactAmountLabel:
          patch.compactAmountLabel.trim() || formatCompactVnd(safeAmount),
        note: patch.note.trim().slice(0, 300),
        category: resolveValidExpenseCategory(patch.category),
        captionPosition: patch.captionPosition,
        bakedImageDataUrl: patch.bakedImageDataUrl,
        updatedAt: simTime,
      };
      expenses = expenses.map((item, i) => (i === idx ? updated : item));
      lastToastVi = msg(
        settings.language,
        'Đã cập nhật chi tiêu.',
        'Updated expense.'
      );
      await persistState();
      emit();
      return updated;
    },

    async deleteExpense(id: string): Promise<boolean> {
      const next = expenses.filter((item) => item.id !== id);
      if (next.length === expenses.length) {
        return false;
      }
      expenses = next;
      lastToastVi = msg(
        settings.language,
        'Đã xóa khoản chi.',
        'Deleted expense.'
      );
      await persistState();
      emit();
      return true;
    },

    async setMotto(mottoVi: string): Promise<string> {
      const normalized = normalizeMottoVi(mottoVi);
      settings = { ...settings, mottoVi: normalized };
      lastToastVi = msg(
        settings.language,
        'Đã cập nhật câu nhắn động lực.',
        'Updated daily motto.'
      );
      await persistState();
      emit();
      return normalized;
    },

    async addSmallWin(text: string): Promise<SmallWinItem> {
      const normalized = normalizeSmallWinText(text);
      const dateKey = toLocalDateKey(simTime);
      if (!normalized) {
        lastToastVi = msg(
          settings.language,
          'Vui lòng nhập điều tích cực nhỏ.',
          'Please enter a small win.'
        );
        emit();
        return {
          id: '',
          text: '',
          dateKey,
          createdAt: simTime,
        };
      }
      const item: SmallWinItem = {
        id: generateId('win'),
        text: normalized,
        dateKey,
        createdAt: simTime,
      };
      smallWins = [item, ...smallWins];
      lastToastVi = msg(
        settings.language,
        'Đã thêm chiến thắng nhỏ!',
        'Added small win!'
      );
      await persistState();
      emit();
      return item;
    },

    async deleteSmallWin(id: string): Promise<boolean> {
      const next = smallWins.filter((item) => item.id !== id);
      if (next.length === smallWins.length) {
        return false;
      }
      smallWins = next;
      lastToastVi = msg(
        settings.language,
        'Đã xóa chiến thắng nhỏ.',
        'Deleted small win.'
      );
      await persistState();
      emit();
      return true;
    },

    setViewedMonth(monthKey: string): void {
      if (!parseMonthKey(monthKey)) {
        return;
      }
      if (viewedMonthKey !== monthKey) {
        viewedMonthKey = monthKey;
        historyFilterDate = null;
        emit();
      }
    },

    shiftViewedMonth(deltaMonths: -1 | 1): string {
      viewedMonthKey = shiftMonthKey(viewedMonthKey, deltaMonths);
      historyFilterDate = null;
      emit();
      return viewedMonthKey;
    },

    shiftViewedWeek(deltaWeeks: -1 | 1): string {
      viewedWeekStartDateKey = shiftDateKey(viewedWeekStartDateKey, deltaWeeks * 7);
      emit();
      return viewedWeekStartDateKey;
    },

    resetViewedWeekToToday(): string {
      viewedWeekStartDateKey = getMondayDateKey(simTime);
      emit();
      return viewedWeekStartDateKey;
    },

    async setCycleStartDay(day: number): Promise<number> {
      const clamped = clampCycleStartDay(day);
      settings = { ...settings, cycleStartDay: clamped };
      viewedMonthKey = resolveActiveCycleKey(simTime, clamped);
      historyFilterDate = null;
      lastToastVi = msg(
        settings.language,
        `Đã đặt ngày đầu kỳ là ngày ${clamped}.`,
        `Cycle start day set to ${clamped}.`
      );
      await persistState();
      emit(true);
      return clamped;
    },

    async toggleRedDay(dateKey: string): Promise<boolean> {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        return false;
      }
      const exists = redDays.includes(dateKey);
      redDays = exists
        ? redDays.filter((d) => d !== dateKey)
        : [...redDays, dateKey].sort();
      const nowRed = !exists;
      lastToastVi = nowRed
        ? msg(settings.language, 'Đã chấm ngày đèn đỏ ❤️.', 'Marked red day ❤️.')
        : msg(settings.language, 'Đã bỏ dấu ngày đèn đỏ.', 'Unmarked red day.');
      await persistState();
      emit();
      return nowRed;
    },

    isRedDay(dateKey: string): boolean {
      return redDays.includes(dateKey);
    },

    async setSpendingMarker(marker: SpendingMarkerId): Promise<void> {
      settings = { ...settings, spendingMarker: marker };
      lastToastVi = msg(
        settings.language,
        `Đã đổi dấu ngày chi tiêu thành ${SPENDING_MARKER_SYMBOLS[marker]}.`,
        `Spending marker changed to ${SPENDING_MARKER_SYMBOLS[marker]}.`
      );
      await persistState();
      emit();
    },

    async setLanguage(language: AppLanguage): Promise<void> {
      const nextCategories = settings.categories.map((cat) => {
        if (cat.isBuiltin && !cat.isCustomName) {
          return {
            ...cat,
            name: resolveCategoryLabel(cat, language),
          };
        }
        return cat;
      });
      settings = { ...settings, language, categories: nextCategories };
      lastToastVi = msg(
        language,
        'Đã chuyển sang Tiếng Việt.',
        'Switched to English.'
      );
      await persistState();
      emit();
    },

    getCategories(): CategoryDefinition[] {
      return settings.categories.map((cat) => ({ ...cat }));
    },

    getCategoryDisplay(categoryId: ExpenseCategory): {
      id: ExpenseCategory;
      label: string;
      iconId: CategoryIconId;
      icon: string;
    } {
      const found =
        settings.categories.find((cat) => cat.id === categoryId) ??
        settings.categories.find((cat) => cat.id === 'OTHER') ??
        settings.categories[0];
      if (!found) {
        return {
          id: 'OTHER',
          label: settings.language === 'EN' ? 'Other' : 'Khác',
          iconId: 'STAR',
          icon: CATEGORY_ICON_SYMBOLS.STAR,
        };
      }
      return {
        id: found.id,
        label: resolveCategoryLabel(found, settings.language),
        iconId: found.iconId,
        icon: CATEGORY_ICON_SYMBOLS[found.iconId] ?? '★',
      };
    },

    async addCategory(
      name: string,
      iconId: CategoryIconId = 'STAR'
    ): Promise<CategoryMutationResult> {
      const normalized =
        typeof name === 'string'
          ? name.trim().replace(/\s+/g, ' ').slice(0, MAX_CATEGORY_NAME_LENGTH)
          : '';
      if (!normalized) {
        const error = msg(
          settings.language,
          'Tên nhóm không được để trống.',
          'Category name cannot be empty.'
        );
        lastToastVi = error;
        emit();
        return { ok: false, error };
      }
      if (settings.categories.length >= MAX_CATEGORIES) {
        const error = msg(
          settings.language,
          'Đã đạt giới hạn tối đa 12 nhóm chi tiêu.',
          'Maximum of 12 categories reached.'
        );
        lastToastVi = error;
        emit();
        return { ok: false, error };
      }
      if (hasDuplicateCategoryName(normalized)) {
        const error = msg(
          settings.language,
          'Tên nhóm chi tiêu đã tồn tại.',
          'Category name already exists.'
        );
        lastToastVi = error;
        emit();
        return { ok: false, error };
      }

      const safeIcon: CategoryIconId = isValidCategoryIconId(iconId)
        ? iconId
        : 'STAR';
      const newCategory: CategoryDefinition = {
        id: generateId('cat'),
        name: normalized,
        iconId: safeIcon,
        isBuiltin: false,
        isCustomName: true,
        deletable: true,
      };
      settings = {
        ...settings,
        categories: [...settings.categories, newCategory],
      };
      lastToastVi = msg(
        settings.language,
        `Đã thêm nhóm "${normalized}".`,
        `Added category "${normalized}".`
      );
      await persistState();
      emit();
      return {
        ok: true,
        category: { ...newCategory },
        categories: settings.categories.map((cat) => ({ ...cat })),
      };
    },

    async renameCategory(
      categoryId: ExpenseCategory,
      newName: string
    ): Promise<CategoryMutationResult> {
      const target = settings.categories.find((cat) => cat.id === categoryId);
      if (!target) {
        const error = msg(
          settings.language,
          'Không tìm thấy nhóm chi tiêu.',
          'Category not found.'
        );
        return { ok: false, error };
      }
      const normalized =
        typeof newName === 'string'
          ? newName.trim().replace(/\s+/g, ' ').slice(0, MAX_CATEGORY_NAME_LENGTH)
          : '';
      if (!normalized) {
        const error = msg(
          settings.language,
          'Tên nhóm không được để trống.',
          'Category name cannot be empty.'
        );
        lastToastVi = error;
        emit();
        return { ok: false, error };
      }
      if (hasDuplicateCategoryName(normalized, categoryId)) {
        const error = msg(
          settings.language,
          'Tên nhóm chi tiêu đã tồn tại.',
          'Category name already exists.'
        );
        lastToastVi = error;
        emit();
        return { ok: false, error };
      }

      const updatedCategory: CategoryDefinition = {
        ...target,
        name: normalized,
        isCustomName: true,
      };
      settings = {
        ...settings,
        categories: settings.categories.map((cat) =>
          cat.id === categoryId ? updatedCategory : cat
        ),
      };
      lastToastVi = msg(
        settings.language,
        `Đã đổi tên nhóm thành "${normalized}".`,
        `Renamed category to "${normalized}".`
      );
      await persistState();
      emit();
      return {
        ok: true,
        category: { ...updatedCategory },
        categories: settings.categories.map((cat) => ({ ...cat })),
      };
    },

    async setCategoryIcon(
      categoryId: ExpenseCategory,
      iconId: CategoryIconId
    ): Promise<boolean> {
      if (!isValidCategoryIconId(iconId)) {
        return false;
      }
      const target = settings.categories.find((cat) => cat.id === categoryId);
      if (!target) {
        return false;
      }
      settings = {
        ...settings,
        categories: settings.categories.map((cat) =>
          cat.id === categoryId ? { ...cat, iconId } : cat
        ),
      };
      lastToastVi = msg(
        settings.language,
        'Đã đổi biểu tượng nhóm.',
        'Updated category icon.'
      );
      await persistState();
      emit();
      return true;
    },

    async deleteCategory(
      categoryId: ExpenseCategory
    ): Promise<{ ok: boolean; reassignedCount: number }> {
      const target = settings.categories.find((cat) => cat.id === categoryId);
      if (!target || categoryId === 'OTHER' || !target.deletable) {
        lastToastVi = msg(
          settings.language,
          'Không thể xóa nhóm mặc định Khác.',
          'Cannot delete default Other category.'
        );
        emit();
        return { ok: false, reassignedCount: 0 };
      }

      let reassignedCount = 0;
      expenses = expenses.map((item) => {
        if (item.category === categoryId) {
          reassignedCount += 1;
          return { ...item, category: 'OTHER', updatedAt: simTime };
        }
        return item;
      });
      settings = {
        ...settings,
        categories: settings.categories.filter((cat) => cat.id !== categoryId),
      };
      if (filterCategory === categoryId) {
        filterCategory = 'ALL';
      }
      lastToastVi = msg(
        settings.language,
        `Đã xóa nhóm và chuyển ${reassignedCount} khoản về Khác.`,
        `Deleted category and moved ${reassignedCount} expenses to Other.`
      );
      await persistState();
      emit();
      return { ok: true, reassignedCount };
    },

    async resetCategoriesToDefault(): Promise<CategoryDefinition[]> {
      const defaults = createDefaultCategories(settings.language);
      const defaultIds = new Set(defaults.map((cat) => cat.id));
      expenses = expenses.map((item) =>
        defaultIds.has(item.category)
          ? item
          : { ...item, category: 'OTHER', updatedAt: simTime }
      );
      if (filterCategory !== 'ALL' && !defaultIds.has(filterCategory)) {
        filterCategory = 'ALL';
      }
      settings = {
        ...settings,
        categories: defaults,
      };
      lastToastVi = msg(
        settings.language,
        'Đã khôi phục 5 nhóm chi tiêu mặc định.',
        'Restored 5 default categories.'
      );
      await persistState();
      emit();
      return settings.categories.map((cat) => ({ ...cat }));
    },

    getCategoryIconSymbol(categoryId: ExpenseCategory): string {
      const found = settings.categories.find((cat) => cat.id === categoryId);
      return found
        ? (CATEGORY_ICON_SYMBOLS[found.iconId] ?? '★')
        : CATEGORY_ICON_SYMBOLS.STAR;
    },

    getSpendingMarkerSymbol(marker?: SpendingMarkerId): string {
      const target = marker ?? settings.spendingMarker;
      return SPENDING_MARKER_SYMBOLS[target] ?? SPENDING_MARKER_SYMBOLS.DOT;
    },

    getAmountPlaceholder(language?: AppLanguage): string {
      return getAmountPlaceholder(language ?? settings.language);
    },

    setHistoryFilterDate(dateKey: string | null): void {
      historyFilterDate = dateKey;
      emit();
    },

    getExpensesForDate(dateKey: string): ExpenseRecord[] {
      return filterExpensesForDate(expenses, dateKey);
    },

    async setTheme(theme: ThemeId): Promise<void> {
      settings = { ...settings, theme };
      lastToastVi = msg(settings.language, 'Đã đổi bảng màu.', 'Theme updated.');
      await persistState();
      emit();
    },

    async cycleTheme(): Promise<ThemeId> {
      const currentIdx = THEME_ORDER.indexOf(settings.theme);
      const nextTheme = THEME_ORDER[(currentIdx + 1) % THEME_ORDER.length];
      settings = { ...settings, theme: nextTheme };
      lastToastVi = msg(
        settings.language,
        'Đã chuyển bảng màu.',
        'Theme cycled.'
      );
      await persistState();
      emit();
      return nextTheme;
    },

    async setCustomBackground(dataUrl: string | null): Promise<void> {
      settings = { ...settings, customBgDataUrl: dataUrl };
      lastToastVi = dataUrl
        ? msg(
            settings.language,
            'Đã cập nhật hình nền riêng.',
            'Updated custom wallpaper.'
          )
        : msg(
            settings.language,
            'Đã về nền mặc định.',
            'Reset to default wallpaper.'
          );
      await persistState();
      emit();
    },

    async setMonthlyBudget(budget: number): Promise<void> {
      const safeBudget =
        Number.isFinite(budget) && budget > 0
          ? Math.min(Math.round(budget), MAX_EXPENSE_AMOUNT)
          : 0;
      settings = { ...settings, monthlyBudget: safeBudget };
      lastToastVi =
        safeBudget > 0
          ? msg(
              settings.language,
              `Đã đặt hạn mức ${formatCompactVnd(safeBudget)}.`,
              `Budget set to ${formatCompactVnd(safeBudget)}.`
            )
          : msg(
              settings.language,
              'Đã tắt hạn mức kỳ.',
              'Cycle budget disabled.'
            );
      await persistState();
      emit(true);
    },

    acknowledgeBudgetAlarm(): void {
      budgetAlarmAcknowledged = true;
      lastToastVi = msg(
        settings.language,
        'Đã xác nhận cảnh báo hạn mức.',
        'Budget alert acknowledged.'
      );
      emit();
    },

    async setGeminiApiKey(apiKey: string): Promise<void> {
      const merged = mergeApiKeys(settings.geminiApiKey, apiKey);
      settings = { ...settings, geminiApiKey: merged };
      const { groqKey, geminiKey } = parseDualApiKeys(merged);
      if (groqKey && geminiKey) {
        lastToastVi = msg(
          settings.language,
          'Đã lưu song song cả mã Groq và Google!',
          'Saved both Groq and Google API keys!'
        );
      } else if (groqKey) {
        lastToastVi = msg(
          settings.language,
          'Đã lưu mã Groq miễn phí (~1.000 lượt/ngày).',
          'Saved free Groq API key (~1,000 req/day).'
        );
      } else if (geminiKey) {
        lastToastVi = msg(
          settings.language,
          'Đã lưu mã Google (có thể dán thêm mã Groq để chạy song song).',
          'Saved Google API key (can also add Groq key for fallback).'
        );
      } else {
        lastToastVi = msg(
          settings.language,
          'Đã xóa mã AI đọc hóa đơn.',
          'Cleared receipt OCR API key.'
        );
      }
      await persistState();
      emit();
    },

    async setPreferBackupMode(mode: BackupImportMode): Promise<void> {
      settings = { ...settings, preferBackupMode: mode };
      await persistState();
      emit();
    },

    exportBackupJson(): string {
      const { geminiApiKey: _omitted, ...safeSettings } = settings;
      void _omitted;
      const payload: BackupPayloadV1 = {
        schemaVersion: 1,
        exportedAt: new Date(simTime).toISOString(),
        app: 'mailocket',
        settings: {
          ...safeSettings,
          mottoVi: normalizeMottoVi(settings.mottoVi),
          categories: settings.categories.map((cat) => ({ ...cat })),
        },
        expenses: [...expenses],
        smallWins: [...smallWins],
        redDays: [...redDays],
      };
      return JSON.stringify(payload);
    },

    async importBackupJson(
      rawJson: string,
      mode: BackupImportMode
    ): Promise<{ importedCount: number; totalCount: number }> {
      if (typeof rawJson !== 'string' || !rawJson.trim()) {
        lastToastVi = msg(
          settings.language,
          'Tệp sao lưu rỗng hoặc không hợp lệ.',
          'Backup file is empty or invalid.'
        );
        emit();
        return { importedCount: 0, totalCount: expenses.length };
      }

      let rawObj: unknown;
      try {
        rawObj = JSON.parse(rawJson);
      } catch {
        lastToastVi = msg(
          settings.language,
          'Tệp sao lưu không đúng định dạng JSON.',
          'Backup file is not valid JSON.'
        );
        emit();
        return { importedCount: 0, totalCount: expenses.length };
      }

      const validated = sanitizeBackupPayload(rawObj);
      if (!validated.ok) {
        lastToastVi = msg(
          settings.language,
          'Tệp sao lưu không hợp lệ, đã giữ nguyên dữ liệu cũ.',
          'Invalid backup schema, kept existing data.'
        );
        emit();
        return { importedCount: 0, totalCount: expenses.length };
      }

      const payload = validated.data;
      const incomingExpenses = dedupeById(payload.expenses);
      const incomingWins = dedupeById(payload.smallWins ?? []);
      const incomingRedDays = normalizeRedDays(payload.redDays ?? []);
      let importedCount = 0;

      if (mode === 'REPLACE') {
        settings = {
          ...settings,
          ...payload.settings,
          mottoVi: normalizeMottoVi(payload.settings.mottoVi),
          categories: payload.settings.categories.map((cat) => ({ ...cat })),
          geminiApiKey: settings.geminiApiKey,
        };
        const validIds = new Set(settings.categories.map((c) => c.id));
        expenses = incomingExpenses.map((item) =>
          validIds.has(item.category) ? item : { ...item, category: 'OTHER' }
        );
        smallWins = incomingWins;
        redDays = incomingRedDays;
        viewedMonthKey = resolveActiveCycleKey(simTime, settings.cycleStartDay);
        historyFilterDate = null;
        filterCategory = 'ALL';
        importedCount = expenses.length;
      } else {
        const mergedCategories = settings.categories.map((cat) => ({ ...cat }));
        const existingCatIds = new Set(mergedCategories.map((cat) => cat.id));
        for (const incomingCat of payload.settings.categories) {
          if (mergedCategories.length >= MAX_CATEGORIES) {
            break;
          }
          if (existingCatIds.has(incomingCat.id)) {
            continue;
          }
          const incomingNameKey = normalizeCategoryKey(incomingCat.name);
          const nameExists = mergedCategories.some((existing) => {
            const loc = resolveCategoryLabel(existing, settings.language);
            return (
              normalizeCategoryKey(loc) === incomingNameKey ||
              normalizeCategoryKey(existing.name) === incomingNameKey
            );
          });
          if (nameExists) {
            continue;
          }
          mergedCategories.push({ ...incomingCat });
          existingCatIds.add(incomingCat.id);
        }
        settings = {
          ...settings,
          categories: mergedCategories,
        };

        const existingExpIds = new Set(expenses.map((item) => item.id));
        const newExpenses = incomingExpenses
          .filter((item) => !existingExpIds.has(item.id))
          .map((item) =>
            existingCatIds.has(item.category)
              ? item
              : { ...item, category: 'OTHER' }
          );
        expenses = [...newExpenses, ...expenses];
        importedCount = newExpenses.length;

        const existingWinIds = new Set(smallWins.map((item) => item.id));
        const newWins = incomingWins.filter(
          (item) => !existingWinIds.has(item.id)
        );
        smallWins = [...newWins, ...smallWins];

        redDays = normalizeRedDays([...redDays, ...incomingRedDays]);
      }

      lastToastVi = msg(
        settings.language,
        `Đã khôi phục ${importedCount} khoản chi.`,
        `Restored ${importedCount} expenses.`
      );
      await persistState();
      emit();
      return { importedCount, totalCount: expenses.length };
    },

    async scanReceipt(
      imageDataUrl: string,
      scanOptions?: { ocrEndpoint?: string | null; timeoutMs?: number }
    ): Promise<OcrScanOutcome> {
      ocrRequestSeq += 1;
      const currentReqId = ocrRequestSeq;
      ocrStatus = 'SCANNING';
      emit();

      const outcome = await runReceiptOcr(
        imageDataUrl,
        settings.geminiApiKey,
        {
          ...scanOptions,
          categories: settings.categories,
          language: settings.language,
        }
      );

      if (currentReqId === ocrRequestSeq) {
        ocrStatus = outcome.ok ? 'SUCCESS' : 'FALLBACK_MANUAL';
        lastToastVi = outcome.ok
          ? msg(
              settings.language,
              'Đã đọc xong hóa đơn!',
              'Receipt scanned successfully!'
            )
          : outcome.messageVi;
        emit();
      }

      return outcome;
    },

    setQueryFilters(category: ExpenseCategory | 'ALL', todayOnly: boolean): void {
      if (
        category !== 'ALL' &&
        !settings.categories.some((c) => c.id === category)
      ) {
        filterCategory = 'ALL';
      } else {
        filterCategory = category;
      }
      filterTodayOnly = todayOnly;
      emit();
    },

    stepSimulation(deltaSeconds: number): StoreSnapshot {
      const safeDelta = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
      const prevCycleKey = resolveActiveCycleKey(simTime, settings.cycleStartDay);
      const prevWeekStart = getMondayDateKey(simTime);
      simTime += safeDelta * 1000;
      const nextCycleKey = resolveActiveCycleKey(simTime, settings.cycleStartDay);
      const nextWeekStart = getMondayDateKey(simTime);

      if (viewedMonthKey === prevCycleKey && nextCycleKey !== prevCycleKey) {
        viewedMonthKey = nextCycleKey;
        historyFilterDate = null;
        budgetAlarmAcknowledged = false;
      }
      if (
        viewedWeekStartDateKey === prevWeekStart &&
        nextWeekStart !== prevWeekStart
      ) {
        viewedWeekStartDateKey = nextWeekStart;
      }

      emit();
      return getSnapshot();
    },

    getPaletteMode(theme: ThemeId): PaletteMode {
      return THEME_PALETTE_MAP[theme];
    },
  };
}
