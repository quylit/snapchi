import type {
  AppLanguage,
  BudgetStatus,
  CategoryBreakdownItem,
  CategoryDefinition,
  ExpenseCategory,
  ExpenseRecord,
  HeartCellStatus,
  HeartDayCell,
  MonthlyHabitStats,
  RealWeekSummary,
  SmallWinItem,
  SpendingMarkerId,
  SummaryReport,
  ThemeId,
} from '../types.ts';
import { formatCompactVnd } from './amountParser.ts';
import {
  CATEGORY_ICON_SYMBOLS,
  SPENDING_MARKER_SYMBOLS,
  getUiText,
  getWeekdayHeaders,
  resolveCategoryLabel,
} from './i18n.ts';
import { clampCycleStartDay, createDefaultCategories } from './schemas.ts';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}


export function parseMonthKey(
  monthKey: string
): { year: number; month: number } | null {
  const match = monthKey.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) {
    return null;
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
  };
}

function parseDateKey(
  dateKey: string
): { year: number; month: number; day: number } | null {
  const match = dateKey.match(/^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function shiftMonthKey(monthKey: string, deltaMonths: -1 | 1): string {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) {
    return monthKey;
  }
  const d = new Date(parsed.year, parsed.month - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return dateKey;
  }
  const d = new Date(parsed.year, parsed.month - 1, parsed.day + deltaDays, 12, 0, 0, 0);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function getMondayDateKey(ms: number): string {
  const d = new Date(ms);
  const weekdayIdx = (d.getDay() + 6) % 7;
  const monday = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() - weekdayIdx,
    12,
    0,
    0,
    0
  );
  return `${monday.getFullYear()}-${pad2(monday.getMonth() + 1)}-${pad2(
    monday.getDate()
  )}`;
}

function normalizeWeekStartDateKey(
  dateKey: string,
  fallbackMs: number
): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return getMondayDateKey(fallbackMs);
  }
  const d = new Date(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0, 0);
  return getMondayDateKey(d.getTime());
}

function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function resolveActiveCycleKey(
  simTime: number,
  cycleStartDay: number
): string {
  const d = new Date(simTime);
  const safeDay = clampCycleStartDay(cycleStartDay);
  const currentMonthKey = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  if (d.getDate() >= safeDay) {
    return currentMonthKey;
  }
  return shiftMonthKey(currentMonthKey, -1);
}

interface CycleBounds {
  cycleKey: string;
  startMs: number;
  endMs: number;
  startDateKey: string;
  endDateKey: string;
  daysInCycle: number;
  dayDates: Date[];
}

function getCycleBounds(cycleKey: string, cycleStartDay: number): CycleBounds {
  const parsed = parseMonthKey(cycleKey) ?? {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
  };
  const safeDay = clampCycleStartDay(cycleStartDay);
  const daysInCycle = getDaysInMonth(parsed.year, parsed.month);
  const startDate = new Date(parsed.year, parsed.month - 1, safeDay, 0, 0, 0, 0);
  const endDate =
    safeDay === 1
      ? new Date(parsed.year, parsed.month - 1, daysInCycle, 23, 59, 59, 999)
      : new Date(parsed.year, parsed.month, safeDay - 1, 23, 59, 59, 999);

  const dayDates: Date[] = [];
  for (let i = 0; i < daysInCycle; i += 1) {
    dayDates.push(
      new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate() + i,
        12,
        0,
        0,
        0
      )
    );
  }

  return {
    cycleKey: `${parsed.year}-${pad2(parsed.month)}`,
    startMs: startDate.getTime(),
    endMs: endDate.getTime(),
    startDateKey: toLocalDateKey(startDate.getTime()),
    endDateKey: toLocalDateKey(endDate.getTime()),
    daysInCycle,
    dayDates,
  };
}

function formatCycleHeadingLabel(
  bounds: CycleBounds,
  cycleStartDay: number,
  language: AppLanguage,
  isPastelPink: boolean
): string {
  const ui = getUiText(language);
  const suffix = isPastelPink ? ' 🎀' : '';
  const parsed = parseMonthKey(bounds.cycleKey);
  if (cycleStartDay === 1 && parsed) {
    return `${ui.monthHeadingPrefix} ${parsed.month}/${parsed.year}${suffix}`;
  }
  const s = parseDateKey(bounds.startDateKey);
  const e = parseDateKey(bounds.endDateKey);
  if (s && e) {
    return `${ui.cycleHeadingPrefix} ${pad2(s.day)}/${pad2(s.month)} – ${pad2(
      e.day
    )}/${pad2(e.month)}${suffix}`;
  }
  return `${ui.cycleHeadingPrefix} ${bounds.cycleKey}${suffix}`;
}

function getMondayStartMs(ms: number): number {
  const d = new Date(ms);
  const weekdayIdx = (d.getDay() + 6) % 7;
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() - weekdayIdx,
    0,
    0,
    0,
    0
  ).getTime();
}

function getSundayEndMs(mondayStartMs: number): number {
  const d = new Date(mondayStartMs);
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() + 6,
    23,
    59,
    59,
    999
  ).getTime();
}

export function filterExpensesForDate(
  expenses: readonly ExpenseRecord[],
  dateKey: string
): ExpenseRecord[] {
  return expenses
    .filter((item) => toLocalDateKey(item.createdAt) === dateKey)
    .sort((a, b) => b.createdAt - a.createdAt);
}

function evaluateBudgetStatus(
  monthTotal: number,
  monthlyBudget: number,
  language: AppLanguage
): {
  budgetUsedRatio: number;
  budgetStatus: BudgetStatus;
  budgetMessageVi: string;
} {
  const isEn = language === 'EN';
  if (monthlyBudget <= 0) {
    return {
      budgetUsedRatio: 0,
      budgetStatus: 'UNSET',
      budgetMessageVi: isEn ? 'Cycle budget not set' : 'Chưa đặt hạn mức kỳ',
    };
  }
  const ratio = monthTotal / monthlyBudget;
  if (ratio >= 1) {
    return {
      budgetUsedRatio: ratio,
      budgetStatus: 'OVER_100',
      budgetMessageVi: isEn ? 'Exceeded cycle budget' : 'Đã vượt hạn mức kỳ',
    };
  }
  if (ratio >= 0.8) {
    return {
      budgetUsedRatio: ratio,
      budgetStatus: 'WARN_80',
      budgetMessageVi: isEn ? 'Approaching cycle budget' : 'Sắp chạm hạn mức kỳ',
    };
  }
  return {
    budgetUsedRatio: ratio,
    budgetStatus: 'OK',
    budgetMessageVi: isEn ? 'Spending within budget' : 'Chi tiêu đang trong hạn mức',
  };
}

function computeKeepWalletStreaks(
  days: readonly HeartDayCell[],
  viewedCycleKey: string,
  activeCycleKey: string,
  todayDateKey: string
): { longest: number; current: number } {
  let longest = 0;
  let running = 0;
  for (const cell of days) {
    if (cell.heartLit) {
      running += 1;
      if (running > longest) {
        longest = running;
      }
    } else {
      running = 0;
    }
  }

  let current = 0;
  if (viewedCycleKey === activeCycleKey) {
    const todayIdx = days.findIndex((cell) => cell.dateKey === todayDateKey);
    if (todayIdx >= 0) {
      const todayCell = days[todayIdx];
      if (todayCell.status === 'OVER_DAILY') {
        current = 0;
      } else {
        let idx = todayCell.heartLit ? todayIdx : todayIdx - 1;
        while (idx >= 0 && days[idx]?.heartLit) {
          current += 1;
          idx -= 1;
        }
      }
    }
  } else if (viewedCycleKey < activeCycleKey) {
    let idx = days.length - 1;
    while (idx >= 0 && days[idx]?.heartLit) {
      current += 1;
      idx -= 1;
    }
  }

  return { longest, current };
}

interface SummaryEngineInput {
  expenses: readonly ExpenseRecord[];
  smallWins: readonly SmallWinItem[];
  redDays: readonly string[];
  categories: readonly CategoryDefinition[];
  language: AppLanguage;
  theme?: ThemeId;
  spendingMarker: SpendingMarkerId;
  cycleStartDay: number;
  monthlyBudget: number;
  simTime: number;
  viewedMonthKey: string;
  viewedWeekStartDateKey: string;
  filterCategory: ExpenseCategory | 'ALL';
  filterTodayOnly: boolean;
}

export function buildSummaryReport(input: SummaryEngineInput): SummaryReport {
  const {
    expenses,
    smallWins,
    redDays,
    monthlyBudget,
    simTime,
    viewedMonthKey,
    viewedWeekStartDateKey,
    filterCategory,
    filterTodayOnly,
  } = input;

  const language: AppLanguage = input.language ?? 'VI';
  const categories =
    input.categories.length > 0
      ? input.categories
      : createDefaultCategories(language);
  const safeCycleStartDay = clampCycleStartDay(input.cycleStartDay);
  const isPastelPink = input.theme === 'PASTEL_PINK';
  const activeMarkerSymbol =
    SPENDING_MARKER_SYMBOLS[input.spendingMarker] ?? SPENDING_MARKER_SYMBOLS.DOT;
  const weekdayHeaders = getWeekdayHeaders(language);
  const ui = getUiText(language);

  const todayDateKey = toLocalDateKey(simTime);
  const activeCycleKey = resolveActiveCycleKey(simTime, safeCycleStartDay);
  const activeCycleBounds = getCycleBounds(activeCycleKey, safeCycleStartDay);
  const weekStartMs = getMondayStartMs(simTime);
  const weekEndMs = getSundayEndMs(weekStartMs);

  const validCategoryIds = new Set(categories.map((cat) => cat.id));
  const fallbackCategoryId = validCategoryIds.has('OTHER')
    ? 'OTHER'
    : (categories[0]?.id ?? 'OTHER');

  let dayTotal = 0;
  let weekTotal = 0;
  let monthTotal = 0;

  const byCategory: Record<string, number> = {};
  const countByCategory: Record<string, number> = {};
  for (const cat of categories) {
    byCategory[cat.id] = 0;
    countByCategory[cat.id] = 0;
  }

  const dayExpenseTotals = new Map<string, number>();
  const dayExpenseCounts = new Map<string, number>();

  for (const item of expenses) {
    const itemDateKey = toLocalDateKey(item.createdAt);
    dayExpenseTotals.set(
      itemDateKey,
      (dayExpenseTotals.get(itemDateKey) ?? 0) + item.amount
    );
    dayExpenseCounts.set(itemDateKey, (dayExpenseCounts.get(itemDateKey) ?? 0) + 1);

    if (itemDateKey === todayDateKey) {
      dayTotal += item.amount;
    }
    if (item.createdAt >= weekStartMs && item.createdAt <= weekEndMs) {
      weekTotal += item.amount;
    }
    if (
      item.createdAt >= activeCycleBounds.startMs &&
      item.createdAt <= activeCycleBounds.endMs
    ) {
      monthTotal += item.amount;
      const targetCat = validCategoryIds.has(item.category)
        ? item.category
        : fallbackCategoryId;
      byCategory[targetCat] = (byCategory[targetCat] ?? 0) + item.amount;
      countByCategory[targetCat] = (countByCategory[targetCat] ?? 0) + 1;
    }
  }

  const breakdown: CategoryBreakdownItem[] = categories.map((cat) => {
    const amount = byCategory[cat.id] ?? 0;
    const percentage =
      monthTotal > 0 ? Math.round((amount / monthTotal) * 1000) / 10 : 0;
    return {
      category: cat.id,
      labelVi: resolveCategoryLabel(cat, language),
      iconId: cat.iconId,
      icon: CATEGORY_ICON_SYMBOLS[cat.iconId] ?? '★',
      amount,
      percentage,
      count: countByCategory[cat.id] ?? 0,
    };
  });

  const budgetEval = evaluateBudgetStatus(monthTotal, monthlyBudget, language);
  const activeCycleLabelVi = formatCycleHeadingLabel(
    activeCycleBounds,
    safeCycleStartDay,
    language,
    isPastelPink
  );

  const resolvedViewedCycleKey = parseMonthKey(viewedMonthKey)
    ? viewedMonthKey
    : activeCycleKey;
  const viewedCycleBounds = getCycleBounds(
    resolvedViewedCycleKey,
    safeCycleStartDay
  );
  const daysInCycle = viewedCycleBounds.daysInCycle;
  const dailyBudgetLimit = monthlyBudget > 0 ? monthlyBudget / daysInCycle : 0;

  const daySmallWinCounts = new Map<string, number>();
  for (const win of smallWins) {
    daySmallWinCounts.set(
      win.dateKey,
      (daySmallWinCounts.get(win.dateKey) ?? 0) + 1
    );
  }

  const redDaySet = new Set(redDays);

  const buildDayCell = (
    dateObj: Date,
    cycleDailyLimit: number
  ): HeartDayCell => {
    const dateKey = `${dateObj.getFullYear()}-${pad2(
      dateObj.getMonth() + 1
    )}-${pad2(dateObj.getDate())}`;
    const totalAmount = dayExpenseTotals.get(dateKey) ?? 0;
    const expenseCount = dayExpenseCounts.get(dateKey) ?? 0;
    const smallWinCount = daySmallWinCounts.get(dateKey) ?? 0;
    const hasActivity = expenseCount > 0 || smallWinCount > 0;

    let status: HeartCellStatus;
    let heartLit: boolean;
    if (!hasActivity) {
      status = 'EMPTY';
      heartLit = false;
    } else if (monthlyBudget <= 0) {
      status = 'RECORDED';
      heartLit = true;
    } else if (totalAmount <= cycleDailyLimit) {
      status = 'WITHIN_BUDGET';
      heartLit = true;
    } else {
      status = 'OVER_DAILY';
      heartLit = false;
    }

    const weekdayIndex = (dateObj.getDay() + 6) % 7;

    return {
      dateKey,
      dayOfMonth: dateObj.getDate(),
      monthOfYear: dateObj.getMonth() + 1,
      weekdayIndex,
      weekdayShortVi: weekdayHeaders[weekdayIndex] ?? weekdayHeaders[0],
      totalAmount,
      compactAmountLabel: formatCompactVnd(totalAmount),
      expenseCount,
      smallWinCount,
      heartLit,
      isRedDay: redDaySet.has(dateKey),
      markerSymbol: hasActivity ? activeMarkerSymbol : '○',
      status,
      isToday: dateKey === todayDateKey,
    };
  };

  const heartCalendarDays: HeartDayCell[] = [];
  let viewedMonthTotal = 0;
  let recordedDaysCount = 0;
  let withinBudgetDaysCount = 0;
  let cycleRedDaysCount = 0;

  for (const dateObj of viewedCycleBounds.dayDates) {
    const cell = buildDayCell(dateObj, dailyBudgetLimit);
    heartCalendarDays.push(cell);
    viewedMonthTotal += cell.totalAmount;
    if (cell.expenseCount > 0) {
      recordedDaysCount += 1;
    }
    if (cell.heartLit) {
      withinBudgetDaysCount += 1;
    }
    if (cell.isRedDay) {
      cycleRedDaysCount += 1;
    }
  }

  const leadingEmptyCells = heartCalendarDays[0]?.weekdayIndex ?? 0;

  const resolvedWeekStart = normalizeWeekStartDateKey(
    viewedWeekStartDateKey,
    simTime
  );
  const currentWeekStart = getMondayDateKey(simTime);
  const isCurrentWeek = resolvedWeekStart === currentWeekStart;

  const weekDays: HeartDayCell[] = [];
  let viewedWeekTotal = 0;
  let weekRecordedCount = 0;
  let weekKeepWalletCount = 0;
  let weekRedCount = 0;

  for (let offset = 0; offset < 7; offset += 1) {
    const dateKey = shiftDateKey(resolvedWeekStart, offset);
    const parsed = parseDateKey(dateKey)!;
    const dateObj = new Date(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0, 0);
    const cell = buildDayCell(dateObj, dailyBudgetLimit);
    weekDays.push(cell);
    viewedWeekTotal += cell.totalAmount;
    if (cell.expenseCount > 0) {
      weekRecordedCount += 1;
    }
    if (cell.heartLit) {
      weekKeepWalletCount += 1;
    }
    if (cell.isRedDay) {
      weekRedCount += 1;
    }
  }

  const weekStartParts = parseDateKey(weekDays[0].dateKey)!;
  const weekEndParts = parseDateKey(weekDays[6].dateKey)!;
  const weekRangeLabel = `${pad2(weekStartParts.day)}/${pad2(
    weekStartParts.month
  )} – ${pad2(weekEndParts.day)}/${pad2(weekEndParts.month)}`;
  const viewedWeek: RealWeekSummary = {
    weekStartDateKey: weekDays[0].dateKey,
    weekEndDateKey: weekDays[6].dateKey,
    labelVi: isCurrentWeek
      ? `${ui.weekCurrentLabel} (${weekRangeLabel})`
      : `${ui.weekPrefix} (${weekRangeLabel})`,
    rangeLabelVi: weekRangeLabel,
    isCurrentWeek,
    totalAmount: viewedWeekTotal,
    recordedDaysCount: weekRecordedCount,
    keepWalletDaysCount: weekKeepWalletCount,
    redDaysCount: weekRedCount,
    days: weekDays,
  };

  const streaks = computeKeepWalletStreaks(
    heartCalendarDays,
    viewedCycleBounds.cycleKey,
    activeCycleBounds.cycleKey,
    todayDateKey
  );

  const todaySmallWins = smallWins
    .filter((win) => win.dateKey === todayDateKey)
    .sort((a, b) => b.createdAt - a.createdAt);

  const monthSmallWins = smallWins
    .filter(
      (win) =>
        win.dateKey >= viewedCycleBounds.startDateKey &&
        win.dateKey <= viewedCycleBounds.endDateKey
    )
    .sort((a, b) => b.createdAt - a.createdAt);

  const viewedCycleLabelVi = formatCycleHeadingLabel(
    viewedCycleBounds,
    safeCycleStartDay,
    language,
    isPastelPink
  );

  const habitStats: MonthlyHabitStats = {
    monthKey: viewedCycleBounds.cycleKey,
    cycleStartDateKey: viewedCycleBounds.startDateKey,
    cycleEndDateKey: viewedCycleBounds.endDateKey,
    cycleLabelVi: viewedCycleLabelVi,
    daysInMonth: daysInCycle,
    dailyBudgetLimit,
    monthTotal: viewedMonthTotal,
    recordedDaysCount,
    withinBudgetDaysCount,
    redDaysCount: cycleRedDaysCount,
    longestKeepWalletStreak: streaks.longest,
    currentKeepWalletStreak: streaks.current,
    smallWinsCount: monthSmallWins.length,
  };

  const filteredExpenses = expenses
    .filter((item) => {
      const normalizedCat = validCategoryIds.has(item.category)
        ? item.category
        : fallbackCategoryId;
      if (filterCategory !== 'ALL' && normalizedCat !== filterCategory) {
        return false;
      }
      if (filterTodayOnly && toLocalDateKey(item.createdAt) !== todayDateKey) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  return {
    totals: {
      day: dayTotal,
      week: weekTotal,
      month: monthTotal,
    },
    monthlyBudget,
    cycleStartDay: safeCycleStartDay,
    activeCycleKey: activeCycleBounds.cycleKey,
    activeCycleLabelVi,
    budgetUsedRatio: budgetEval.budgetUsedRatio,
    budgetStatus: budgetEval.budgetStatus,
    budgetMessageVi: budgetEval.budgetMessageVi,
    byCategory,
    breakdown,
    filteredExpenses,
    viewedMonthKey: viewedCycleBounds.cycleKey,
    viewedWeekStartDateKey: viewedWeek.weekStartDateKey,
    leadingEmptyCells,
    habitStats,
    heartCalendarDays,
    viewedWeek,
    todaySmallWins,
    monthSmallWins,
  };
}
