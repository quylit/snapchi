import type {
  ExpenseCategory,
  ExpenseRecord,
  HeartDayCell,
  MailocketCoreApi,
  MonthWeekIndex,
  StoreSnapshot,
  SummarySubView
} from '../types';

interface SummaryUiBindings {
  subView: SummarySubView;
  moreOpen: boolean;
  mottoEditorOpen: boolean;
  filterCategory: ExpenseCategory | 'ALL';
  filterTodayOnly: boolean;
  onSubViewChange(next: SummarySubView): void;
  onToggleMore(): void;
  onToggleMottoEditor(open?: boolean): void;
  onSelectHeartDay(dateKey: string): void;
  onFilterChange(category: ExpenseCategory | 'ALL', todayOnly: boolean): void;
  onSmallWinAdded(): void;
  onToast(messageVi: string): void;
}

interface SummaryViewHandle {
  element: HTMLElement;
  sync(snapshot: StoreSnapshot): void;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function getLeadingEmptyCells(firstCell: HeartDayCell | undefined): number {
  if (!firstCell) return 0;
  const idx = WEEKDAY_HEADERS.indexOf(firstCell.weekdayShortVi);
  if (idx >= 0) return idx;
  const d = new Date(`${firstCell.dateKey}T12:00:00`);
  const day = d.getDay();
  return day === 0 ? 6 : day - 1;
}

function formatMonthHeading(monthKey: string, isPastelPink: boolean): string {
  const parts = monthKey.split('-');
  const year = parts[0] ?? '2026';
  const monthNum = Number.parseInt(parts[1] ?? '1', 10);
  return isPastelPink ? `Tháng ${monthNum}/${year} 🎀` : `Tháng ${monthNum}/${year}`;
}

function createHeartCellButton(
  cell: HeartDayCell,
  core: MailocketCoreApi,
  onSelect: (dateKey: string) => void
): HTMLButtonElement {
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

  const statusText =
    cell.status === 'EMPTY'
      ? 'Chưa ghi'
      : cell.status === 'OVER_DAILY'
        ? 'Vượt mức ngày'
        : 'Giữ ví tốt';
  const amtText = cell.expenseCount > 0 ? core.formatCompactVnd(cell.totalAmount) : '';
  btn.setAttribute(
    'aria-label',
    `Ngày ${cell.dayOfMonth}: ${amtText || '0đ'}, ${statusText}`
  );

  const top = document.createElement('span');
  top.className = 'heart-cell-top';
  top.textContent = `${cell.dayOfMonth} ${cell.status === 'EMPTY' ? '♡' : '♥'}`;
  btn.appendChild(top);

  if (amtText) {
    const amt = document.createElement('span');
    amt.className = 'heart-cell-amt';
    amt.textContent = amtText;
    btn.appendChild(amt);
  }

  btn.addEventListener('click', () => onSelect(cell.dateKey));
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
  prevMonthBtn.setAttribute('aria-label', 'Tháng trước');
  prevMonthBtn.textContent = '‹';

  const monthTitle = document.createElement('h2');
  monthTitle.className = 'summary-month-title';

  const nextMonthBtn = document.createElement('button');
  nextMonthBtn.type = 'button';
  nextMonthBtn.className = 'icon-btn';
  nextMonthBtn.dataset.key = 'SUMMARY_MONTH_NEXT';
  nextMonthBtn.setAttribute('aria-label', 'Tháng sau');
  nextMonthBtn.textContent = '›';

  const mottoToggleBtn = document.createElement('button');
  mottoToggleBtn.type = 'button';
  mottoToggleBtn.className = 'icon-btn';
  mottoToggleBtn.dataset.key = 'MOTTO_EDIT_TOGGLE';
  mottoToggleBtn.setAttribute('aria-label', 'Sửa câu nhắn động lực');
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
  mottoInput.placeholder = 'Nhập câu nhắn động lực...';
  mottoInput.setAttribute('aria-label', 'Câu nhắn động lực');

  const mottoSaveBtn = document.createElement('button');
  mottoSaveBtn.type = 'button';
  mottoSaveBtn.className = 'chip-btn is-active';
  mottoSaveBtn.dataset.key = 'MOTTO_SAVE';
  mottoSaveBtn.textContent = 'Lưu';

  mottoEditRow.append(mottoInput, mottoSaveBtn);

  const alarmBanner = document.createElement('div');
  alarmBanner.className = 'alarm-banner is-hidden';
  alarmBanner.setAttribute('role', 'alert');

  const alarmText = document.createElement('span');
  alarmText.textContent = 'Đã vượt hạn mức tháng!';

  const alarmAckBtn = document.createElement('button');
  alarmAckBtn.type = 'button';
  alarmAckBtn.className = 'danger-btn';
  alarmAckBtn.dataset.key = 'BUDGET_ALARM_ACK';
  alarmAckBtn.textContent = 'Đã hiểu cảnh báo';

  alarmBanner.append(alarmText, alarmAckBtn);

  const tabBar = document.createElement('div');
  tabBar.className = 'segmented-bar is-4col';
  tabBar.setAttribute('role', 'tablist');

  const tabSpecs: Array<{ key: string; sub: SummarySubView; label: string }> = [
    { key: 'SUMMARY_TAB_TODAY', sub: 'TODAY', label: 'Hôm nay' },
    { key: 'SUMMARY_TAB_WEEK', sub: 'WEEK', label: 'Tuần' },
    { key: 'SUMMARY_TAB_MONTH', sub: 'MONTH', label: 'Tháng' },
    { key: 'SUMMARY_TAB_REVIEW', sub: 'REVIEW', label: 'Nhìn lại' }
  ];

  const tabButtons = new Map<SummarySubView, HTMLButtonElement>();
  for (const spec of tabSpecs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.key = spec.key;
    btn.setAttribute('role', 'tab');
    btn.textContent = spec.label;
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
  todayLabel.textContent = 'Tổng chi hôm nay';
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
  winsTitle.textContent = 'Chiến thắng nhỏ hôm nay';

  const winsInputRow = document.createElement('div');
  winsInputRow.className = 'row-inline';
  winsInputRow.style.marginTop = '4px';

  const smallWinInput = document.createElement('input');
  smallWinInput.type = 'text';
  smallWinInput.className = 'text-input';
  smallWinInput.dataset.key = 'SMALL_WIN_INPUT';
  smallWinInput.maxLength = 100;
  smallWinInput.placeholder = 'Ví dụ: Nhịn được ly trà sữa...';
  smallWinInput.setAttribute('aria-label', 'Chiến thắng nhỏ hôm nay');

  const smallWinAddBtn = document.createElement('button');
  smallWinAddBtn.type = 'button';
  smallWinAddBtn.className = 'icon-btn is-active';
  smallWinAddBtn.dataset.key = 'SMALL_WIN_ADD';
  smallWinAddBtn.setAttribute('aria-label', 'Thêm chiến thắng nhỏ');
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

  const weekSelectRow = document.createElement('div');
  weekSelectRow.className = 'segmented-bar is-4col';
  weekSelectRow.style.marginBottom = '6px';

  const weekButtons = new Map<MonthWeekIndex, HTMLButtonElement>();
  const weekIndices: MonthWeekIndex[] = [1, 2, 3, 4];
  for (const idx of weekIndices) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.key = `WEEK_SELECT_${idx}`;
    btn.textContent = `Tuần ${idx}`;
    btn.addEventListener('click', () => core.setSelectedWeek(idx));
    weekSelectRow.appendChild(btn);
    weekButtons.set(idx, btn);
  }

  const calendarMetaRow = document.createElement('div');
  calendarMetaRow.className = 'mini-meta';
  calendarMetaRow.style.marginBottom = '4px';

  const weekdaysRow = document.createElement('div');
  weekdaysRow.className = 'heart-weekdays';
  for (const w of WEEKDAY_HEADERS) {
    const span = document.createElement('span');
    span.textContent = w;
    weekdaysRow.appendChild(span);
  }

  const heartGridEl = document.createElement('div');
  heartGridEl.className = 'heart-grid';

  calendarPanel.append(weekSelectRow, calendarMetaRow, weekdaysRow, heartGridEl);

  const reviewPanel = document.createElement('div');
  reviewPanel.className = 'surface-card';

  const reviewTitle = document.createElement('div');
  reviewTitle.className = 'mini-meta';
  reviewTitle.style.marginBottom = '5px';
  reviewTitle.textContent = 'Tổng kết tháng';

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
  moreToggleBtn.textContent = 'Quản lý hạn mức & Lọc ▾';

  const moreBody = document.createElement('div');
  moreBody.className = 'summary-more-body is-hidden';

  const budgetRow = document.createElement('div');
  budgetRow.className = 'row-inline';

  const budgetInput = document.createElement('input');
  budgetInput.type = 'text';
  budgetInput.className = 'text-input';
  budgetInput.dataset.key = 'BUDGET_INPUT';
  budgetInput.placeholder = 'Hạn mức tháng (vd: 5tr)';
  budgetInput.setAttribute('aria-label', 'Hạn mức tháng');

  const budgetSaveBtn = document.createElement('button');
  budgetSaveBtn.type = 'button';
  budgetSaveBtn.className = 'chip-btn is-active';
  budgetSaveBtn.dataset.key = 'BUDGET_SAVE';
  budgetSaveBtn.textContent = 'Đặt hạn mức';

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

  const filterCatSpecs: Array<{ key: string; cat: ExpenseCategory | 'ALL'; label: string }> = [
    { key: 'FILTER_CAT_ALL', cat: 'ALL', label: 'Tất cả' },
    { key: 'FILTER_CAT_FOOD', cat: 'FOOD', label: 'Ăn uống' },
    { key: 'FILTER_CAT_SHOPPING', cat: 'SHOPPING', label: 'Mua sắm' },
    { key: 'FILTER_CAT_TRANSPORT', cat: 'TRANSPORT', label: 'Đi lại' },
    { key: 'FILTER_CAT_BUBBLE_TEA', cat: 'BUBBLE_TEA', label: 'Trà sữa' },
    { key: 'FILTER_CAT_OTHER', cat: 'OTHER', label: 'Khác' }
  ];

  const filterCatBtns = new Map<ExpenseCategory | 'ALL', HTMLButtonElement>();
  for (const spec of filterCatSpecs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn';
    btn.dataset.key = spec.key;
    btn.textContent = spec.label;
    btn.addEventListener('click', () => bindings.onFilterChange(spec.cat, bindings.filterTodayOnly));
    filterChipsRow.appendChild(btn);
    filterCatBtns.set(spec.cat, btn);
  }

  const filterTodayBtn = document.createElement('button');
  filterTodayBtn.type = 'button';
  filterTodayBtn.className = 'chip-btn';
  filterTodayBtn.dataset.key = 'FILTER_DATE_TODAY';
  filterTodayBtn.textContent = 'Chỉ hôm nay';
  filterTodayBtn.addEventListener('click', () =>
    bindings.onFilterChange(bindings.filterCategory, !bindings.filterTodayOnly)
  );
  filterChipsRow.appendChild(filterTodayBtn);

  const filteredLine = document.createElement('div');
  filteredLine.className = 'mini-meta';

  moreBody.append(budgetRow, budgetTrack, budgetStatusLine, filterChipsRow, filteredLine);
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

  mottoToggleBtn.addEventListener('click', () => {
    const nextOpen = !bindings.mottoEditorOpen;
    if (nextOpen) {
      mottoInput.value = core.getSnapshot().settings.mottoVi;
    }
    bindings.onToggleMottoEditor(nextOpen);
  });

  mottoSaveBtn.addEventListener('click', () => {
    const raw = mottoInput.value;
    void core.setMotto(raw).then(() => {
      bindings.onToggleMottoEditor(false);
      bindings.onToast('Đã lưu câu nhắn động lực.');
    });
  });

  alarmAckBtn.addEventListener('click', () => {
    core.acknowledgeBudgetAlarm();
    bindings.onToast('Đã xác nhận cảnh báo hạn mức.');
  });

  const handleAddSmallWin = (): void => {
    const trimmed = smallWinInput.value.trim();
    if (!trimmed) {
      bindings.onToast('Hãy nhập một chiến thắng nhỏ trước khi thêm.');
      return;
    }
    void core.addSmallWin(trimmed).then((item) => {
      if (item.id !== '') {
        smallWinInput.value = '';
        bindings.onSmallWinAdded();
        bindings.onToast('Đã thêm chiến thắng nhỏ hôm nay.');
      }
    });
  };

  smallWinAddBtn.addEventListener('click', handleAddSmallWin);

  moreToggleBtn.addEventListener('click', () => bindings.onToggleMore());

  budgetSaveBtn.addEventListener('click', () => {
    const raw = budgetInput.value.trim();
    if (!raw || raw === '0') {
      void core.setMonthlyBudget(0).then(() => {
        bindings.onToast('Đã tắt hạn mức tháng.');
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
      bindings.onToast(`Đã đặt hạn mức tháng ${parsed.fullLabel}.`);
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
      const isPastel = settings.theme === 'PASTEL_PINK';

      monthTitle.textContent = formatMonthHeading(summary.viewedMonthKey, isPastel);
      mottoTextEl.textContent = settings.mottoVi;
      mottoEditRow.classList.toggle('is-hidden', !bindings.mottoEditorOpen);

      const showAlarm = summary.budgetStatus === 'OVER_100' && !snapshot.budgetAlarmAcknowledged;
      alarmBanner.classList.toggle('is-hidden', !showAlarm);

      for (const [sub, btn] of tabButtons.entries()) {
        const active = bindings.subView === sub;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }

      todayPanel.classList.toggle('is-hidden', bindings.subView !== 'TODAY');
      const isCal = bindings.subView === 'WEEK' || bindings.subView === 'MONTH';
      calendarPanel.classList.toggle('is-hidden', !isCal);
      reviewPanel.classList.toggle('is-hidden', bindings.subView !== 'REVIEW');

      todayAmountEl.textContent = core.formatFullVnd(summary.totals.day);
      todayHeroRight.textContent = `Tuần: ${core.formatCompactVnd(summary.totals.week)} · Tháng: ${core.formatCompactVnd(summary.totals.month)}`;

      winsListEl.innerHTML = '';
      const visibleWins = summary.todaySmallWins.slice(0, 3);
      if (visibleWins.length === 0) {
        const emptyWin = document.createElement('div');
        emptyWin.className = 'mini-meta';
        emptyWin.textContent = 'Ghi lại 1 điều tích cực hôm nay nhé.';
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
          delBtn.setAttribute('aria-label', `Xóa chiến thắng nhỏ ${idx + 1}`);
          delBtn.textContent = '×';
          delBtn.addEventListener('click', () => {
            void core.deleteSmallWin(win.id).then(() => {
              bindings.onToast('Đã xóa chiến thắng nhỏ.');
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
        emptyExp.textContent = 'Hôm nay chưa có khoản chi nào.';
        todayExpScroll.appendChild(emptyExp);
      } else {
        for (const item of todayExps) {
          const row = document.createElement('div');
          row.className = 'expense-line';
          const noteSpan = document.createElement('span');
          noteSpan.textContent = item.note || 'Khoản chi';
          const amtSpan = document.createElement('strong');
          amtSpan.textContent = core.formatFullVnd(item.amount);
          row.append(noteSpan, amtSpan);
          todayExpScroll.appendChild(row);
        }
      }

      heartGridEl.innerHTML = '';
      if (isCal) {
        weekSelectRow.classList.toggle('is-hidden', bindings.subView !== 'WEEK');
        if (bindings.subView === 'WEEK') {
          for (const [idx, btn] of weekButtons.entries()) {
            btn.classList.toggle('is-active', summary.selectedWeek === idx);
          }
          const weekObj = summary.weeks[summary.selectedWeek - 1] ?? summary.weeks[0];
          const cells = weekObj ? weekObj.days : [];
          calendarMetaRow.textContent = weekObj
            ? `${weekObj.labelVi} (${weekObj.rangeLabelVi}) · ${core.formatFullVnd(weekObj.totalAmount)} · ${weekObj.heartDaysCount} ♥`
            : '';
          weekdaysRow.classList.add('is-hidden');
          for (const cell of cells) {
            heartGridEl.appendChild(createHeartCellButton(cell, core, bindings.onSelectHeartDay));
          }
        } else {
          weekdaysRow.classList.remove('is-hidden');
          const cells = summary.heartCalendarDays;
          calendarMetaRow.textContent = `Tổng tháng: ${core.formatFullVnd(summary.habitStats.monthTotal)} · Chạm ngày để xem ảnh`;
          const spacers = getLeadingEmptyCells(cells[0]);
          for (let s = 0; s < spacers; s += 1) {
            const pad = document.createElement('div');
            pad.setAttribute('aria-hidden', 'true');
            heartGridEl.appendChild(pad);
          }
          for (const cell of cells) {
            heartGridEl.appendChild(createHeartCellButton(cell, core, bindings.onSelectHeartDay));
          }
        }
      }

      reviewGrid.innerHTML = '';
      const stats = summary.habitStats;
      reviewGrid.append(
        renderStatTile('Tổng chi tháng', core.formatFullVnd(stats.monthTotal)),
        renderStatTile('Số ngày ghi chép', `${stats.recordedDaysCount} ngày`),
        renderStatTile(
          'Ngày trong hạn mức',
          `${stats.withinBudgetDaysCount}/${stats.daysInMonth} ngày`
        ),
        renderStatTile(
          'Chuỗi giữ ví dài nhất',
          `${stats.longestKeepWalletStreak} ngày (hiện: ${stats.currentKeepWalletStreak})`
        )
      );

      breakdownList.innerHTML = '';
      for (const item of summary.breakdown) {
        const row = document.createElement('div');
        row.className = 'breakdown-row';
        const lbl = document.createElement('span');
        lbl.style.minWidth = '64px';
        lbl.textContent = item.labelVi;
        const track = document.createElement('div');
        track.className = 'breakdown-bar-track';
        const fill = document.createElement('div');
        fill.className = 'breakdown-bar-fill';
        fill.style.width = `${Math.min(100, Math.max(0, Math.round(item.percentage)))}%`;
        track.appendChild(fill);
        const val = document.createElement('span');
        val.style.minWidth = '68px';
        val.style.textAlign = 'right';
        val.textContent = `${core.formatCompactVnd(item.amount)} (${Math.round(item.percentage)}%)`;
        row.append(lbl, track, val);
        breakdownList.appendChild(row);
      }

      moreToggleBtn.textContent = bindings.moreOpen
        ? 'Quản lý hạn mức & Lọc ▴'
        : 'Quản lý hạn mức & Lọc ▾';
      moreToggleBtn.setAttribute('aria-expanded', bindings.moreOpen ? 'true' : 'false');
      moreBody.classList.toggle('is-hidden', !bindings.moreOpen);

      const pct = Math.round(summary.budgetUsedRatio * 100);
      budgetFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
      budgetFill.className = 'budget-progress-fill';
      if (summary.budgetStatus === 'WARN_80') budgetFill.classList.add('is-warn');
      if (summary.budgetStatus === 'OVER_100') budgetFill.classList.add('is-over');
      budgetStatusLine.textContent =
        summary.monthlyBudget > 0
          ? `${summary.budgetMessageVi} (${pct}% / ${core.formatFullVnd(summary.monthlyBudget)})`
          : summary.budgetMessageVi;

      for (const [cat, btn] of filterCatBtns.entries()) {
        btn.classList.toggle('is-active', bindings.filterCategory === cat);
      }
      filterTodayBtn.classList.toggle('is-active', bindings.filterTodayOnly);

      const filteredSum = summary.filteredExpenses.reduce((acc, e) => acc + e.amount, 0);
      filteredLine.textContent = `Đang lọc: ${summary.filteredExpenses.length} khoản · ${core.formatFullVnd(filteredSum)}`;
    }
  };
}
