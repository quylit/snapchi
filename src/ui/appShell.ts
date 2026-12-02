import type {
  ActiveView,
  BackupImportMode,
  CameraFacing,
  CaptionPosition,
  CaptureStage,
  ExpenseCategory,
  ExpenseRecord,
  MailocketCoreApi,
  MailocketUiApi,
  PaletteMode,
  SimState,
  StoreSnapshot,
  SummarySubView,
  ThemeId
} from '../types';
import { createAudioFeedback } from './audioFeedback';
import {
  type ViewfinderController,
  bakePhotoWithCaption,
  createViewfinderController,
  cropFileToSquareDataUrl
} from './photoCanvas';
import './styles.css';
import { createSummaryView } from './summaryView';

interface UiState {
  frameCount: number;
  activeView: ActiveView;
  summarySubView: SummarySubView;
  summaryMoreOpen: boolean;
  mottoEditorOpen: boolean;
  captureStage: CaptureStage;
  guideOpen: boolean;
  safariGuideOpen: boolean;
  selectedCategory: ExpenseCategory;
  filterCategory: ExpenseCategory | 'ALL';
  filterTodayOnly: boolean;
  captionPosition: CaptionPosition;
  cameraFacing: CameraFacing;
  draftImageDataUrl: string;
  feedIndex: number;
  gridPage: number;
  selectedGridExpenseId: string | null;
  isEditingExpense: boolean;
  localToastVi: string;
}

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  FOOD: 'Ăn uống',
  SHOPPING: 'Mua sắm',
  TRANSPORT: 'Đi lại',
  BUBBLE_TEA: 'Trà sữa',
  OTHER: 'Khác'
};

const THEME_OPTIONS: Array<{ id: ThemeId; key: string; label: string }> = [
  { id: 'DARK_LOCKET', key: 'THEME_DARK_LOCKET', label: 'Tối Locket' },
  { id: 'PASTEL_PINK', key: 'THEME_PASTEL_PINK', label: 'Hồng Pastel' },
  { id: 'WARM_CREAM', key: 'THEME_WARM_CREAM', label: 'Kem Ấm' },
  { id: 'MINT_FRESH', key: 'THEME_MINT_FRESH', label: 'Xanh Mint' },
  { id: 'SOFT_LAVENDER', key: 'THEME_SOFT_LAVENDER', label: 'Tím Nhạt' }
];

function formatDateTimeVi(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}`;
}

function getMonthKeyFromTimestamp(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function triggerDownload(dataUrlOrBlobUrl: string, filename: string, revoke = false): void {
  const link = document.createElement('a');
  link.href = dataUrlOrBlobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (revoke) {
    window.setTimeout(() => URL.revokeObjectURL(dataUrlOrBlobUrl), 1000);
  }
}

export function createMailocketUi(core: MailocketCoreApi): MailocketUiApi {
  const audio = createAudioFeedback();
  let viewfinder: ViewfinderController | null = null;
  let rootHost: HTMLElement | null = null;
  let unsubscribeCore: (() => void) | null = null;
  let latestSnapshot: StoreSnapshot = core.getSnapshot();

  const uiState: UiState = {
    frameCount: 0,
    activeView: 'CAPTURE',
    summarySubView: 'TODAY',
    summaryMoreOpen: false,
    mottoEditorOpen: false,
    captureStage: 'VIEWFINDER',
    guideOpen: false,
    safariGuideOpen: false,
    selectedCategory: 'FOOD',
    filterCategory: 'ALL',
    filterTodayOnly: false,
    captionPosition: 'CENTER',
    cameraFacing: 'ENVIRONMENT',
    draftImageDataUrl: '',
    feedIndex: 0,
    gridPage: 0,
    selectedGridExpenseId: null,
    isEditingExpense: false,
    localToastVi: ''
  };

  let appStageEl: HTMLElement | null = null;
  let phoneShellEl: HTMLElement | null = null;
  let lcdScreenEl: HTMLElement | null = null;
  let toastBannerEl: HTMLElement | null = null;
  let guideDockEl: HTMLElement | null = null;

  let navCaptureBtn: HTMLButtonElement | null = null;
  let navSummaryBtn: HTMLButtonElement | null = null;
  let navSettingsBtn: HTMLButtonElement | null = null;
  let guideToggleBtn: HTMLButtonElement | null = null;

  let capturePanel: HTMLElement | null = null;
  let viewfinderBox: HTMLElement | null = null;
  let composeBox: HTMLElement | null = null;
  let composeImg: HTMLImageElement | null = null;
  let composeCaptionOverlay: HTMLElement | null = null;
  let amountInput: HTMLInputElement | null = null;
  let noteInput: HTMLInputElement | null = null;
  let amountPreviewEl: HTMLElement | null = null;
  let capCenterBtn: HTMLButtonElement | null = null;
  let capBottomBtn: HTMLButtonElement | null = null;
  let ocrScanBtn: HTMLButtonElement | null = null;
  const catButtons = new Map<ExpenseCategory, HTMLButtonElement>();

  let historyPanel: HTMLElement | null = null;
  let viewFeedBtn: HTMLButtonElement | null = null;
  let viewGridBtn: HTMLButtonElement | null = null;
  let feedSection: HTMLElement | null = null;
  let feedPhotoWrap: HTMLElement | null = null;
  let feedPhotoImg: HTMLImageElement | null = null;
  let feedMetaEl: HTMLElement | null = null;
  let feedEmptyEl: HTMLElement | null = null;
  let feedCounterEl: HTMLElement | null = null;
  let feedPrevBtn: HTMLButtonElement | null = null;
  let feedNextBtn: HTMLButtonElement | null = null;

  let gridSection: HTMLElement | null = null;
  let gridMonthLabel: HTMLElement | null = null;
  let gridClearFilterBtn: HTMLButtonElement | null = null;
  let gridDateFilterBadge: HTMLElement | null = null;
  let gridContainerEl: HTMLElement | null = null;
  let gridEmptyEl: HTMLElement | null = null;
  let gridPageLabel: HTMLElement | null = null;
  let gridPagePrevBtn: HTMLButtonElement | null = null;
  let gridPageNextBtn: HTMLButtonElement | null = null;

  let historyDetailCard: HTMLElement | null = null;
  let historyDetailTitle: HTMLElement | null = null;
  let historyActionsRow: HTMLElement | null = null;
  let historyEditForm: HTMLElement | null = null;
  let editAmountInput: HTMLInputElement | null = null;
  let editNoteInput: HTMLInputElement | null = null;
  let editCatSelect: HTMLSelectElement | null = null;
  let editCapSelect: HTMLSelectElement | null = null;

  let summaryHandle: ReturnType<typeof createSummaryView> | null = null;

  let settingsPanel: HTMLElement | null = null;
  const themeButtons = new Map<ThemeId, HTMLButtonElement>();
  let bgResetBtn: HTMLButtonElement | null = null;
  let geminiStatusEl: HTMLElement | null = null;
  let mergeModeBtn: HTMLButtonElement | null = null;
  let replaceModeBtn: HTMLButtonElement | null = null;
  let safariToggleBtn: HTMLButtonElement | null = null;
  let safariStepsCard: HTMLElement | null = null;

  const getSimState = (): SimState => {
    const snap = latestSnapshot;
    const paletteMode: PaletteMode = core.getPaletteMode(snap.settings.theme);
    return {
      frameCount: uiState.frameCount,
      audio: audio.getState(),
      activeView: uiState.activeView,
      summarySubView: uiState.summarySubView,
      selectedWeek: snap.selectedWeek,
      viewedMonthKey: snap.viewedMonthKey,
      historyFilterDate: snap.historyFilterDate,
      summaryMoreOpen: uiState.summaryMoreOpen,
      captureStage: uiState.captureStage,
      theme: snap.settings.theme,
      paletteMode,
      customBgActive: Boolean(snap.settings.customBgDataUrl),
      guideOpen: uiState.guideOpen,
      expensesCount: snap.expenses.length,
      smallWinsCount: snap.smallWins.length,
      mottoVi: snap.settings.mottoVi,
      habitStats: snap.summary.habitStats,
      totals: snap.summary.totals,
      monthlyBudget: snap.settings.monthlyBudget,
      budgetStatus: snap.summary.budgetStatus,
      ocrStatus: snap.ocrStatus,
      online: snap.online,
      simTime: snap.simTime,
      selectedCategory: uiState.selectedCategory,
      filterCategory: uiState.filterCategory,
      filterTodayOnly: uiState.filterTodayOnly,
      captionPosition: uiState.captionPosition,
      cameraFacing: uiState.cameraFacing,
      lastToastVi: uiState.localToastVi || snap.lastToastVi
    };
  };

  const publishSimState = (): void => {
    window.__SIM_STATE__ = getSimState();
  };

  const setToast = (messageVi: string): void => {
    uiState.localToastVi = messageVi;
    if (toastBannerEl) {
      toastBannerEl.textContent = messageVi || 'Sẵn sàng chụp khoảnh khắc chi tiêu';
    }
    publishSimState();
  };

  const getFeedExpenses = (snap: StoreSnapshot): ExpenseRecord[] => {
    return [...snap.expenses].sort((a, b) => b.createdAt - a.createdAt);
  };

  const getGridExpenses = (snap: StoreSnapshot): ExpenseRecord[] => {
    if (snap.historyFilterDate !== null) {
      return [...core.getExpensesForDate(snap.historyFilterDate)].sort(
        (a, b) => b.createdAt - a.createdAt
      );
    }
    return snap.expenses
      .filter((item) => getMonthKeyFromTimestamp(item.createdAt) === snap.viewedMonthKey)
      .sort((a, b) => b.createdAt - a.createdAt);
  };

  const getActiveHistoryExpense = (snap: StoreSnapshot): ExpenseRecord | null => {
    if (uiState.activeView === 'HISTORY_FEED') {
      const list = getFeedExpenses(snap);
      if (list.length === 0) return null;
      const safeIdx = Math.min(Math.max(0, uiState.feedIndex), list.length - 1);
      return list[safeIdx] ?? null;
    }
    if (uiState.activeView === 'HISTORY_GRID' && uiState.selectedGridExpenseId) {
      const list = getGridExpenses(snap);
      return list.find((e) => e.id === uiState.selectedGridExpenseId) ?? null;
    }
    return null;
  };

  const updateComposePreview = (): void => {
    if (!amountInput || !noteInput || !composeCaptionOverlay || !amountPreviewEl) return;
    const rawAmt = amountInput.value;
    const parsed = core.parseAmountInput(rawAmt);
    const compactLabel = parsed.ok ? parsed.compactLabel : '';
    amountPreviewEl.textContent = parsed.ok ? `= ${parsed.fullLabel}` : 'Nhập vd: 800k';

    const noteText = noteInput.value.trim();
    composeCaptionOverlay.innerHTML = '';
    composeCaptionOverlay.classList.toggle('is-bottom', uiState.captionPosition === 'BOTTOM');

    if (!compactLabel && !noteText) return;

    const holder = document.createElement('div');
    holder.className =
      uiState.captionPosition === 'BOTTOM' ? 'caption-bottom-pill' : 'caption-center-stack';

    if (compactLabel) {
      const amtEl = document.createElement('span');
      amtEl.className = 'caption-amount';
      amtEl.textContent = compactLabel;
      holder.appendChild(amtEl);
    }
    if (noteText) {
      const noteEl = document.createElement('span');
      noteEl.className = 'caption-note';
      noteEl.textContent = noteText;
      holder.appendChild(noteEl);
    }
    composeCaptionOverlay.appendChild(holder);
  };

  const renderHistory = (snap: StoreSnapshot): void => {
    const isFeed = uiState.activeView === 'HISTORY_FEED';
    const isGrid = uiState.activeView === 'HISTORY_GRID';
    if (!isFeed && !isGrid) {
      if (gridContainerEl) gridContainerEl.innerHTML = '';
      if (historyDetailCard) historyDetailCard.classList.add('is-hidden');
      return;
    }

    viewFeedBtn?.classList.toggle('is-active', isFeed);
    viewGridBtn?.classList.toggle('is-active', isGrid);
    feedSection?.classList.toggle('is-hidden', !isFeed);
    gridSection?.classList.toggle('is-hidden', !isGrid);

    if (isFeed) {
      if (gridContainerEl) gridContainerEl.innerHTML = '';
      const list = getFeedExpenses(snap);
      if (list.length === 0) {
        feedPhotoWrap?.classList.add('is-hidden');
        feedMetaEl?.classList.add('is-hidden');
        feedEmptyEl?.classList.remove('is-hidden');
        if (feedCounterEl) feedCounterEl.textContent = '0 / 0';
        if (feedPrevBtn) feedPrevBtn.disabled = true;
        if (feedNextBtn) feedNextBtn.disabled = true;
      } else {
        uiState.feedIndex = Math.min(Math.max(0, uiState.feedIndex), list.length - 1);
        const current = list[uiState.feedIndex]!;
        feedEmptyEl?.classList.add('is-hidden');
        feedPhotoWrap?.classList.remove('is-hidden');
        feedPhotoWrap?.classList.toggle('is-compact', uiState.isEditingExpense);
        feedMetaEl?.classList.remove('is-hidden');
        if (feedPhotoImg) {
          feedPhotoImg.src = current.bakedImageDataUrl || current.imageDataUrl;
          feedPhotoImg.alt = `${current.compactAmountLabel} ${current.note}`.trim() || 'Ảnh chi tiêu';
        }
        if (feedMetaEl) {
          feedMetaEl.textContent = `${core.formatFullVnd(current.amount)} · ${CATEGORY_LABELS[current.category]} · ${formatDateTimeVi(current.createdAt)}${current.note ? ` · ${current.note}` : ''}`;
        }
        if (feedCounterEl) feedCounterEl.textContent = `${uiState.feedIndex + 1} / ${list.length}`;
        if (feedPrevBtn) feedPrevBtn.disabled = uiState.feedIndex <= 0;
        if (feedNextBtn) feedNextBtn.disabled = uiState.feedIndex >= list.length - 1;
      }
    }

    if (isGrid && gridContainerEl) {
      gridContainerEl.innerHTML = '';
      const list = getGridExpenses(snap);
      const parts = snap.viewedMonthKey.split('-');
      if (gridMonthLabel) {
        gridMonthLabel.textContent = `Tháng ${Number.parseInt(parts[1] ?? '1', 10)}/${parts[0] ?? '2026'}`;
      }

      const hasDateFilter = snap.historyFilterDate !== null;
      gridClearFilterBtn?.classList.toggle('is-hidden', !hasDateFilter);
      gridDateFilterBadge?.classList.toggle('is-hidden', !hasDateFilter);
      if (gridDateFilterBadge && snap.historyFilterDate) {
        const [, m, d] = snap.historyFilterDate.split('-');
        gridDateFilterBadge.textContent = `Ngày ${d}/${m}`;
      }

      const pageSize = 9;
      const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
      uiState.gridPage = Math.min(Math.max(0, uiState.gridPage), totalPages - 1);
      const pageItems = list.slice(uiState.gridPage * pageSize, (uiState.gridPage + 1) * pageSize);

      if (gridPageLabel) gridPageLabel.textContent = `Trang ${uiState.gridPage + 1}/${totalPages}`;
      if (gridPagePrevBtn) gridPagePrevBtn.disabled = uiState.gridPage <= 0;
      if (gridPageNextBtn) gridPageNextBtn.disabled = uiState.gridPage >= totalPages - 1;

      const activeExp = getActiveHistoryExpense(snap);
      gridContainerEl.classList.toggle('is-compact', activeExp !== null);

      if (pageItems.length === 0) {
        gridEmptyEl?.classList.remove('is-hidden');
      } else {
        gridEmptyEl?.classList.add('is-hidden');
        pageItems.forEach((item, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'grid-item-btn';
          if (item.id === uiState.selectedGridExpenseId) {
            btn.classList.add('is-selected');
          }
          btn.dataset.key = `GRID_ITEM_${idx}`;
          btn.setAttribute(
            'aria-label',
            `${core.formatFullVnd(item.amount)} ${item.note || ''}`.trim()
          );

          const img = document.createElement('img');
          img.src = item.bakedImageDataUrl || item.imageDataUrl;
          img.alt = item.note || item.compactAmountLabel;

          const badge = document.createElement('span');
          badge.className = 'grid-item-badge';
          badge.textContent = item.compactAmountLabel;

          btn.append(img, badge);
          btn.addEventListener('click', () => {
            uiState.selectedGridExpenseId = item.id;
            uiState.isEditingExpense = false;
            renderAll(latestSnapshot);
          });
          gridContainerEl?.appendChild(btn);
        });
      }
    }

    const activeExpense = getActiveHistoryExpense(snap);
    if (!historyDetailCard) return;
    if (!activeExpense) {
      historyDetailCard.classList.add('is-hidden');
      return;
    }

    historyDetailCard.classList.remove('is-hidden');
    if (historyDetailTitle) {
      historyDetailTitle.textContent = `${core.formatFullVnd(activeExpense.amount)} · ${CATEGORY_LABELS[activeExpense.category]}${activeExpense.note ? ` · ${activeExpense.note}` : ''}`;
    }
    historyActionsRow?.classList.toggle('is-hidden', uiState.isEditingExpense);
    historyEditForm?.classList.toggle('is-hidden', !uiState.isEditingExpense);
  };

  const renderAll = (snap: StoreSnapshot): void => {
    latestSnapshot = snap;
    if (!appStageEl || !phoneShellEl || !lcdScreenEl) return;

    const paletteMode = core.getPaletteMode(snap.settings.theme);
    appStageEl.dataset.theme = snap.settings.theme;
    appStageEl.dataset.paletteMode = paletteMode;
    document.documentElement.dataset.theme = snap.settings.theme;
    document.documentElement.dataset.paletteMode = paletteMode;

    phoneShellEl.classList.toggle('is-light-frame', paletteMode !== 'NIGHT');
    lcdScreenEl.dataset.paletteMode = paletteMode;
    if (snap.settings.customBgDataUrl) {
      lcdScreenEl.classList.add('has-custom-bg');
      lcdScreenEl.style.backgroundImage = `url("${snap.settings.customBgDataUrl}")`;
    } else {
      lcdScreenEl.classList.remove('has-custom-bg');
      lcdScreenEl.style.backgroundImage = '';
    }

    audio.setAlarmActive(
      snap.summary.budgetStatus === 'OVER_100' && !snap.budgetAlarmAcknowledged
    );

    if (navSummaryBtn) {
      navSummaryBtn.textContent = `Hôm nay: ${core.formatCompactVnd(snap.summary.totals.day)}`;
      navSummaryBtn.classList.toggle('is-active', uiState.activeView === 'SUMMARY');
    }
    navCaptureBtn?.classList.toggle('is-active', uiState.activeView === 'CAPTURE');
    navSettingsBtn?.classList.toggle('is-active', uiState.activeView === 'SETTINGS');
    guideToggleBtn?.classList.toggle('is-active', uiState.guideOpen);
    guideDockEl?.classList.toggle('is-hidden', !uiState.guideOpen);

    if (toastBannerEl) {
      toastBannerEl.textContent =
        uiState.localToastVi || snap.lastToastVi || 'Chụp nhanh chi tiêu mỗi ngày';
    }

    const isCapture = uiState.activeView === 'CAPTURE';
    const isHistory =
      uiState.activeView === 'HISTORY_FEED' || uiState.activeView === 'HISTORY_GRID';
    const isSummary = uiState.activeView === 'SUMMARY';
    const isSettings = uiState.activeView === 'SETTINGS';

    capturePanel?.classList.toggle('is-hidden', !isCapture);
    historyPanel?.classList.toggle('is-hidden', !isHistory);
    summaryHandle?.element.classList.toggle('is-hidden', !isSummary);
    settingsPanel?.classList.toggle('is-hidden', !isSettings);

    viewfinder?.setTheme(snap.settings.theme);
    viewfinder?.setActive(isCapture && uiState.captureStage === 'VIEWFINDER');

    if (isCapture) {
      const isVf = uiState.captureStage === 'VIEWFINDER';
      viewfinderBox?.classList.toggle('is-hidden', !isVf);
      composeBox?.classList.toggle('is-hidden', isVf);
      if (!isVf && composeImg) {
        composeImg.src = uiState.draftImageDataUrl;
        capCenterBtn?.classList.toggle('is-active', uiState.captionPosition === 'CENTER');
        capBottomBtn?.classList.toggle('is-active', uiState.captionPosition === 'BOTTOM');
        for (const [cat, btn] of catButtons.entries()) {
          btn.classList.toggle('is-active', uiState.selectedCategory === cat);
        }
        updateComposePreview();
      }
    }

    renderHistory(snap);

    if (isSummary && summaryHandle) {
      summaryHandle.sync(snap);
    }

    if (isSettings) {
      for (const [tid, btn] of themeButtons.entries()) {
        btn.classList.toggle('is-active', snap.settings.theme === tid);
      }
      if (bgResetBtn) {
        bgResetBtn.disabled = !snap.settings.customBgDataUrl;
      }
      if (geminiStatusEl) {
        geminiStatusEl.textContent = snap.settings.geminiApiKey
          ? 'Đã lưu mã Gemini trên máy (ẩn).'
          : 'Chưa gắn mã — dùng nhập tay khi ngoại tuyến.';
      }
      mergeModeBtn?.classList.toggle('is-active', snap.settings.preferBackupMode === 'MERGE');
      replaceModeBtn?.classList.toggle('is-active', snap.settings.preferBackupMode === 'REPLACE');
      safariStepsCard?.classList.toggle('is-hidden', !uiState.safariGuideOpen);
      safariToggleBtn?.classList.toggle('is-active', uiState.safariGuideOpen);
    }

    publishSimState();
  };

  const mount = (root: HTMLElement): void => {
    rootHost = root;
    root.innerHTML = '';

    const stage = document.createElement('div');
    stage.className = 'app-stage';
    appStageEl = stage;

    const shell = document.createElement('div');
    shell.className = 'phone-shell';
    phoneShellEl = shell;

    const lcd = document.createElement('main');
    lcd.className = 'lcd-screen';
    lcd.dataset.testid = 'lcd-screen';
    lcdScreenEl = lcd;

    const topBar = document.createElement('header');
    topBar.className = 'top-bar';

    const navCap = document.createElement('button');
    navCap.type = 'button';
    navCap.className = 'pill-btn';
    navCap.dataset.key = 'NAV_CAPTURE';
    navCap.textContent = '📷 MaiLocket';
    navCaptureBtn = navCap;

    const navSum = document.createElement('button');
    navSum.type = 'button';
    navSum.className = 'pill-btn';
    navSum.dataset.key = 'NAV_SUMMARY';
    navSum.textContent = 'Hôm nay: 0đ';
    navSummaryBtn = navSum;

    const topActions = document.createElement('div');
    topActions.className = 'top-bar-actions';

    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.className = 'icon-btn';
    themeBtn.dataset.key = 'THEME_CYCLE';
    themeBtn.setAttribute('aria-label', 'Đổi bảng màu nhanh');
    themeBtn.textContent = '🎨';

    const setBtn = document.createElement('button');
    setBtn.type = 'button';
    setBtn.className = 'icon-btn';
    setBtn.dataset.key = 'NAV_SETTINGS';
    setBtn.setAttribute('aria-label', 'Cài đặt');
    setBtn.textContent = '⚙';
    navSettingsBtn = setBtn;

    const guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.className = 'icon-btn';
    guideBtn.dataset.key = 'GUIDE_TOGGLE';
    guideBtn.setAttribute('aria-label', 'Mẹo hướng dẫn nhanh');
    guideBtn.textContent = '?';
    guideToggleBtn = guideBtn;

    topActions.append(themeBtn, setBtn, guideBtn);
    topBar.append(navCap, navSum, topActions);

    const toastEl = document.createElement('div');
    toastEl.className = 'toast-banner';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    toastBannerEl = toastEl;

    const capPanel = document.createElement('section');
    capPanel.className = 'view-panel';
    capPanel.setAttribute('aria-label', 'Chụp và ghi chi tiêu');
    capturePanel = capPanel;

    const vfBox = document.createElement('div');
    vfBox.className = 'view-panel';
    viewfinderBox = vfBox;

    const vfFrame = document.createElement('div');
    vfFrame.className = 'squircle-frame viewfinder-frame';

    const canvas = document.createElement('canvas');
    canvas.dataset.testid = 'camera-canvas';
    canvas.setAttribute('aria-label', 'Khung ngắm máy ảnh');
    vfFrame.appendChild(canvas);

    const shutterRow = document.createElement('div');
    shutterRow.className = 'shutter-row';

    const pickGalleryBtn = document.createElement('button');
    pickGalleryBtn.type = 'button';
    pickGalleryBtn.className = 'shutter-side-btn';
    pickGalleryBtn.dataset.key = 'PICK_GALLERY';
    pickGalleryBtn.textContent = 'Thư viện';

    const shutterBtn = document.createElement('button');
    shutterBtn.type = 'button';
    shutterBtn.className = 'shutter-btn';
    shutterBtn.dataset.key = 'SHUTTER_CAPTURE';
    shutterBtn.setAttribute('aria-label', 'Chụp ảnh chi tiêu');
    const shutterCore = document.createElement('span');
    shutterCore.className = 'shutter-btn-core';
    shutterBtn.appendChild(shutterCore);

    const flipBtn = document.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'shutter-side-btn';
    flipBtn.dataset.key = 'CAMERA_FLIP';
    flipBtn.textContent = 'Đổi cam';

    shutterRow.append(pickGalleryBtn, shutterBtn, flipBtn);

    const bottomStrip = document.createElement('div');
    bottomStrip.className = 'bottom-nav-strip';

    const swipeFeedBtn = document.createElement('button');
    swipeFeedBtn.type = 'button';
    swipeFeedBtn.className = 'pill-btn';
    swipeFeedBtn.dataset.key = 'SWIPE_FEED';
    swipeFeedBtn.textContent = '↑ Vuốt lên xem nhật ký';

    const openGridBtn = document.createElement('button');
    openGridBtn.type = 'button';
    openGridBtn.className = 'pill-btn';
    openGridBtn.dataset.key = 'OPEN_GRID';
    openGridBtn.textContent = '▦ Lưới';

    bottomStrip.append(swipeFeedBtn, openGridBtn);
    vfBox.append(vfFrame, shutterRow, bottomStrip);

    const cmpBox = document.createElement('div');
    cmpBox.className = 'view-panel is-hidden';
    composeBox = cmpBox;

    const cmpFrame = document.createElement('div');
    cmpFrame.className = 'squircle-frame compose-frame';
    const cmpImg = document.createElement('img');
    cmpImg.alt = 'Ảnh vừa chụp';
    composeImg = cmpImg;
    const cmpOverlay = document.createElement('div');
    cmpOverlay.className = 'compose-caption-overlay';
    cmpOverlay.dataset.testid = 'compose-caption-overlay';
    composeCaptionOverlay = cmpOverlay;
    cmpFrame.append(cmpImg, cmpOverlay);

    const cmpControls = document.createElement('div');
    cmpControls.className = 'compose-controls';

    const posAndOcrRow = document.createElement('div');
    posAndOcrRow.className = 'row-inline';

    const cCenterBtn = document.createElement('button');
    cCenterBtn.type = 'button';
    cCenterBtn.className = 'chip-btn is-active';
    cCenterBtn.dataset.key = 'CAPTION_POS_CENTER';
    cCenterBtn.textContent = 'Giữa ảnh';
    capCenterBtn = cCenterBtn;

    const cBottomBtn = document.createElement('button');
    cBottomBtn.type = 'button';
    cBottomBtn.className = 'chip-btn';
    cBottomBtn.dataset.key = 'CAPTION_POS_BOTTOM';
    cBottomBtn.textContent = 'Góc dưới';
    capBottomBtn = cBottomBtn;

    const ocrBtn = document.createElement('button');
    ocrBtn.type = 'button';
    ocrBtn.className = 'chip-btn';
    ocrBtn.style.marginLeft = 'auto';
    ocrBtn.dataset.key = 'OCR_SCAN';
    ocrBtn.textContent = '✨ Đọc hóa đơn';
    ocrScanBtn = ocrBtn;

    posAndOcrRow.append(cCenterBtn, cBottomBtn, ocrBtn);

    const amtRow = document.createElement('div');
    amtRow.className = 'row-inline';
    const amtInput = document.createElement('input');
    amtInput.type = 'text';
    amtInput.className = 'text-input';
    amtInput.dataset.key = 'AMOUNT_INPUT';
    amtInput.placeholder = 'Số tiền (vd: 800k, 1.2tr)';
    amtInput.setAttribute('aria-label', 'Số tiền chi tiêu');
    amountInput = amtInput;

    const amtPrev = document.createElement('span');
    amtPrev.className = 'amount-preview-tag';
    amtPrev.textContent = 'Nhập vd: 800k';
    amountPreviewEl = amtPrev;
    amtRow.append(amtInput, amtPrev);

    const ntInput = document.createElement('input');
    ntInput.type = 'text';
    ntInput.className = 'text-input';
    ntInput.dataset.key = 'NOTE_INPUT';
    ntInput.maxLength = 60;
    ntInput.placeholder = 'Ghi chú (vd: Bún bò, Trà sữa...)';
    ntInput.setAttribute('aria-label', 'Ghi chú chi tiêu');
    noteInput = ntInput;

    const catRow = document.createElement('div');
    catRow.className = 'row-wrap';
    const catDefs: Array<{ cat: ExpenseCategory; key: string; label: string }> = [
      { cat: 'FOOD', key: 'CAT_FOOD', label: 'Ăn uống' },
      { cat: 'SHOPPING', key: 'CAT_SHOPPING', label: 'Mua sắm' },
      { cat: 'TRANSPORT', key: 'CAT_TRANSPORT', label: 'Đi lại' },
      { cat: 'BUBBLE_TEA', key: 'CAT_BUBBLE_TEA', label: 'Trà sữa' },
      { cat: 'OTHER', key: 'CAT_OTHER', label: 'Khác' }
    ];
    for (const def of catDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.key = def.key;
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        uiState.selectedCategory = def.cat;
        renderAll(latestSnapshot);
      });
      catRow.appendChild(btn);
      catButtons.set(def.cat, btn);
    }

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'primary-btn';
    saveBtn.dataset.key = 'SAVE_EXPENSE';
    saveBtn.textContent = 'Lưu chi tiêu';

    const secActRow = document.createElement('div');
    secActRow.className = 'row-inline';
    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'secondary-btn';
    dlBtn.dataset.key = 'DOWNLOAD_PHOTO';
    dlBtn.textContent = 'Lưu ảnh về máy';

    const retakeBtn = document.createElement('button');
    retakeBtn.type = 'button';
    retakeBtn.className = 'secondary-btn';
    retakeBtn.dataset.key = 'RETAKE_PHOTO';
    retakeBtn.textContent = 'Chụp lại';

    secActRow.append(dlBtn, retakeBtn);
    cmpControls.append(posAndOcrRow, amtRow, ntInput, catRow, saveBtn, secActRow);
    cmpBox.append(cmpFrame, cmpControls);
    capPanel.append(vfBox, cmpBox);

    const histPanel = document.createElement('section');
    histPanel.className = 'view-panel is-hidden';
    histPanel.setAttribute('aria-label', 'Nhật ký ảnh chi tiêu');
    historyPanel = histPanel;

    const histModeBar = document.createElement('div');
    histModeBar.className = 'segmented-bar';
    const vFeedBtn = document.createElement('button');
    vFeedBtn.type = 'button';
    vFeedBtn.className = 'seg-btn';
    vFeedBtn.dataset.key = 'VIEW_MODE_FEED';
    vFeedBtn.textContent = 'Dòng thời gian';
    viewFeedBtn = vFeedBtn;

    const vGridBtn = document.createElement('button');
    vGridBtn.type = 'button';
    vGridBtn.className = 'seg-btn';
    vGridBtn.dataset.key = 'VIEW_MODE_GRID';
    vGridBtn.textContent = 'Lưới tháng';
    viewGridBtn = vGridBtn;

    histModeBar.append(vFeedBtn, vGridBtn);

    const fSec = document.createElement('div');
    fSec.className = 'settings-group';
    feedSection = fSec;

    const fPhotoWrap = document.createElement('div');
    fPhotoWrap.className = 'squircle-frame feed-photo-box';
    feedPhotoWrap = fPhotoWrap;
    const fPhotoImg = document.createElement('img');
    fPhotoImg.alt = 'Ảnh nhật ký chi tiêu';
    feedPhotoImg = fPhotoImg;
    fPhotoWrap.appendChild(fPhotoImg);

    const fMeta = document.createElement('div');
    fMeta.className = 'mini-meta';
    fMeta.style.textAlign = 'center';
    feedMetaEl = fMeta;

    const fEmpty = document.createElement('div');
    fEmpty.className = 'empty-card is-hidden';
    fEmpty.textContent = 'Chưa có ảnh chi tiêu nào. Hãy quay lại chụp tấm đầu tiên!';
    feedEmptyEl = fEmpty;

    const fNavRow = document.createElement('div');
    fNavRow.className = 'row-inline';
    const fPrev = document.createElement('button');
    fPrev.type = 'button';
    fPrev.className = 'secondary-btn';
    fPrev.dataset.key = 'FEED_PREV';
    fPrev.textContent = '↑ Ảnh mới hơn';
    feedPrevBtn = fPrev;

    const fCount = document.createElement('span');
    fCount.className = 'mini-meta';
    fCount.style.minWidth = '48px';
    fCount.style.textAlign = 'center';
    feedCounterEl = fCount;

    const fNext = document.createElement('button');
    fNext.type = 'button';
    fNext.className = 'secondary-btn';
    fNext.dataset.key = 'FEED_NEXT';
    fNext.textContent = '↓ Ảnh cũ hơn';
    feedNextBtn = fNext;

    fNavRow.append(fPrev, fCount, fNext);
    fSec.append(fPhotoWrap, fMeta, fEmpty, fNavRow);

    const gSec = document.createElement('div');
    gSec.className = 'settings-group is-hidden';
    gridSection = gSec;

    const gMonthBar = document.createElement('div');
    gMonthBar.className = 'row-inline';
    const gmPrev = document.createElement('button');
    gmPrev.type = 'button';
    gmPrev.className = 'icon-btn';
    gmPrev.dataset.key = 'HISTORY_MONTH_PREV';
    gmPrev.setAttribute('aria-label', 'Tháng trước');
    gmPrev.textContent = '‹';

    const gmLabel = document.createElement('span');
    gmLabel.className = 'mini-meta';
    gmLabel.style.flex = '1';
    gmLabel.style.textAlign = 'center';
    gridMonthLabel = gmLabel;

    const gmNext = document.createElement('button');
    gmNext.type = 'button';
    gmNext.className = 'icon-btn';
    gmNext.dataset.key = 'HISTORY_MONTH_NEXT';
    gmNext.setAttribute('aria-label', 'Tháng sau');
    gmNext.textContent = '›';

    const gBackCalBtn = document.createElement('button');
    gBackCalBtn.type = 'button';
    gBackCalBtn.className = 'chip-btn';
    gBackCalBtn.dataset.key = 'HISTORY_BACK_CALENDAR';
    gBackCalBtn.textContent = 'Về lịch ♥';

    gMonthBar.append(gmPrev, gmLabel, gmNext, gBackCalBtn);

    const gFilterBar = document.createElement('div');
    gFilterBar.className = 'row-inline';
    const gFilterBadge = document.createElement('span');
    gFilterBadge.className = 'mini-meta is-hidden';
    gridDateFilterBadge = gFilterBadge;

    const gClearBtn = document.createElement('button');
    gClearBtn.type = 'button';
    gClearBtn.className = 'chip-btn is-hidden';
    gClearBtn.dataset.key = 'HISTORY_CLEAR_DATE_FILTER';
    gClearBtn.textContent = 'Xem cả tháng';
    gridClearFilterBtn = gClearBtn;
    gFilterBar.append(gFilterBadge, gClearBtn);

    const gGrid = document.createElement('div');
    gGrid.className = 'grid-3x3';
    gridContainerEl = gGrid;

    const gEmpty = document.createElement('div');
    gEmpty.className = 'empty-card is-hidden';
    gEmpty.textContent = 'Chưa có ảnh chi tiêu nào trong mục này.';
    gridEmptyEl = gEmpty;

    const gPageRow = document.createElement('div');
    gPageRow.className = 'row-inline';
    const gpPrev = document.createElement('button');
    gpPrev.type = 'button';
    gpPrev.className = 'secondary-btn';
    gpPrev.dataset.key = 'GRID_PAGE_PREV';
    gpPrev.textContent = 'Trang trước';
    gridPagePrevBtn = gpPrev;

    const gpLabel = document.createElement('span');
    gpLabel.className = 'mini-meta';
    gpLabel.style.minWidth = '64px';
    gpLabel.style.textAlign = 'center';
    gridPageLabel = gpLabel;

    const gpNext = document.createElement('button');
    gpNext.type = 'button';
    gpNext.className = 'secondary-btn';
    gpNext.dataset.key = 'GRID_PAGE_NEXT';
    gpNext.textContent = 'Trang sau';
    gridPageNextBtn = gpNext;

    gPageRow.append(gpPrev, gpLabel, gpNext);
    gSec.append(gMonthBar, gFilterBar, gGrid, gEmpty, gPageRow);

    const hDetail = document.createElement('div');
    hDetail.className = 'surface-card is-hidden';
    historyDetailCard = hDetail;

    const hdTitle = document.createElement('div');
    hdTitle.className = 'mini-meta';
    hdTitle.style.marginBottom = '5px';
    historyDetailTitle = hdTitle;

    const hActRow = document.createElement('div');
    hActRow.className = 'row-inline';
    historyActionsRow = hActRow;

    const hEditBtn = document.createElement('button');
    hEditBtn.type = 'button';
    hEditBtn.className = 'secondary-btn';
    hEditBtn.dataset.key = 'HISTORY_EDIT';
    hEditBtn.textContent = 'Sửa';

    const hDlBtn = document.createElement('button');
    hDlBtn.type = 'button';
    hDlBtn.className = 'secondary-btn';
    hDlBtn.dataset.key = 'HISTORY_DOWNLOAD';
    hDlBtn.textContent = 'Tải ảnh';

    const hDelBtn = document.createElement('button');
    hDelBtn.type = 'button';
    hDelBtn.className = 'danger-btn';
    hDelBtn.dataset.key = 'HISTORY_DELETE';
    hDelBtn.textContent = 'Xóa';

    hActRow.append(hEditBtn, hDlBtn, hDelBtn);

    const hForm = document.createElement('div');
    hForm.className = 'settings-group is-hidden';
    historyEditForm = hForm;

    const eRow1 = document.createElement('div');
    eRow1.className = 'row-inline';
    const eAmt = document.createElement('input');
    eAmt.type = 'text';
    eAmt.className = 'text-input';
    eAmt.dataset.testid = 'edit-amount-input';
    eAmt.placeholder = 'Số tiền mới (vd: 250k)';
    eAmt.setAttribute('aria-label', 'Sửa số tiền');
    editAmountInput = eAmt;

    const eNote = document.createElement('input');
    eNote.type = 'text';
    eNote.className = 'text-input';
    eNote.dataset.testid = 'edit-note-input';
    eNote.maxLength = 60;
    eNote.placeholder = 'Sửa ghi chú';
    eNote.setAttribute('aria-label', 'Sửa ghi chú');
    editNoteInput = eNote;
    eRow1.append(eAmt, eNote);

    const eRow2 = document.createElement('div');
    eRow2.className = 'row-inline';
    const eCat = document.createElement('select');
    eCat.className = 'text-input';
    eCat.dataset.testid = 'edit-category-select';
    eCat.setAttribute('aria-label', 'Sửa nhóm chi tiêu');
    for (const [val, label] of Object.entries(CATEGORY_LABELS)) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      eCat.appendChild(opt);
    }
    editCatSelect = eCat;

    const eCap = document.createElement('select');
    eCap.className = 'text-input';
    eCap.dataset.testid = 'edit-caption-pos-select';
    eCap.setAttribute('aria-label', 'Sửa vị trí chữ');
    const optC = document.createElement('option');
    optC.value = 'CENTER';
    optC.textContent = 'Giữa ảnh';
    const optB = document.createElement('option');
    optB.value = 'BOTTOM';
    optB.textContent = 'Góc dưới';
    eCap.append(optC, optB);
    editCapSelect = eCap;
    eRow2.append(eCat, eCap);

    const eRow3 = document.createElement('div');
    eRow3.className = 'row-inline';
    const eSave = document.createElement('button');
    eSave.type = 'button';
    eSave.className = 'chip-btn is-active';
    eSave.dataset.key = 'HISTORY_EDIT_SAVE';
    eSave.textContent = 'Lưu sửa';

    const eCancel = document.createElement('button');
    eCancel.type = 'button';
    eCancel.className = 'secondary-btn';
    eCancel.dataset.key = 'HISTORY_EDIT_CANCEL';
    eCancel.textContent = 'Hủy';
    eRow3.append(eSave, eCancel);

    hForm.append(eRow1, eRow2, eRow3);
    hDetail.append(hdTitle, hActRow, hForm);
    histPanel.append(histModeBar, fSec, gSec, hDetail);

    const sumHandle = createSummaryView(core, {
      get subView() {
        return uiState.summarySubView;
      },
      get moreOpen() {
        return uiState.summaryMoreOpen;
      },
      get mottoEditorOpen() {
        return uiState.mottoEditorOpen;
      },
      get filterCategory() {
        return uiState.filterCategory;
      },
      get filterTodayOnly() {
        return uiState.filterTodayOnly;
      },
      onSubViewChange(next) {
        uiState.summarySubView = next;
        renderAll(latestSnapshot);
      },
      onToggleMore() {
        uiState.summaryMoreOpen = !uiState.summaryMoreOpen;
        renderAll(latestSnapshot);
      },
      onToggleMottoEditor(open) {
        uiState.mottoEditorOpen = open ?? !uiState.mottoEditorOpen;
        renderAll(latestSnapshot);
      },
      onSelectHeartDay(dateKey) {
        core.setHistoryFilterDate(dateKey);
        uiState.activeView = 'HISTORY_GRID';
        uiState.gridPage = 0;
        uiState.selectedGridExpenseId = null;
        uiState.isEditingExpense = false;
        renderAll(core.getSnapshot());
      },
      onFilterChange(category, todayOnly) {
        uiState.filterCategory = category;
        uiState.filterTodayOnly = todayOnly;
        core.setQueryFilters(category, todayOnly);
      },
      onSmallWinAdded() {
        audio.playBeep();
        publishSimState();
      },
      onToast(msg) {
        setToast(msg);
      }
    });
    summaryHandle = sumHandle;

    const setPanel = document.createElement('section');
    setPanel.className = 'view-panel is-hidden';
    setPanel.setAttribute('aria-label', 'Cài đặt và sao lưu');
    settingsPanel = setPanel;

    const themeCard = document.createElement('div');
    themeCard.className = 'surface-card settings-group';
    const themeHeading = document.createElement('h2');
    themeHeading.className = 'section-title';
    themeHeading.textContent = 'Bảng màu giao diện';
    const themeRow = document.createElement('div');
    themeRow.className = 'row-wrap';
    for (const opt of THEME_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.key = opt.key;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        void core.setTheme(opt.id);
      });
      themeRow.appendChild(btn);
      themeButtons.set(opt.id, btn);
    }
    themeCard.append(themeHeading, themeRow);

    const bgCard = document.createElement('div');
    bgCard.className = 'surface-card settings-group';
    const bgHeading = document.createElement('h2');
    bgHeading.className = 'section-title';
    bgHeading.textContent = 'Hình nền riêng';
    const bgRow = document.createElement('div');
    bgRow.className = 'row-inline';
    const bgUpBtn = document.createElement('button');
    bgUpBtn.type = 'button';
    bgUpBtn.className = 'secondary-btn';
    bgUpBtn.dataset.key = 'BG_UPLOAD';
    bgUpBtn.textContent = 'Chọn ảnh nền';

    const bgResBtn = document.createElement('button');
    bgResBtn.type = 'button';
    bgResBtn.className = 'secondary-btn';
    bgResBtn.dataset.key = 'BG_RESET';
    bgResBtn.textContent = 'Về nền mặc định';
    bgResetBtn = bgResBtn;
    bgRow.append(bgUpBtn, bgResBtn);
    bgCard.append(bgHeading, bgRow);

    const geminiCard = document.createElement('div');
    geminiCard.className = 'surface-card settings-group';
    const gemHeading = document.createElement('h2');
    gemHeading.className = 'section-title';
    gemHeading.textContent = 'Mã Google Gemini (Đọc hóa đơn AI)';
    const gemRow = document.createElement('div');
    gemRow.className = 'row-inline';
    const gemInput = document.createElement('input');
    gemInput.type = 'password';
    gemInput.className = 'text-input';
    gemInput.dataset.key = 'GEMINI_KEY_INPUT';
    gemInput.placeholder = 'Dán khóa API Gemini...';
    gemInput.setAttribute('aria-label', 'Mã Google Gemini');

    const gemSave = document.createElement('button');
    gemSave.type = 'button';
    gemSave.className = 'chip-btn is-active';
    gemSave.dataset.key = 'GEMINI_KEY_SAVE';
    gemSave.textContent = 'Lưu mã';

    const gemClear = document.createElement('button');
    gemClear.type = 'button';
    gemClear.className = 'chip-btn';
    gemClear.dataset.key = 'GEMINI_KEY_CLEAR';
    gemClear.textContent = 'Xóa mã';

    gemRow.append(gemInput, gemSave, gemClear);
    const gemStatus = document.createElement('div');
    gemStatus.className = 'mini-meta';
    geminiStatusEl = gemStatus;
    geminiCard.append(gemHeading, gemRow, gemStatus);

    const backupCard = document.createElement('div');
    backupCard.className = 'surface-card settings-group';
    const bkpHeading = document.createElement('h2');
    bkpHeading.className = 'section-title';
    bkpHeading.textContent = 'Sao lưu & Khôi phục 1 chạm';

    const expBtn = document.createElement('button');
    expBtn.type = 'button';
    expBtn.className = 'primary-btn';
    expBtn.dataset.key = 'BACKUP_EXPORT_JSON';
    expBtn.textContent = 'Xuất sao lưu (.json)';

    const modeRow = document.createElement('div');
    modeRow.className = 'row-inline';
    const mMerge = document.createElement('button');
    mMerge.type = 'button';
    mMerge.className = 'secondary-btn';
    mMerge.dataset.key = 'BACKUP_IMPORT_MODE_MERGE';
    mMerge.textContent = 'Gộp thêm';
    mergeModeBtn = mMerge;

    const mReplace = document.createElement('button');
    mReplace.type = 'button';
    mReplace.className = 'secondary-btn';
    mReplace.dataset.key = 'BACKUP_IMPORT_MODE_REPLACE';
    mReplace.textContent = 'Thay thế toàn bộ';
    replaceModeBtn = mReplace;
    modeRow.append(mMerge, mReplace);

    const impBtn = document.createElement('button');
    impBtn.type = 'button';
    impBtn.className = 'secondary-btn';
    impBtn.dataset.key = 'BACKUP_IMPORT_JSON';
    impBtn.textContent = 'Khôi phục từ file (.json)';

    backupCard.append(bkpHeading, expBtn, modeRow, impBtn);

    const safCard = document.createElement('div');
    safCard.className = 'surface-card settings-group';
    const safBtn = document.createElement('button');
    safBtn.type = 'button';
    safBtn.className = 'secondary-btn';
    safBtn.dataset.key = 'SAFARI_GUIDE_TOGGLE';
    safBtn.textContent = 'Cách cài ra màn hình chính iPhone';
    safariToggleBtn = safBtn;

    const safSteps = document.createElement('div');
    safSteps.className = 'is-hidden';
    safariStepsCard = safSteps;
    const safOl = document.createElement('ol');
    safOl.className = 'safari-steps';
    for (const stepText of [
      'Mở tệp MaiLocket trong Safari trên iPhone.',
      'Chạm nút Chia sẻ (ô vuông có mũi tên hướng lên).',
      'Chọn "Thêm vào MH chính" rồi bấm "Thêm".'
    ]) {
      const li = document.createElement('li');
      li.textContent = stepText;
      safOl.appendChild(li);
    }
    safSteps.appendChild(safOl);
    safCard.append(safBtn, safSteps);

    setPanel.append(themeCard, bgCard, geminiCard, backupCard, safCard);

    const gFileInput = document.createElement('input');
    gFileInput.type = 'file';
    gFileInput.hidden = true;
    gFileInput.accept = 'image/*';
    gFileInput.dataset.testid = 'gallery-file-input';

    const bFileInput = document.createElement('input');
    bFileInput.type = 'file';
    bFileInput.hidden = true;
    bFileInput.accept = 'image/*';
    bFileInput.dataset.testid = 'bg-file-input';

    const kFileInput = document.createElement('input');
    kFileInput.type = 'file';
    kFileInput.hidden = true;
    kFileInput.accept = '.json,application/json';
    kFileInput.dataset.testid = 'backup-file-input';

    lcd.append(
      topBar,
      toastEl,
      capPanel,
      histPanel,
      sumHandle.element,
      setPanel,
      gFileInput,
      bFileInput,
      kFileInput
    );
    shell.appendChild(lcd);

    const guide = document.createElement('aside');
    guide.className = 'guide-dock is-hidden';
    guide.setAttribute('aria-label', 'Hướng dẫn nhanh MaiLocket');
    const guideTitle = document.createElement('h2');
    guideTitle.textContent = 'Hướng dẫn nhanh MaiLocket';
    const guideUl = document.createElement('ul');
    for (const tip of [
      'Gõ tiền siêu nhanh: 800k → 800.000 đ, 45.5k → 45.500 đ, 1.2tr → 1.200.000 đ.',
      'Chạm nút chụp tròn lớn để lưu khoảnh khắc chi tiêu; chọn chữ Giữa ảnh hoặc Góc dưới.',
      'Mở Tổng kết để xem 4 góc nhìn Hôm nay · Tuần · Tháng · Nhìn lại và chạm từng ngày ♥ để xem ảnh ngày đó.',
      'Tất cả dữ liệu & ảnh nằm trên máy bạn (IndexedDB), không cần mạng vẫn dùng và xuất sao lưu .json mượt mà.'
    ]) {
      const li = document.createElement('li');
      li.textContent = tip;
      guideUl.appendChild(li);
    }
    guide.append(guideTitle, guideUl);
    guideDockEl = guide;

    stage.append(shell, guide);
    root.appendChild(stage);

    viewfinder = createViewfinderController(canvas);

    navCap.addEventListener('click', () => {
      uiState.activeView = 'CAPTURE';
      uiState.captureStage = 'VIEWFINDER';
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    navSum.addEventListener('click', () => {
      uiState.activeView = 'SUMMARY';
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    themeBtn.addEventListener('click', () => {
      void core.cycleTheme();
    });

    setBtn.addEventListener('click', () => {
      uiState.activeView = 'SETTINGS';
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    guideBtn.addEventListener('click', () => {
      uiState.guideOpen = !uiState.guideOpen;
      renderAll(latestSnapshot);
    });

    pickGalleryBtn.addEventListener('click', () => gFileInput.click());
    gFileInput.addEventListener('change', () => {
      const file = gFileInput.files?.[0];
      gFileInput.value = '';
      if (!file) return;
      void cropFileToSquareDataUrl(file)
        .then((squareUrl) => {
          uiState.draftImageDataUrl = squareUrl;
          uiState.captureStage = 'COMPOSE';
          renderAll(latestSnapshot);
          setToast('Đã chọn ảnh từ thư viện.');
        })
        .catch(() => setToast('Không thể đọc ảnh đã chọn.'));
    });

    shutterBtn.addEventListener('click', () => {
      if (!viewfinder) return;
      uiState.draftImageDataUrl = viewfinder.captureCleanSquare();
      uiState.captureStage = 'COMPOSE';
      audio.playBeep();
      renderAll(latestSnapshot);
      setToast('Đã chụp ảnh, nhập số tiền và ghi chú.');
    });

    flipBtn.addEventListener('click', () => {
      uiState.cameraFacing = uiState.cameraFacing === 'ENVIRONMENT' ? 'USER' : 'ENVIRONMENT';
      viewfinder?.setFacing(uiState.cameraFacing);
      renderAll(latestSnapshot);
    });

    swipeFeedBtn.addEventListener('click', () => {
      uiState.activeView = 'HISTORY_FEED';
      uiState.feedIndex = 0;
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    openGridBtn.addEventListener('click', () => {
      uiState.activeView = 'HISTORY_GRID';
      uiState.gridPage = 0;
      uiState.selectedGridExpenseId = null;
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    amtInput.addEventListener('input', updateComposePreview);
    ntInput.addEventListener('input', updateComposePreview);

    cCenterBtn.addEventListener('click', () => {
      uiState.captionPosition = 'CENTER';
      renderAll(latestSnapshot);
    });

    cBottomBtn.addEventListener('click', () => {
      uiState.captionPosition = 'BOTTOM';
      renderAll(latestSnapshot);
    });

    ocrBtn.addEventListener('click', () => {
      if (!uiState.draftImageDataUrl || !ocrScanBtn) return;
      const endpointParam = new URLSearchParams(window.location.search).get('ocrEndpoint');
      ocrScanBtn.disabled = true;
      ocrScanBtn.textContent = 'Đang đọc...';
      void core
        .scanReceipt(uiState.draftImageDataUrl, {
          ocrEndpoint: endpointParam,
          timeoutMs: 1200
        })
        .then((outcome) => {
          if (outcome.ok) {
            amtInput.value = core.formatCompactVnd(outcome.data.amount);
            ntInput.value = outcome.data.note;
            uiState.selectedCategory = outcome.data.category;
            renderAll(latestSnapshot);
            setToast('Đã đọc hóa đơn tự động.');
          } else {
            setToast(outcome.messageVi);
          }
        })
        .finally(() => {
          if (ocrScanBtn) {
            ocrScanBtn.disabled = false;
            ocrScanBtn.textContent = '✨ Đọc hóa đơn';
          }
        });
    });

    saveBtn.addEventListener('click', () => {
      const parsed = core.parseAmountInput(amtInput.value);
      if (!parsed.ok) {
        setToast(parsed.error);
        return;
      }
      const noteClean = ntInput.value.trim();
      const imageClean = uiState.draftImageDataUrl;
      void bakePhotoWithCaption(imageClean, parsed.compactLabel, noteClean, uiState.captionPosition)
        .then((baked) =>
          core.addExpense({
            amount: parsed.amount,
            compactAmountLabel: parsed.compactLabel,
            note: noteClean,
            category: uiState.selectedCategory,
            captionPosition: uiState.captionPosition,
            imageDataUrl: imageClean,
            bakedImageDataUrl: baked,
            createdAt: latestSnapshot.simTime
          })
        )
        .then(() => {
          audio.playBeep();
          amtInput.value = '';
          ntInput.value = '';
          uiState.captureStage = 'VIEWFINDER';
          uiState.activeView = 'CAPTURE';
          renderAll(core.getSnapshot());
          setToast(`Đã lưu ${parsed.fullLabel}.`);
        });
    });

    dlBtn.addEventListener('click', () => {
      const parsed = core.parseAmountInput(amtInput.value);
      const compact = parsed.ok ? parsed.compactLabel : '';
      const noteClean = ntInput.value.trim();
      void bakePhotoWithCaption(
        uiState.draftImageDataUrl,
        compact,
        noteClean,
        uiState.captionPosition
      ).then((baked) => {
        triggerDownload(baked, `mailocket-${Date.now()}.jpg`);
        setToast('Đã tải ảnh ghép chữ về máy.');
      });
    });

    retakeBtn.addEventListener('click', () => {
      amtInput.value = '';
      ntInput.value = '';
      uiState.captureStage = 'VIEWFINDER';
      renderAll(latestSnapshot);
    });

    vFeedBtn.addEventListener('click', () => {
      uiState.activeView = 'HISTORY_FEED';
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    vGridBtn.addEventListener('click', () => {
      uiState.activeView = 'HISTORY_GRID';
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    fPrev.addEventListener('click', () => {
      if (uiState.feedIndex > 0) {
        uiState.feedIndex -= 1;
        uiState.isEditingExpense = false;
        renderAll(latestSnapshot);
      }
    });

    fNext.addEventListener('click', () => {
      const len = getFeedExpenses(latestSnapshot).length;
      if (uiState.feedIndex < len - 1) {
        uiState.feedIndex += 1;
        uiState.isEditingExpense = false;
        renderAll(latestSnapshot);
      }
    });

    gmPrev.addEventListener('click', () => {
      core.shiftViewedMonth(-1);
      uiState.gridPage = 0;
      uiState.selectedGridExpenseId = null;
      uiState.isEditingExpense = false;
      renderAll(core.getSnapshot());
    });

    gmNext.addEventListener('click', () => {
      core.shiftViewedMonth(1);
      uiState.gridPage = 0;
      uiState.selectedGridExpenseId = null;
      uiState.isEditingExpense = false;
      renderAll(core.getSnapshot());
    });

    gClearBtn.addEventListener('click', () => {
      core.setHistoryFilterDate(null);
      uiState.gridPage = 0;
      uiState.selectedGridExpenseId = null;
      renderAll(core.getSnapshot());
    });

    gBackCalBtn.addEventListener('click', () => {
      uiState.activeView = 'SUMMARY';
      if (uiState.summarySubView !== 'WEEK' && uiState.summarySubView !== 'MONTH') {
        uiState.summarySubView = 'MONTH';
      }
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    gpPrev.addEventListener('click', () => {
      if (uiState.gridPage > 0) {
        uiState.gridPage -= 1;
        renderAll(latestSnapshot);
      }
    });

    gpNext.addEventListener('click', () => {
      uiState.gridPage += 1;
      renderAll(latestSnapshot);
    });

    hEditBtn.addEventListener('click', () => {
      const target = getActiveHistoryExpense(latestSnapshot);
      if (!target || !editAmountInput || !editNoteInput || !editCatSelect || !editCapSelect) return;
      editAmountInput.value = target.compactAmountLabel;
      editNoteInput.value = target.note;
      editCatSelect.value = target.category;
      editCapSelect.value = target.captionPosition;
      uiState.isEditingExpense = true;
      renderAll(latestSnapshot);
    });

    eSave.addEventListener('click', () => {
      const target = getActiveHistoryExpense(latestSnapshot);
      if (!target || !editAmountInput || !editNoteInput || !editCatSelect || !editCapSelect) return;
      const parsed = core.parseAmountInput(editAmountInput.value);
      if (!parsed.ok) {
        setToast(parsed.error);
        return;
      }
      const nextNote = editNoteInput.value.trim();
      const nextCat = editCatSelect.value as ExpenseCategory;
      const nextPos = editCapSelect.value as CaptionPosition;
      void bakePhotoWithCaption(target.imageDataUrl, parsed.compactLabel, nextNote, nextPos)
        .then((baked) =>
          core.updateExpense(target.id, {
            amount: parsed.amount,
            compactAmountLabel: parsed.compactLabel,
            note: nextNote,
            category: nextCat,
            captionPosition: nextPos,
            bakedImageDataUrl: baked
          })
        )
        .then(() => {
          uiState.isEditingExpense = false;
          renderAll(core.getSnapshot());
          setToast(`Đã cập nhật ${parsed.fullLabel}.`);
        });
    });

    eCancel.addEventListener('click', () => {
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    hDlBtn.addEventListener('click', () => {
      const target = getActiveHistoryExpense(latestSnapshot);
      if (!target) return;
      triggerDownload(
        target.bakedImageDataUrl || target.imageDataUrl,
        `mailocket-${target.id}.jpg`
      );
      setToast('Đã tải ảnh chi tiêu.');
    });

    hDelBtn.addEventListener('click', () => {
      const target = getActiveHistoryExpense(latestSnapshot);
      if (!target) return;
      void core.deleteExpense(target.id).then(() => {
        uiState.selectedGridExpenseId = null;
        uiState.isEditingExpense = false;
        renderAll(core.getSnapshot());
        setToast('Đã xóa khoản chi tiêu.');
      });
    });

    bgUpBtn.addEventListener('click', () => bFileInput.click());
    bFileInput.addEventListener('change', () => {
      const file = bFileInput.files?.[0];
      bFileInput.value = '';
      if (!file) return;
      void cropFileToSquareDataUrl(file).then((bgUrl) => {
        void core.setCustomBackground(bgUrl).then(() => {
          setToast('Đã cập nhật hình nền riêng.');
        });
      });
    });

    bgResBtn.addEventListener('click', () => {
      void core.setCustomBackground(null).then(() => {
        setToast('Đã khôi phục hình nền mặc định.');
      });
    });

    gemSave.addEventListener('click', () => {
      const val = gemInput.value.trim();
      void core.setGeminiApiKey(val).then(() => {
        gemInput.value = '';
        setToast('Đã lưu mã Google Gemini trên máy.');
      });
    });

    gemClear.addEventListener('click', () => {
      void core.setGeminiApiKey('').then(() => {
        gemInput.value = '';
        setToast('Đã xóa mã Google Gemini.');
      });
    });

    expBtn.addEventListener('click', () => {
      const jsonStr = core.exportBackupJson();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const blobUrl = URL.createObjectURL(blob);
      const dayTag = new Date(latestSnapshot.simTime).toISOString().slice(0, 10);
      triggerDownload(blobUrl, `mailocket-backup-${dayTag}.json`, true);
      setToast('Đã xuất tệp sao lưu .json.');
    });

    mMerge.addEventListener('click', () => {
      void core.setPreferBackupMode('MERGE');
    });

    mReplace.addEventListener('click', () => {
      void core.setPreferBackupMode('REPLACE');
    });

    impBtn.addEventListener('click', () => kFileInput.click());
    kFileInput.addEventListener('change', () => {
      const file = kFileInput.files?.[0];
      kFileInput.value = '';
      if (!file) return;
      const mode: BackupImportMode = latestSnapshot.settings.preferBackupMode;
      void file.text().then((raw) =>
        core.importBackupJson(raw, mode).then((res) => {
          if (res.importedCount > 0 || res.totalCount >= 0) {
            setToast(`Đã khôi phục ${res.importedCount} khoản (tổng ${res.totalCount}).`);
          }
        })
      );
    });

    safBtn.addEventListener('click', () => {
      uiState.safariGuideOpen = !uiState.safariGuideOpen;
      renderAll(latestSnapshot);
    });

    unsubscribeCore = core.subscribe((snap) => {
      renderAll(snap);
    });

    renderAll(core.getSnapshot());
  };

  return {
    mount,
    syncFromCore(snapshot: StoreSnapshot): void {
      renderAll(snapshot);
    },
    advanceVisualFrame(deltaSeconds: number): void {
      uiState.frameCount += 1;
      viewfinder?.advance(deltaSeconds);
      publishSimState();
    },
    getSimState,
    destroy(): void {
      if (unsubscribeCore) {
        unsubscribeCore();
        unsubscribeCore = null;
      }
      viewfinder?.destroy();
      viewfinder = null;
      audio.destroy();
      if (rootHost) {
        rootHost.innerHTML = '';
        rootHost = null;
      }
    }
  };
}
