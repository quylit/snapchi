import { getAmountPlaceholder, getUiText, getWeekdayHeaders } from '../core/i18n';
import type {
  AppLanguage,
  ExpenseCategory,
  ExpenseRecord,
  HeartDayCell,
  MailocketCoreApi,
  StoreSnapshot,
  SummarySubView
} from '../types';

interface SummaryUiBindings {
  subView: SummarySubView;
  moreOpen: boolean;
  mottoEditorOpen: boolean;
  redDayMarkMode: boolean;
  filterCategory: ExpenseCategory | 'ALL';
  filterTodayOnly: boolean;
  onSubViewChange(next: SummarySubView): void;
  onToggleMore(): void;
  onToggleMottoEditor(open?: boolean): void;
  onToggleRedDayMode(): void;
  onToggleRedDay(dateKey: string): void;
  onSelectHeartDay(dateKey: string): void;
  onFilterChange(category: ExpenseCategory | 'ALL', todayOnly: boolean): void;
  onSmallWinAdded(): void;
  onToast(message: string): void;
}

interface SummaryViewHandle {
  element: HTMLElement;
  sync(snapshot: StoreSnapshot): void;
}

function formatSummaryHeading(
  snapshot: StoreSnapshot,
  isPastelPink: boolean,
  lang: AppLanguage
): string {
  const t = getUiText(lang);
  const { summary } = snapshot;
  let base: string;
  if (summary.cycleStartDay > 1) {
    base = summary.habitStats.cycleLabelVi;
  } else {
    const parts = summary.viewedMonthKey.split('-');
    const year = parts[0] ?? '2026';
    const monthNum = Number.parseInt(parts[1] ?? '1', 10);
    base = `${t.monthHeadingPrefix} ${monthNum}/${year}`;
  }
  if (isPastelPink && !base.includes('🎀')) {
    return `${base} 🎀`;
  }
  return base;
}

function createHeartCellButton(
  cell: HeartDayCell,
  core: MailocketCoreApi,
  lang: AppLanguage,
  redDayMarkMode: boolean,
  onToggleRedDay: (dateKey: string) => void,
  onSelect: (dateKey: string) => void
): HTMLButtonElement {
  const t = getUiText(lang);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'heart-cell';
  btn.dataset.key = `HEART_DAY_${cell.dayOfMonth}`;

  if (cell.status === 'OVER_DAILY') {
    btn.classList.add('is-over');
  } else if (cell.heartLit) {
    btn.classList.add('is-lit');
  }
  if (cell.isToday) {
    btn.classList.add('is-today');
  }
  if (cell.isRedDay) {
    btn.classList.add('is-red-day');
  }

  const statusText =
    cell.status === 'EMPTY'
      ? t.statusEmpty
      : cell.status === 'OVER_DAILY'
        ? t.statusOverDaily
        : t.statusKeepWallet;
  const amtText =
    cell.expenseCount > 0 ? cell.compactAmountLabel || core.formatCompactVnd(cell.totalAmount) : '';
  const redSuffix = cell.isRedDay ? `, ${t.statusRedDay}` : '';
  btn.setAttribute(
    'aria-label',
    `${t.dayLabel} ${cell.dayOfMonth}: ${amtText || '0đ'}, ${statusText}${redSuffix}`
  );

  const top = document.createElement('span');
  top.className = 'heart-cell-top';
  top.textContent = `${cell.dayOfMonth} ${cell.markerSymbol}${cell.isRedDay ? ' ❤️' : ''}`;
  btn.appendChild(top);

  if (amtText) {
    const amt = document.createElement('span');
    amt.className = 'heart-cell-amt';
    amt.textContent = amtText;
    btn.appendChild(amt);
  }

  btn.addEventListener('click', () => {
    if (redDayMarkMode) {
      onToggleRedDay(cell.dateKey);
    } else {
      onSelect(cell.dateKey);
    }
  });
  return btn;
}

export function createSummaryView(
  core: MailocketCoreApi,
  bindings: SummaryUiBindings
): SummaryViewHandle {
  const root = document.createElement('section');
  root.className = 'view-panel is-hidden';
  root.setAttribute('aria-label', 'Tổng kết chi tiêu');

  const header = document.createElement('div');
  header.className = 'summary-header';

  const prevMonthBtn = document.createElement('button');
  prevMonthBtn.type = 'button';
  prevMonthBtn.className = 'icon-btn';
  prevMonthBtn.dataset.key = 'SUMMARY_MONTH_PREV';
  prevMonthBtn.textContent = '‹';

  const monthTitle = document.createElement('h2');
  monthTitle.className = 'summary-month-title';

  const nextMonthBtn = document.createElement('button');
  nextMonthBtn.type = 'button';
  nextMonthBtn.className = 'icon-btn';
  nextMonthBtn.dataset.key = 'SUMMARY_MONTH_NEXT';
  nextMonthBtn.textContent = '›';

  const mottoToggleBtn = document.createElement('button');
  mottoToggleBtn.type = 'button';
  mottoToggleBtn.className = 'icon-btn';
  mottoToggleBtn.dataset.key = 'MOTTO_EDIT_TOGGLE';
  mottoToggleBtn.textContent = '✎';

  header.append(prevMonthBtn, monthTitle, nextMonthBtn, mottoToggleBtn);

  const mottoBar = document.createElement('div');
  mottoBar.className = 'motto-bar';
  const mottoTextEl = document.createElement('span');
  mottoBar.appendChild(mottoTextEl);

  const mottoEditRow = document.createElement('div');
  mottoEditRow.className = 'row-inline is-hidden';

  const mottoInput = document.createElement('input');
  mottoInput.type = 'text';
  mottoInput.className = 'text-input';
  mottoInput.dataset.key = 'MOTTO_INPUT';
  mottoInput.maxLength = 80;

  const mottoSaveBtn = document.createElement('button');
  mottoSaveBtn.type = 'button';
  mottoSaveBtn.className = 'chip-btn is-active';
  mottoSaveBtn.dataset.key = 'MOTTO_SAVE';

  mottoEditRow.append(mottoInput, mottoSaveBtn);

  const alarmBanner = document.createElement('div');
  alarmBanner.className = 'alarm-banner is-hidden';
  alarmBanner.setAttribute('role', 'alert');

  const alarmText = document.createElement('span');
  const alarmAckBtn = document.createElement('button');
  alarmAckBtn.type = 'button';
  alarmAckBtn.className = 'danger-btn';
  alarmAckBtn.dataset.key = 'BUDGET_ALARM_ACK';

  alarmBanner.append(alarmText, alarmAckBtn);

  const tabBar = document.createElement('div');
  tabBar.className = 'segmented-bar is-4col';
  tabBar.setAttribute('role', 'tablist');

  const tabSpecs: Array<{ key: string; sub: SummarySubView }> = [
    { key: 'SUMMARY_TAB_TODAY', sub: 'TODAY' },
    { key: 'SUMMARY_TAB_WEEK', sub: 'WEEK' },
    { key: 'SUMMARY_TAB_MONTH', sub: 'MONTH' },
    { key: 'SUMMARY_TAB_REVIEW', sub: 'REVIEW' }
  ];

  const tabButtons = new Map<SummarySubView, HTMLButtonElement>();
  for (const spec of tabSpecs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.key = spec.key;
    btn.setAttribute('role', 'tab');
    btn.addEventListener('click', () => bindings.onSubViewChange(spec.sub));
    tabBar.appendChild(btn);
    tabButtons.set(spec.sub, btn);
  }

  const todayPanel = document.createElement('div');
  todayPanel.className = 'settings-group';

  const todayHeroCard = document.createElement('div');
  todayHeroCard.className = 'surface-card today-hero';
  const todayHeroLeft = document.createElement('div');
  const todayLabel = document.createElement('div');
  todayLabel.className = 'mini-meta';
  const todayAmountEl = document.createElement('div');
  todayAmountEl.className = 'today-hero-amount';
  todayHeroLeft.append(todayLabel, todayAmountEl);

  const todayHeroRight = document.createElement('div');
  todayHeroRight.className = 'mini-meta';
  todayHeroCard.append(todayHeroLeft, todayHeroRight);

  const winsCard = document.createElement('div');
  winsCard.className = 'surface-card';
  const winsTitle = document.createElement('div');
  winsTitle.className = 'mini-meta';

  const winsInputRow = document.createElement('div');
  winsInputRow.className = 'row-inline';
  winsInputRow.style.marginTop = '4px';

  const smallWinInput = document.createElement('input');
  smallWinInput.type = 'text';
  smallWinInput.className = 'text-input';
  smallWinInput.dataset.key = 'SMALL_WIN_INPUT';
  smallWinInput.maxLength = 100;

  const smallWinAddBtn = document.createElement('button');
  smallWinAddBtn.type = 'button';
  smallWinAddBtn.className = 'icon-btn is-active';
  smallWinAddBtn.dataset.key = 'SMALL_WIN_ADD';
  smallWinAddBtn.textContent = '+';

  winsInputRow.append(smallWinInput, smallWinAddBtn);

  const winsListEl = document.createElement('div');
  winsListEl.className = 'wins-list';

  winsCard.append(winsTitle, winsInputRow, winsListEl);

  const todayExpCard = document.createElement('div');
  todayExpCard.className = 'surface-card';
  const todayExpScroll = document.createElement('div');
  todayExpScroll.className = 'today-expenses-scroll';
  todayExpCard.appendChild(todayExpScroll);

  todayPanel.append(todayHeroCard, winsCard, todayExpCard);

  const calendarPanel = document.createElement('div');
  calendarPanel.className = 'surface-card';

  const weekNavRow = document.createElement('div');
  weekNavRow.className = 'week-nav-row is-hidden';

  const weekPrevBtn = document.createElement('button');
  weekPrevBtn.type = 'button';
  weekPrevBtn.className = 'chip-btn is-compact';
  weekPrevBtn.dataset.key = 'WEEK_PREV';

  const weekTodayBtn = document.createElement('button');
  weekTodayBtn.type = 'button';
  weekTodayBtn.className = 'chip-btn is-compact';
  weekTodayBtn.dataset.key = 'WEEK_TODAY';

  const weekNextBtn = document.createElement('button');
  weekNextBtn.type = 'button';
  weekNextBtn.className = 'chip-btn is-compact';
  weekNextBtn.dataset.key = 'WEEK_NEXT';

  weekNavRow.append(weekPrevBtn, weekTodayBtn, weekNextBtn);

  const calendarToolsRow = document.createElement('div');
  calendarToolsRow.className = 'calendar-tools-row';

  const calendarMetaRow = document.createElement('div');
  calendarMetaRow.className = 'mini-meta';
  calendarMetaRow.style.flex = '1';

  const redDayToggleBtn = document.createElement('button');
  redDayToggleBtn.type = 'button';
  redDayToggleBtn.className = 'chip-btn is-compact';
  redDayToggleBtn.dataset.key = 'RED_DAY_MODE_TOGGLE';

  calendarToolsRow.append(calendarMetaRow, redDayToggleBtn);

  const weekdaysRow = document.createElement('div');
  weekdaysRow.className = 'heart-weekdays';

  const heartGridEl = document.createElement('div');
  heartGridEl.className = 'heart-grid';

  calendarPanel.append(weekNavRow, calendarToolsRow, weekdaysRow, heartGridEl);

  const reviewPanel = document.createElement('div');
  reviewPanel.className = 'surface-card';

  const reviewTitle = document.createElement('div');
  reviewTitle.className = 'mini-meta';
  reviewTitle.style.marginBottom = '5px';

  const reviewGrid = document.createElement('div');
  reviewGrid.className = 'review-grid-2x2';

  const breakdownList = document.createElement('div');
  breakdownList.className = 'breakdown-list';

  reviewPanel.append(reviewTitle, reviewGrid, breakdownList);

  const moreWrap = document.createElement('div');
  moreWrap.className = 'summary-more-wrap';

  const moreToggleBtn = document.createElement('button');
  moreToggleBtn.type = 'button';
  moreToggleBtn.className = 'secondary-btn';
  moreToggleBtn.dataset.key = 'SUMMARY_MORE_TOGGLE';

  const moreBody = document.createElement('div');
  moreBody.className = 'summary-more-body is-hidden';

  const cycleRow = document.createElement('div');
  cycleRow.className = 'row-inline';

  const cycleLabel = document.createElement('span');
  cycleLabel.className = 'mini-meta';
  cycleLabel.style.whiteSpace = 'nowrap';

  const cycleDayInput = document.createElement('input');
  cycleDayInput.type = 'number';
  cycleDayInput.min = '1';
  cycleDayInput.max = '28';
  cycleDayInput.inputMode = 'numeric';
  cycleDayInput.className = 'text-input';
  cycleDayInput.dataset.key = 'SUMMARY_CYCLE_DAY_INPUT';

  const cycleDaySaveBtn = document.createElement('button');
  cycleDaySaveBtn.type = 'button';
  cycleDaySaveBtn.className = 'chip-btn is-active';
  cycleDaySaveBtn.dataset.key = 'SUMMARY_CYCLE_DAY_SAVE';

  cycleRow.append(cycleLabel, cycleDayInput, cycleDaySaveBtn);

  const budgetRow = document.createElement('div');
  budgetRow.className = 'row-inline';

  const budgetInput = document.createElement('input');
  budgetInput.type = 'text';
  budgetInput.className = 'text-input';
  budgetInput.dataset.key = 'BUDGET_INPUT';

  const budgetSaveBtn = document.createElement('button');
  budgetSaveBtn.type = 'button';
  budgetSaveBtn.className = 'chip-btn is-active';
  budgetSaveBtn.dataset.key = 'BUDGET_SAVE';

  budgetRow.append(budgetInput, budgetSaveBtn);

  const budgetTrack = document.createElement('div');
  budgetTrack.className = 'budget-progress-track';
  const budgetFill = document.createElement('div');
  budgetFill.className = 'budget-progress-fill';
  budgetTrack.appendChild(budgetFill);

  const budgetStatusLine = document.createElement('div');
  budgetStatusLine.className = 'mini-meta';

  const filterChipsRow = document.createElement('div');
  filterChipsRow.className = 'row-wrap';

  const filteredLine = document.createElement('div');
  filteredLine.className = 'mini-meta';

  moreBody.append(cycleRow, budgetRow, budgetTrack, budgetStatusLine, filterChipsRow, filteredLine);
  moreWrap.append(moreToggleBtn, moreBody);

  root.append(
    header,
    mottoBar,
    mottoEditRow,
    alarmBanner,
    tabBar,
    todayPanel,
    calendarPanel,
    reviewPanel,
    moreWrap
  );

  prevMonthBtn.addEventListener('click', () => core.shiftViewedMonth(-1));
  nextMonthBtn.addEventListener('click', () => core.shiftViewedMonth(1));
  weekPrevBtn.addEventListener('click', () => core.shiftViewedWeek(-1));
  weekTodayBtn.addEventListener('click', () => core.resetViewedWeekToToday());
  weekNextBtn.addEventListener('click', () => core.shiftViewedWeek(1));
  redDayToggleBtn.addEventListener('click', () => bindings.onToggleRedDayMode());

  mottoToggleBtn.addEventListener('click', () => {
    const nextOpen = !bindings.mottoEditorOpen;
    if (nextOpen) {
      mottoInput.value = core.getSnapshot().settings.mottoVi;
    }
    bindings.onToggleMottoEditor(nextOpen);
  });

  mottoSaveBtn.addEventListener('click', () => {
    const lang = core.getSnapshot().settings.language;
    void core.setMotto(mottoInput.value).then(() => {
      bindings.onToggleMottoEditor(false);
      bindings.onToast(lang === 'EN' ? 'Saved daily motto.' : 'Đã lưu câu nhắn động lực.');
    });
  });

  alarmAckBtn.addEventListener('click', () => {
    const lang = core.getSnapshot().settings.language;
    core.acknowledgeBudgetAlarm();
    bindings.onToast(
      lang === 'EN' ? 'Acknowledged budget alert.' : 'Đã xác nhận cảnh báo hạn mức.'
    );
  });

  smallWinAddBtn.addEventListener('click', () => {
    const lang = core.getSnapshot().settings.language;
    const t = getUiText(lang);
    const trimmed = smallWinInput.value.trim();
    if (!trimmed) {
      bindings.onToast(t.toastSmallWinEmpty);
      return;
    }
    void core.addSmallWin(trimmed).then((item) => {
      if (item.id !== '') {
        smallWinInput.value = '';
        bindings.onSmallWinAdded();
        bindings.onToast(
          lang === 'EN' ? "Added today's small win." : 'Đã thêm chiến thắng nhỏ hôm nay.'
        );
      }
    });
  });

  moreToggleBtn.addEventListener('click', () => bindings.onToggleMore());

  cycleDaySaveBtn.addEventListener('click', () => {
    const lang = core.getSnapshot().settings.language;
    const parsed = Number.parseInt(cycleDayInput.value.trim(), 10);
    if (Number.isNaN(parsed)) {
      bindings.onToast(
        lang === 'EN' ? 'Please enter cycle day 1–28.' : 'Vui lòng nhập ngày đầu kỳ từ 1 đến 28.'
      );
      return;
    }
    void core.setCycleStartDay(parsed).then((savedDay) => {
      cycleDayInput.value = String(savedDay);
      bindings.onToast(
        lang === 'EN'
          ? `Saved cycle start day ${savedDay}.`
          : `Đã lưu ngày đầu kỳ là ngày ${savedDay}.`
      );
    });
  });

  budgetSaveBtn.addEventListener('click', () => {
    const lang = core.getSnapshot().settings.language;
    const raw = budgetInput.value.trim();
    if (!raw || raw === '0') {
      void core.setMonthlyBudget(0).then(() => {
        bindings.onToast(lang === 'EN' ? 'Turned off cycle budget.' : 'Đã tắt hạn mức kỳ.');
      });
      return;
    }
    const parsed = core.parseAmountInput(raw);
    if (!parsed.ok) {
      bindings.onToast(parsed.error);
      return;
    }
    void core.setMonthlyBudget(parsed.amount).then(() => {
      budgetInput.value = parsed.compactLabel;
      bindings.onToast(
        lang === 'EN'
          ? `Set cycle budget to ${parsed.fullLabel}.`
          : `Đã đặt hạn mức kỳ ${parsed.fullLabel}.`
      );
    });
  });

  const renderStatTile = (label: string, value: string): HTMLDivElement => {
    const tile = document.createElement('div');
    tile.className = 'stat-tile';
    const lbl = document.createElement('div');
    lbl.className = 'stat-tile-label';
    lbl.textContent = label;
    const val = document.createElement('div');
    val.className = 'stat-tile-val';
    val.textContent = value;
    tile.append(lbl, val);
    return tile;
  };

  const getTodayExpenses = (snapshot: StoreSnapshot): ExpenseRecord[] => {
    const d = new Date(snapshot.simTime);
    const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    return core.getExpensesForDate(todayKey);
  };

  return {
    element: root,
    sync(snapshot: StoreSnapshot): void {
      const { summary, settings } = snapshot;
      const lang = settings.language;
      const t = getUiText(lang);
      const isPastel = settings.theme === 'PASTEL_PINK';

      root.setAttribute('aria-label', t.sumReviewTitle);
      prevMonthBtn.setAttribute('aria-label', lang === 'EN' ? 'Previous cycle' : 'Kỳ trước');
      nextMonthBtn.setAttribute('aria-label', lang === 'EN' ? 'Next cycle' : 'Kỳ sau');
      mottoToggleBtn.setAttribute('aria-label', t.sumMottoToggleAria);

      monthTitle.textContent = formatSummaryHeading(snapshot, isPastel, lang);
      mottoTextEl.textContent = settings.mottoVi;
      mottoInput.placeholder = t.sumMottoPlaceholder;
      mottoInput.setAttribute('aria-label', t.sumMottoToggleAria);
      mottoSaveBtn.textContent = t.sumMottoSave;
      mottoEditRow.classList.toggle('is-hidden', !bindings.mottoEditorOpen);

      const showAlarm = summary.budgetStatus === 'OVER_100' && !snapshot.budgetAlarmAcknowledged;
      alarmText.textContent = summary.budgetMessageVi;
      alarmAckBtn.textContent = t.sumAlarmAck;
      alarmBanner.classList.toggle('is-hidden', !showAlarm);

      const tabLabels: Record<SummarySubView, string> = {
        TODAY: t.sumTabToday,
        WEEK: t.sumTabWeek,
        MONTH: t.sumTabMonth,
        REVIEW: t.sumTabReview
      };
      for (const [sub, btn] of tabButtons.entries()) {
        const active = bindings.subView === sub;
        btn.textContent = tabLabels[sub];
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }

      const hideTopPanels = bindings.moreOpen;
      todayPanel.classList.toggle('is-hidden', hideTopPanels || bindings.subView !== 'TODAY');
      const isCal = bindings.subView === 'WEEK' || bindings.subView === 'MONTH';
      calendarPanel.classList.toggle('is-hidden', hideTopPanels || !isCal);
      reviewPanel.classList.toggle('is-hidden', hideTopPanels || bindings.subView !== 'REVIEW');

      todayLabel.textContent = t.sumTodayTotalLabel;
      todayAmountEl.textContent = core.formatFullVnd(summary.totals.day);
      todayHeroRight.textContent = `${t.sumTabWeek}: ${core.formatCompactVnd(summary.totals.week)} · ${t.sumTabMonth}: ${core.formatCompactVnd(summary.totals.month)}`;

      winsTitle.textContent = t.sumSmallWinTitle;
      smallWinInput.placeholder = t.sumSmallWinPlaceholder;
      smallWinInput.setAttribute('aria-label', t.sumSmallWinTitle);
      smallWinAddBtn.setAttribute('aria-label', t.sumSmallWinAddAria);

      winsListEl.innerHTML = '';
      const visibleWins = summary.todaySmallWins.slice(0, 3);
      if (visibleWins.length === 0) {
        const emptyWin = document.createElement('div');
        emptyWin.className = 'mini-meta';
        emptyWin.textContent = t.sumSmallWinEmpty;
        winsListEl.appendChild(emptyWin);
      } else {
        visibleWins.forEach((win, idx) => {
          const row = document.createElement('div');
          row.className = 'win-row';
          const textSpan = document.createElement('span');
          textSpan.className = 'win-text';
          textSpan.textContent = win.text;

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'win-del-btn';
          delBtn.dataset.key = `SMALL_WIN_DELETE_${idx}`;
          delBtn.setAttribute(
            'aria-label',
            lang === 'EN' ? `Delete small win ${idx + 1}` : `Xóa chiến thắng nhỏ ${idx + 1}`
          );
          delBtn.textContent = '×';
          delBtn.addEventListener('click', () => {
            void core.deleteSmallWin(win.id).then(() => {
              bindings.onToast(
                lang === 'EN' ? 'Deleted small win.' : 'Đã xóa chiến thắng nhỏ.'
              );
            });
          });

          row.append(textSpan, delBtn);
          winsListEl.appendChild(row);
        });
      }

      todayExpScroll.innerHTML = '';
      const todayExps = getTodayExpenses(snapshot);
      if (todayExps.length === 0) {
        const emptyExp = document.createElement('div');
        emptyExp.className = 'mini-meta';
        emptyExp.textContent = t.sumTodayExpensesEmpty;
        todayExpScroll.appendChild(emptyExp);
      } else {
        for (const item of todayExps) {
          const row = document.createElement('div');
          row.className = 'expense-line';
          const catDisp = core.getCategoryDisplay(item.category);
          const noteSpan = document.createElement('span');
          noteSpan.textContent = item.note
            ? `${catDisp.icon} ${catDisp.label} · ${item.note}`
            : `${catDisp.icon} ${catDisp.label}`;
          const amtSpan = document.createElement('strong');
          amtSpan.textContent = core.formatFullVnd(item.amount);
          row.append(noteSpan, amtSpan);
          todayExpScroll.appendChild(row);
        }
      }

      heartGridEl.innerHTML = '';
      if (isCal && !hideTopPanels) {
        weekPrevBtn.textContent = t.sumWeekPrev;
        weekTodayBtn.textContent = t.sumWeekToday;
        weekNextBtn.textContent = t.sumWeekNext;
        weekNavRow.classList.toggle('is-hidden', bindings.subView !== 'WEEK');

        redDayToggleBtn.textContent = bindings.redDayMarkMode
          ? t.sumRedDayModeOn
          : t.sumRedDayModeOff;
        redDayToggleBtn.classList.toggle('is-red-active', bindings.redDayMarkMode);
        redDayToggleBtn.setAttribute('aria-pressed', bindings.redDayMarkMode ? 'true' : 'false');

        weekdaysRow.innerHTML = '';
        for (const w of getWeekdayHeaders(lang)) {
          const span = document.createElement('span');
          span.textContent = w;
          weekdaysRow.appendChild(span);
        }

        if (bindings.subView === 'WEEK') {
          const weekObj = summary.viewedWeek;
          weekTodayBtn.classList.toggle('is-active', weekObj.isCurrentWeek);
          const weekTitle = weekObj.labelVi.includes(weekObj.rangeLabelVi)
            ? weekObj.labelVi
            : `${weekObj.labelVi} (${weekObj.rangeLabelVi})`;
          calendarMetaRow.textContent = `${weekTitle} · ${core.formatFullVnd(weekObj.totalAmount)}`;
          for (const cell of weekObj.days) {
            heartGridEl.appendChild(
              createHeartCellButton(
                cell,
                core,
                lang,
                bindings.redDayMarkMode,
                bindings.onToggleRedDay,
                bindings.onSelectHeartDay
              )
            );
          }
        } else {
          const cells = summary.heartCalendarDays;
          calendarMetaRow.textContent = `${t.sumMonthTotalPrefix} ${core.formatFullVnd(summary.habitStats.monthTotal)} · ${t.sumMonthTapHint}`;
          for (let s = 0; s < summary.leadingEmptyCells; s += 1) {
            const pad = document.createElement('div');
            pad.setAttribute('aria-hidden', 'true');
            heartGridEl.appendChild(pad);
          }
          for (const cell of cells) {
            heartGridEl.appendChild(
              createHeartCellButton(
                cell,
                core,
                lang,
                bindings.redDayMarkMode,
                bindings.onToggleRedDay,
                bindings.onSelectHeartDay
              )
            );
          }
        }
      }

      reviewTitle.textContent = t.sumReviewTitle;
      reviewGrid.innerHTML = '';
      const stats = summary.habitStats;
      reviewGrid.append(
        renderStatTile(t.sumStatTotal, core.formatFullVnd(stats.monthTotal)),
        renderStatTile(t.sumStatRecordedDays, `${stats.recordedDaysCount} ${t.daysUnit}`),
        renderStatTile(
          t.sumStatWithinBudget,
          `${stats.withinBudgetDaysCount}/${stats.daysInMonth} ${t.daysUnit}`
        ),
        renderStatTile(
          t.sumStatStreak,
          `${stats.longestKeepWalletStreak} ${t.daysUnit} (${t.currentStreakPrefix} ${stats.currentKeepWalletStreak})`
        )
      );

      breakdownList.innerHTML = '';
      for (const item of summary.breakdown) {
        const row = document.createElement('div');
        row.className = 'breakdown-row';
        const disp = core.getCategoryDisplay(item.category);
        const lbl = document.createElement('span');
        lbl.style.minWidth = '84px';
        lbl.style.overflow = 'hidden';
        lbl.style.textOverflow = 'ellipsis';
        lbl.style.whiteSpace = 'nowrap';
        lbl.textContent = `${disp.icon} ${disp.label}`;
        const track = document.createElement('div');
        track.className = 'breakdown-bar-track';
        const fill = document.createElement('div');
        fill.className = 'breakdown-bar-fill';
        fill.style.width = `${Math.min(100, Math.max(0, Math.round(item.percentage)))}%`;
        track.appendChild(fill);
        const val = document.createElement('span');
        val.style.minWidth = '72px';
        val.style.textAlign = 'right';
        val.textContent = `${core.formatCompactVnd(item.amount)} (${Math.round(item.percentage)}%)`;
        row.append(lbl, track, val);
        breakdownList.appendChild(row);
      }

      moreToggleBtn.textContent = bindings.moreOpen ? `${t.sumMoreClose} ▴` : `${t.sumMoreOpen} ▾`;
      moreToggleBtn.setAttribute('aria-expanded', bindings.moreOpen ? 'true' : 'false');
      moreBody.classList.toggle('is-hidden', !bindings.moreOpen);

      cycleLabel.textContent = t.sumCycleLabel;
      cycleDayInput.placeholder = t.sumCyclePlaceholder;
      cycleDayInput.setAttribute('aria-label', t.sumCycleLabel);
      if (document.activeElement !== cycleDayInput) {
        cycleDayInput.value = String(settings.cycleStartDay);
      }
      cycleDaySaveBtn.textContent = t.sumCycleSave;

      budgetInput.placeholder = getAmountPlaceholder(lang);
      budgetInput.setAttribute('aria-label', t.sumBudgetSave);
      budgetSaveBtn.textContent = t.sumBudgetSave;

      const pct = Math.round(summary.budgetUsedRatio * 100);
      budgetFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
      budgetFill.className = 'budget-progress-fill';
      if (summary.budgetStatus === 'WARN_80') budgetFill.classList.add('is-warn');
      if (summary.budgetStatus === 'OVER_100') budgetFill.classList.add('is-over');
      budgetStatusLine.textContent =
        summary.monthlyBudget > 0
          ? `${summary.budgetMessageVi} (${pct}% / ${core.formatFullVnd(summary.monthlyBudget)})`
          : summary.budgetMessageVi;

      filterChipsRow.innerHTML = '';
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'chip-btn is-compact';
      allBtn.dataset.key = 'FILTER_CAT_ALL';
      allBtn.textContent = t.sumFilterAll;
      allBtn.classList.toggle('is-active', bindings.filterCategory === 'ALL');
      allBtn.addEventListener('click', () => bindings.onFilterChange('ALL', bindings.filterTodayOnly));
      filterChipsRow.appendChild(allBtn);

      settings.categories.slice(0, 12).forEach((cat, idx) => {
        const disp = core.getCategoryDisplay(cat.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn is-compact';
        btn.dataset.key = `FILTER_CAT_${idx}`;
        btn.textContent = `${disp.icon} ${disp.label}`;
        btn.classList.toggle('is-active', bindings.filterCategory === cat.id);
        btn.addEventListener('click', () =>
          bindings.onFilterChange(cat.id, bindings.filterTodayOnly)
        );
        filterChipsRow.appendChild(btn);
      });

      const todayOnlyBtn = document.createElement('button');
      todayOnlyBtn.type = 'button';
      todayOnlyBtn.className = 'chip-btn is-compact';
      todayOnlyBtn.dataset.key = 'FILTER_DATE_TODAY';
      todayOnlyBtn.textContent = t.sumFilterToday;
      todayOnlyBtn.classList.toggle('is-active', bindings.filterTodayOnly);
      todayOnlyBtn.addEventListener('click', () =>
        bindings.onFilterChange(bindings.filterCategory, !bindings.filterTodayOnly)
      );
      filterChipsRow.appendChild(todayOnlyBtn);

      const filteredSum = summary.filteredExpenses.reduce((acc, e) => acc + e.amount, 0);
      filteredLine.textContent = `${t.filterSummaryPrefix} ${summary.filteredExpenses.length} · ${core.formatFullVnd(filteredSum)}`;
    }
  };
}
