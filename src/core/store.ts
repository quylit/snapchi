import type {
  AppSettings,
  BackupImportMode,
  BackupPayloadV1,
  BudgetStatus,
  ExpenseCategory,
  ExpenseDraftInput,
  ExpenseRecord,
  ExpenseUpdatePatch,
  MailocketCoreApi,
  MonthWeekIndex,
  OcrScanOutcome,
  OcrStatus,
  PaletteMode,
  SmallWinItem,
  StoreSnapshot,
  SummaryReport,
  ThemeId,
} from '../types.ts';
import { formatCompactVnd, formatFullVnd, parseAmountInput } from './amountParser.ts';
import {
  type OcrWsBridge,
  createOptionalOcrWsBridge,
  runReceiptOcr,
} from './ocrClient.ts';
import {
  MAX_EXPENSE_AMOUNT,
  createDefaultAppSettings,
  normalizeMottoVi,
  normalizeSmallWinText,
  sanitizeBackupPayload,
} from './schemas.ts';
import { type PersistedState, createStorageAdapter } from './storage.ts';
import {
  buildSummaryReport,
  filterExpensesForDate,
  getWeekIndexFromDay,
  parseMonthKey,
  shiftMonthKey,
  toLocalDateKey,
  toLocalMonthKey,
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

export function createMailocketCore(options?: {
  initialSimTime?: number;
  forceMemoryStorage?: boolean;
}): MailocketCoreApi {
  const storage = createStorageAdapter(options?.forceMemoryStorage ?? false);

  let simTime = options?.initialSimTime ?? Date.now();
  let expenses: ExpenseRecord[] = [];
  let smallWins: SmallWinItem[] = [];
  let settings: AppSettings = createDefaultAppSettings();
  let viewedMonthKey = toLocalMonthKey(simTime);
  let selectedWeek: MonthWeekIndex = getWeekIndexFromDay(new Date(simTime).getDate());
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

  const computeSummary = (): SummaryReport =>
    buildSummaryReport({
      expenses,
      smallWins,
      monthlyBudget: settings.monthlyBudget,
      simTime,
      viewedMonthKey,
      selectedWeek,
      filterCategory,
      filterTodayOnly,
    });

  let cachedSummary: SummaryReport = computeSummary();

  const syncBudgetAlarmState = (summary: SummaryReport, forceResetOnOver = false): void => {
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
    settings: { ...settings },
    summary: cachedSummary,
    viewedMonthKey,
    selectedWeek,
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
      settings: { ...settings },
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
    wsBridge = createOptionalOcrWsBridge((outcome) => {
      if (outcome.ok) {
        ocrStatus = 'SUCCESS';
        lastToastVi = 'Đã nhận dữ liệu hóa đơn.';
        emit();
      }
    });
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('beforeunload', () => {
        wsBridge?.destroy();
        wsBridge = null;
      });
    }
  };

  return {
    async init(): Promise<StoreSnapshot> {
      const loaded = await storage.load();
      expenses = loaded.expenses;
      smallWins = loaded.smallWins;
      settings = {
        ...loaded.settings,
        mottoVi: normalizeMottoVi(loaded.settings.mottoVi),
      };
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

    parseAmountInput,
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
        category: draft.category,
        captionPosition: draft.captionPosition,
        imageDataUrl: draft.imageDataUrl,
        bakedImageDataUrl: draft.bakedImageDataUrl,
        createdAt,
        updatedAt: createdAt,
      };
      expenses = [record, ...expenses];
      lastToastVi = 'Đã lưu chi tiêu mới.';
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
      const rawAmount = Number.isFinite(patch.amount) ? Math.round(patch.amount) : existing.amount;
      const safeAmount = Math.min(Math.max(rawAmount, 1), MAX_EXPENSE_AMOUNT);
      const updated: ExpenseRecord = {
        ...existing,
        amount: safeAmount,
        compactAmountLabel:
          patch.compactAmountLabel.trim() || formatCompactVnd(safeAmount),
        note: patch.note.trim().slice(0, 300),
        category: patch.category,
        captionPosition: patch.captionPosition,
        bakedImageDataUrl: patch.bakedImageDataUrl,
        updatedAt: simTime,
      };
      expenses = expenses.map((item, i) => (i === idx ? updated : item));
      lastToastVi = 'Đã cập nhật chi tiêu.';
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
      lastToastVi = 'Đã xóa khoản chi.';
      await persistState();
      emit();
      return true;
    },

    async setMotto(mottoVi: string): Promise<string> {
      const normalized = normalizeMottoVi(mottoVi);
      settings = { ...settings, mottoVi: normalized };
      lastToastVi = 'Đã cập nhật câu nhắn động lực.';
      await persistState();
      emit();
      return normalized;
    },

    async addSmallWin(text: string): Promise<SmallWinItem> {
      const normalized = normalizeSmallWinText(text);
      const dateKey = toLocalDateKey(simTime);
      if (!normalized) {
        lastToastVi = 'Vui lòng nhập điều tích cực nhỏ.';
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
      lastToastVi = 'Đã thêm chiến thắng nhỏ!';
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
      lastToastVi = 'Đã xóa chiến thắng nhỏ.';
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

    setSelectedWeek(week: MonthWeekIndex): void {
      selectedWeek = week;
      emit();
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
      lastToastVi = 'Đã đổi bảng màu.';
      await persistState();
      emit();
    },

    async cycleTheme(): Promise<ThemeId> {
      const currentIdx = THEME_ORDER.indexOf(settings.theme);
      const nextTheme = THEME_ORDER[(currentIdx + 1) % THEME_ORDER.length];
      settings = { ...settings, theme: nextTheme };
      lastToastVi = 'Đã chuyển bảng màu.';
      await persistState();
      emit();
      return nextTheme;
    },

    async setCustomBackground(dataUrl: string | null): Promise<void> {
      settings = { ...settings, customBgDataUrl: dataUrl };
      lastToastVi = dataUrl ? 'Đã cập nhật hình nền riêng.' : 'Đã về nền mặc định.';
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
          ? `Đã đặt hạn mức ${formatCompactVnd(safeBudget)}.`
          : 'Đã tắt hạn mức tháng.';
      await persistState();
      emit(true);
    },

    acknowledgeBudgetAlarm(): void {
      budgetAlarmAcknowledged = true;
      lastToastVi = 'Đã xác nhận cảnh báo hạn mức.';
      emit();
    },

    async setGeminiApiKey(apiKey: string): Promise<void> {
      settings = { ...settings, geminiApiKey: apiKey.trim() };
      lastToastVi = settings.geminiApiKey
        ? 'Đã lưu khóa Gemini.'
        : 'Đã xóa khóa Gemini.';
      await persistState();
      emit();
    },

    async setPreferBackupMode(mode: BackupImportMode): Promise<void> {
      settings = { ...settings, preferBackupMode: mode };
      await persistState();
      emit();
    },

    exportBackupJson(): string {
      const payload: BackupPayloadV1 = {
        schemaVersion: 1,
        exportedAt: new Date(simTime).toISOString(),
        app: 'mailocket',
        settings: {
          theme: settings.theme,
          customBgDataUrl: settings.customBgDataUrl,
          monthlyBudget: settings.monthlyBudget,
          mottoVi: normalizeMottoVi(settings.mottoVi),
          soundEnabled: settings.soundEnabled,
          preferBackupMode: settings.preferBackupMode,
        },
        expenses: [...expenses],
        smallWins: [...smallWins],
      };
      return JSON.stringify(payload);
    },

    async importBackupJson(
      rawJson: string,
      mode: BackupImportMode
    ): Promise<{ importedCount: number; totalCount: number }> {
      if (typeof rawJson !== 'string' || !rawJson.trim()) {
        lastToastVi = 'Tệp sao lưu rỗng hoặc không hợp lệ.';
        emit();
        return { importedCount: 0, totalCount: expenses.length };
      }

      let rawObj: unknown;
      try {
        rawObj = JSON.parse(rawJson);
      } catch {
        lastToastVi = 'Tệp sao lưu không đúng định dạng JSON.';
        emit();
        return { importedCount: 0, totalCount: expenses.length };
      }

      const validated = sanitizeBackupPayload(rawObj);
      if (!validated.ok) {
        lastToastVi = 'Tệp sao lưu không hợp lệ, đã giữ nguyên dữ liệu cũ.';
        emit();
        return { importedCount: 0, totalCount: expenses.length };
      }

      const payload = validated.data;
      const incomingExpenses = dedupeById(payload.expenses);
      const incomingWins = dedupeById(payload.smallWins ?? []);
      let importedCount = 0;

      if (mode === 'REPLACE') {
        expenses = incomingExpenses;
        smallWins = incomingWins;
        settings = {
          ...settings,
          ...payload.settings,
          mottoVi: normalizeMottoVi(payload.settings.mottoVi),
          geminiApiKey: settings.geminiApiKey,
        };
        importedCount = expenses.length;
      } else {
        const existingExpIds = new Set(expenses.map((item) => item.id));
        const newExpenses = incomingExpenses.filter(
          (item) => !existingExpIds.has(item.id)
        );
        expenses = [...newExpenses, ...expenses];
        importedCount = newExpenses.length;

        const existingWinIds = new Set(smallWins.map((item) => item.id));
        const newWins = incomingWins.filter(
          (item) => !existingWinIds.has(item.id)
        );
        smallWins = [...newWins, ...smallWins];
      }

      lastToastVi = `Đã khôi phục ${importedCount} khoản chi.`;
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
        scanOptions
      );

      if (currentReqId === ocrRequestSeq) {
        ocrStatus = outcome.ok ? 'SUCCESS' : 'FALLBACK_MANUAL';
        lastToastVi = outcome.ok
          ? 'Đã đọc xong hóa đơn!'
          : outcome.messageVi;
        emit();
      }

      return outcome;
    },

    setQueryFilters(category: ExpenseCategory | 'ALL', todayOnly: boolean): void {
      filterCategory = category;
      filterTodayOnly = todayOnly;
      emit();
    },

    stepSimulation(deltaSeconds: number): StoreSnapshot {
      const safeDelta = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
      const prevMonthKey = toLocalMonthKey(simTime);
      simTime += safeDelta * 1000;
      const nextMonthKey = toLocalMonthKey(simTime);

      if (viewedMonthKey === prevMonthKey && nextMonthKey !== prevMonthKey) {
        viewedMonthKey = nextMonthKey;
        selectedWeek = getWeekIndexFromDay(new Date(simTime).getDate());
        historyFilterDate = null;
        budgetAlarmAcknowledged = false;
      }

      emit();
      return getSnapshot();
    },

    getPaletteMode(theme: ThemeId): PaletteMode {
      return THEME_PALETTE_MAP[theme];
    },
  };
}
