import type {
  BudgetStatus,
  CategoryBreakdownItem,
  ExpenseCategory,
  ExpenseRecord,
  HeartCellStatus,
  HeartDayCell,
  MonthWeekIndex,
  MonthlyHabitStats,
  SmallWinItem,
  SummaryReport,
  WeekRhythmSummary,
} from '../types.ts';
import { formatCompactVnd } from './amountParser.ts';

const CATEGORY_META: ReadonlyArray<{ category: ExpenseCategory; labelVi: string }> = [
  { category: 'FOOD', labelVi: 'Ăn uống' },
  { category: 'SHOPPING', labelVi: 'Mua sắm' },
  { category: 'TRANSPORT', labelVi: 'Đi lại' },
  { category: 'BUBBLE_TEA', labelVi: 'Trà sữa' },
  { category: 'OTHER', labelVi: 'Khác' },
];

const WEEKDAY_LABELS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function toLocalMonthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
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

export function shiftMonthKey(monthKey: string, deltaMonths: -1 | 1): string {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) {
    return monthKey;
  }
  const d = new Date(parsed.year, parsed.month - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function getWeekIndexFromDay(dayOfMonth: number): MonthWeekIndex {
  if (dayOfMonth <= 7) {
    return 1;
  }
  if (dayOfMonth <= 14) {
    return 2;
  }
  if (dayOfMonth <= 21) {
    return 3;
  }
  return 4;
}

function getMondayStartMs(ms: number): number {
  const d = new Date(ms);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() + diffToMonday,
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
  monthlyBudget: number
): {
  budgetUsedRatio: number;
  budgetStatus: BudgetStatus;
  budgetMessageVi: string;
} {
  if (monthlyBudget <= 0) {
    return {
      budgetUsedRatio: 0,
      budgetStatus: 'UNSET',
      budgetMessageVi: 'Chưa đặt hạn mức tháng',
    };
  }
  const ratio = monthTotal / monthlyBudget;
  if (ratio >= 1) {
    return {
      budgetUsedRatio: ratio,
      budgetStatus: 'OVER_100',
      budgetMessageVi: 'Đã vượt hạn mức tháng',
    };
  }
  if (ratio >= 0.8) {
    return {
      budgetUsedRatio: ratio,
      budgetStatus: 'WARN_80',
      budgetMessageVi: 'Sắp chạm hạn mức tháng',
    };
  }
  return {
    budgetUsedRatio: ratio,
    budgetStatus: 'OK',
    budgetMessageVi: 'Chi tiêu đang trong hạn mức',
  };
}

function computeKeepWalletStreaks(
  days: readonly HeartDayCell[],
  viewedMonthKey: string,
  currentSimMonthKey: string,
  todayDayOfMonth: number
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
  if (viewedMonthKey === currentSimMonthKey) {
    const todayIdx = Math.min(Math.max(todayDayOfMonth - 1, 0), days.length - 1);
    const todayCell = days[todayIdx];
    if (todayCell) {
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
  } else if (viewedMonthKey < currentSimMonthKey) {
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
  monthlyBudget: number;
  simTime: number;
  viewedMonthKey: string;
  selectedWeek: MonthWeekIndex;
  filterCategory: ExpenseCategory | 'ALL';
  filterTodayOnly: boolean;
}

export function buildSummaryReport(input: SummaryEngineInput): SummaryReport {
  const {
    expenses,
    smallWins,
    monthlyBudget,
    simTime,
    viewedMonthKey,
    selectedWeek,
    filterCategory,
    filterTodayOnly,
  } = input;

  const todayDateKey = toLocalDateKey(simTime);
  const currentSimMonthKey = toLocalMonthKey(simTime);
  const todayDayOfMonth = new Date(simTime).getDate();
  const weekStartMs = getMondayStartMs(simTime);
  const weekEndMs = getSundayEndMs(weekStartMs);

  let dayTotal = 0;
  let weekTotal = 0;
  let monthTotal = 0;

  const byCategory: Record<ExpenseCategory, number> = {
    FOOD: 0,
    SHOPPING: 0,
    TRANSPORT: 0,
    BUBBLE_TEA: 0,
    OTHER: 0,
  };
  const countByCategory: Record<ExpenseCategory, number> = {
    FOOD: 0,
    SHOPPING: 0,
    TRANSPORT: 0,
    BUBBLE_TEA: 0,
    OTHER: 0,
  };

  for (const item of expenses) {
    const itemDateKey = toLocalDateKey(item.createdAt);
    const itemMonthKey = itemDateKey.slice(0, 7);
    if (itemDateKey === todayDateKey) {
      dayTotal += item.amount;
    }
    if (item.createdAt >= weekStartMs && item.createdAt <= weekEndMs) {
      weekTotal += item.amount;
    }
    if (itemMonthKey === currentSimMonthKey) {
      monthTotal += item.amount;
      byCategory[item.category] += item.amount;
      countByCategory[item.category] += 1;
    }
  }

  const breakdown: CategoryBreakdownItem[] = CATEGORY_META.map(
    ({ category, labelVi }) => {
      const amount = byCategory[category];
      const percentage =
        monthTotal > 0 ? Math.round((amount / monthTotal) * 1000) / 10 : 0;
      return {
        category,
        labelVi,
        amount,
        percentage,
        count: countByCategory[category],
      };
    }
  );

  const budgetEval = evaluateBudgetStatus(monthTotal, monthlyBudget);

  const parsedViewed =
    parseMonthKey(viewedMonthKey) ?? parseMonthKey(currentSimMonthKey)!;
  const resolvedMonthKey = `${parsedViewed.year}-${pad2(parsedViewed.month)}`;
  const daysInMonth = getDaysInMonth(parsedViewed.year, parsedViewed.month);
  const dailyBudgetLimit = monthlyBudget > 0 ? monthlyBudget / daysInMonth : 0;

  const dayExpenseTotals = new Map<string, number>();
  const dayExpenseCounts = new Map<string, number>();
  for (const item of expenses) {
    const dateKey = toLocalDateKey(item.createdAt);
    if (dateKey.startsWith(`${resolvedMonthKey}-`)) {
      dayExpenseTotals.set(
        dateKey,
        (dayExpenseTotals.get(dateKey) ?? 0) + item.amount
      );
      dayExpenseCounts.set(dateKey, (dayExpenseCounts.get(dateKey) ?? 0) + 1);
    }
  }

  const daySmallWinCounts = new Map<string, number>();
  for (const win of smallWins) {
    if (win.dateKey.startsWith(`${resolvedMonthKey}-`)) {
      daySmallWinCounts.set(
        win.dateKey,
        (daySmallWinCounts.get(win.dateKey) ?? 0) + 1
      );
    }
  }

  const heartCalendarDays: HeartDayCell[] = [];
  let viewedMonthTotal = 0;
  let recordedDaysCount = 0;
  let withinBudgetDaysCount = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${resolvedMonthKey}-${pad2(day)}`;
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
    } else if (totalAmount <= dailyBudgetLimit) {
      status = 'WITHIN_BUDGET';
      heartLit = true;
    } else {
      status = 'OVER_DAILY';
      heartLit = false;
    }

    viewedMonthTotal += totalAmount;
    if (expenseCount > 0) {
      recordedDaysCount += 1;
    }
    if (heartLit) {
      withinBudgetDaysCount += 1;
    }

    const weekdayIdx = new Date(
      parsedViewed.year,
      parsedViewed.month - 1,
      day
    ).getDay();

    heartCalendarDays.push({
      dateKey,
      dayOfMonth: day,
      weekdayShortVi: WEEKDAY_LABELS_VI[weekdayIdx] ?? 'T2',
      weekIndex: getWeekIndexFromDay(day),
      totalAmount,
      compactAmountLabel: formatCompactVnd(totalAmount),
      expenseCount,
      smallWinCount,
      heartLit,
      status,
      isToday: dateKey === todayDateKey,
    });
  }

  const weekRanges: ReadonlyArray<{
    weekIndex: MonthWeekIndex;
    labelVi: string;
    rangeLabelVi: string;
  }> = [
    { weekIndex: 1, labelVi: 'Tuần 1', rangeLabelVi: '01–07' },
    { weekIndex: 2, labelVi: 'Tuần 2', rangeLabelVi: '08–14' },
    { weekIndex: 3, labelVi: 'Tuần 3', rangeLabelVi: '15–21' },
    {
      weekIndex: 4,
      labelVi: 'Tuần 4',
      rangeLabelVi: `22–${pad2(daysInMonth)}`,
    },
  ];

  const weeks: WeekRhythmSummary[] = weekRanges.map((meta) => {
    const days = heartCalendarDays.filter(
      (cell) => cell.weekIndex === meta.weekIndex
    );
    let weekSum = 0;
    let weekRecorded = 0;
    let weekHearts = 0;
    for (const cell of days) {
      weekSum += cell.totalAmount;
      if (cell.expenseCount > 0) {
        weekRecorded += 1;
      }
      if (cell.heartLit) {
        weekHearts += 1;
      }
    }
    return {
      weekIndex: meta.weekIndex,
      labelVi: meta.labelVi,
      rangeLabelVi: meta.rangeLabelVi,
      totalAmount: weekSum,
      recordedDaysCount: weekRecorded,
      heartDaysCount: weekHearts,
      days,
    };
  });

  const streaks = computeKeepWalletStreaks(
    heartCalendarDays,
    resolvedMonthKey,
    currentSimMonthKey,
    todayDayOfMonth
  );

  const todaySmallWins = smallWins
    .filter((win) => win.dateKey === todayDateKey)
    .sort((a, b) => b.createdAt - a.createdAt);

  const monthSmallWins = smallWins
    .filter((win) => win.dateKey.startsWith(`${resolvedMonthKey}-`))
    .sort((a, b) => b.createdAt - a.createdAt);

  const habitStats: MonthlyHabitStats = {
    monthKey: resolvedMonthKey,
    daysInMonth,
    dailyBudgetLimit,
    monthTotal: viewedMonthTotal,
    recordedDaysCount,
    withinBudgetDaysCount,
    longestKeepWalletStreak: streaks.longest,
    currentKeepWalletStreak: streaks.current,
    smallWinsCount: monthSmallWins.length,
  };

  const filteredExpenses = expenses
    .filter((item) => {
      if (filterCategory !== 'ALL' && item.category !== filterCategory) {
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
    budgetUsedRatio: budgetEval.budgetUsedRatio,
    budgetStatus: budgetEval.budgetStatus,
    budgetMessageVi: budgetEval.budgetMessageVi,
    byCategory,
    breakdown,
    filteredExpenses,
    viewedMonthKey: resolvedMonthKey,
    selectedWeek,
    habitStats,
    heartCalendarDays,
    weeks,
    todaySmallWins,
    monthSmallWins,
  };
}
