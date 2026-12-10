import {
  CATEGORY_ICON_SYMBOLS,
  SPENDING_MARKER_SYMBOLS,
  getAmountPlaceholder,
  getUiText
} from '../core/i18n';
import {
  TRIAL_MAX_EXPENSES,
  activateLicenseKey,
  canExportBackup,
  canSaveMoreExpenses,
  getLicenseState,
} from '../core/license';
import {
  isInAppBrowser,
  isIosWeb,
  isNativeAndroid,
  isStandalonePwa,
  registerAndroidBackHandler,
  saveOrShareImage,
  saveOrShareTextFile,
} from '../core/nativeBridge';
import { parseDualApiKeys } from '../core/ocrClient';
import type {
  ActiveView,
  AppLanguage,
  BackupImportMode,
  CameraFacing,
  CaptionPosition,
  CaptureStage,
  CategoryIconId,
  ExpenseCategory,
  ExpenseRecord,
  MailocketCoreApi,
  MailocketUiApi,
  PaletteMode,
  SettingsSubTab,
  SimState,
  SpendingMarkerId,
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

const SUPPORT_ZALO_PHONE = '0981641951';
const SUPPORT_ZALO_URL = ['https:/', 'zalo.me', SUPPORT_ZALO_PHONE].join('/');
const SUPPORT_MESSENGER_URL = ['https:/', 'www.facebook.com', 'quyetchienquyetthangk63', ''].join('/');
const SUPPORT_HOME_URL = ['https:/', 'gstore-ai.netlify.app'].join('/');

interface WallpaperPreset {
  id: string;
  labelVi: string;
  labelEn: string;
  swatch: string;
  dataUrl: string | null;
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'DEFAULT',
    labelVi: 'Nền mặc định',
    labelEn: 'Default backdrop',
    swatch: 'linear-gradient(135deg, #272a30 0%, #4b505c 100%)',
    dataUrl: null
  },
  {
    id: 'NIGHT_BOKEH',
    labelVi: 'Đêm lấp lánh',
    labelEn: 'Starry night',
    swatch: 'linear-gradient(135deg, #1b1530 0%, #5b2d6f 60%, #ffb84d 100%)',
    dataUrl: svgToDataUrl(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 760"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#141126"/><stop offset="55%" stop-color="#291a3d"/><stop offset="100%" stop-color="#181224"/></linearGradient></defs><rect width="400" height="760" fill="url(#g)"/><circle cx="72" cy="140" r="68" fill="#ff7eb3" fill-opacity="0.22"/><circle cx="335" cy="240" r="90" fill="#ffd166" fill-opacity="0.18"/><circle cx="95" cy="540" r="95" fill="#9b5de5" fill-opacity="0.24"/><circle cx="320" cy="620" r="76" fill="#ff8fab" fill-opacity="0.2"/><circle cx="195" cy="430" r="34" fill="#ffe6a7" fill-opacity="0.25"/><circle cx="62" cy="360" r="14" fill="#ffffff" fill-opacity="0.35"/><circle cx="310" cy="480" r="10" fill="#ffe082" fill-opacity="0.5"/><circle cx="245" cy="120" r="8" fill="#ffffff" fill-opacity="0.4"/></svg>'
    )
  },
  {
    id: 'CLOUD_PINK',
    labelVi: 'Mây hồng pastel',
    labelEn: 'Pastel clouds',
    swatch: 'linear-gradient(135deg, #ffd6e7 0%, #ff9ec2 100%)',
    dataUrl: svgToDataUrl(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 760"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffeaf2"/><stop offset="55%" stop-color="#ffd5e5"/><stop offset="100%" stop-color="#f7d6f5"/></linearGradient></defs><rect width="400" height="760" fill="url(#g)"/><circle cx="80" cy="180" r="78" fill="#ffffff" fill-opacity="0.55"/><circle cx="150" cy="195" r="56" fill="#ffffff" fill-opacity="0.5"/><circle cx="320" cy="460" r="86" fill="#ffffff" fill-opacity="0.52"/><circle cx="245" cy="480" r="58" fill="#ffffff" fill-opacity="0.46"/><circle cx="90" cy="640" r="88" fill="#ffffff" fill-opacity="0.5"/><circle cx="325" cy="150" r="12" fill="#e14b80" fill-opacity="0.26"/><circle cx="66" cy="440" r="10" fill="#e14b80" fill-opacity="0.22"/><circle cx="290" cy="645" r="14" fill="#a855f7" fill-opacity="0.2"/></svg>'
    )
  },
  {
    id: 'WARM_BLOOM',
    labelVi: 'Kem hoa nhí',
    labelEn: 'Warm blossom',
    swatch: 'linear-gradient(135deg, #fbf0d9 0%, #f5c98f 100%)',
    dataUrl: svgToDataUrl(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 760"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fdf7ea"/><stop offset="100%" stop-color="#f6e3c2"/></linearGradient></defs><rect width="400" height="760" fill="url(#g)"/><circle cx="330" cy="130" r="84" fill="#f5b971" fill-opacity="0.24"/><circle cx="75" cy="520" r="96" fill="#f4a261" fill-opacity="0.2"/><circle cx="310" cy="640" r="72" fill="#e9c46a" fill-opacity="0.26"/><circle cx="110" cy="210" r="18" fill="#ffffff" fill-opacity="0.6"/><circle cx="295" cy="420" r="22" fill="#ffffff" fill-opacity="0.55"/><circle cx="195" cy="600" r="14" fill="#e76f51" fill-opacity="0.18"/></svg>'
    )
  },
  {
    id: 'MINT_BREEZE',
    labelVi: 'Xanh bạc hà',
    labelEn: 'Mint breeze',
    swatch: 'linear-gradient(135deg, #d7f5e8 0%, #7fd3b5 100%)',
    dataUrl: svgToDataUrl(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 760"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#eafaf3"/><stop offset="100%" stop-color="#c9efe0"/></linearGradient></defs><rect width="400" height="760" fill="url(#g)"/><path d="M0 490 Q110 430 220 490 T400 475 L400 760 L0 760 Z" fill="#ffffff" fill-opacity="0.45"/><path d="M0 590 Q130 535 260 595 T400 580 L400 760 L0 760 Z" fill="#9de0c5" fill-opacity="0.3"/><circle cx="88" cy="160" r="56" fill="#ffffff" fill-opacity="0.5"/><circle cx="325" cy="285" r="44" fill="#81d8b8" fill-opacity="0.28"/><circle cx="290" cy="130" r="16" fill="#ffffff" fill-opacity="0.65"/></svg>'
    )
  }
];

interface UiState {
  frameCount: number;
  activeView: ActiveView;
  summarySubView: SummarySubView;
  settingsSubTab: SettingsSubTab;
  redDayMarkMode: boolean;
  editingCategoryId: ExpenseCategory;
  pendingAddIconId: CategoryIconId;
  categoryIconTarget: 'EDIT' | 'ADD';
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

const THEME_SPECS: ReadonlyArray<{ id: ThemeId; key: string }> = [
  { id: 'DARK_LOCKET', key: 'THEME_DARK_LOCKET' },
  { id: 'PASTEL_PINK', key: 'THEME_PASTEL_PINK' },
  { id: 'WARM_CREAM', key: 'THEME_WARM_CREAM' },
  { id: 'MINT_FRESH', key: 'THEME_MINT_FRESH' },
  { id: 'SOFT_LAVENDER', key: 'THEME_SOFT_LAVENDER' }
];

const MARKER_SPECS: ReadonlyArray<{ id: SpendingMarkerId; key: string }> = [
  { id: 'DOT', key: 'MARKER_DOT' },
  { id: 'STAR', key: 'MARKER_STAR' },
  { id: 'FLOWER', key: 'MARKER_FLOWER' },
  { id: 'SPARKLE', key: 'MARKER_SPARKLE' },
  { id: 'BOW', key: 'MARKER_BOW' }
];

const CATEGORY_ICON_SPECS: ReadonlyArray<{ id: CategoryIconId; key: string }> = [
  { id: 'FOOD_BOWL', key: 'CAT_ICON_PICK_FOOD_BOWL' },
  { id: 'MILK_TEA', key: 'CAT_ICON_PICK_MILK_TEA' },
  { id: 'SHOPPING_BAG', key: 'CAT_ICON_PICK_SHOPPING_BAG' },
  { id: 'SCOOTER', key: 'CAT_ICON_PICK_SCOOTER' },
  { id: 'COFFEE', key: 'CAT_ICON_PICK_COFFEE' },
  { id: 'BOOK', key: 'CAT_ICON_PICK_BOOK' },
  { id: 'COSMETIC', key: 'CAT_ICON_PICK_COSMETIC' },
  { id: 'GIFT', key: 'CAT_ICON_PICK_GIFT' },
  { id: 'PASTEL_DOT', key: 'CAT_ICON_PICK_PASTEL_DOT' },
  { id: 'STAR', key: 'CAT_ICON_PICK_STAR' },
  { id: 'MINI_HEART', key: 'CAT_ICON_PICK_MINI_HEART' },
  { id: 'FLOWER', key: 'CAT_ICON_PICK_FLOWER' }
];

function formatDateTimeShort(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}`;
}

function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function createMailocketUi(core: MailocketCoreApi): MailocketUiApi {
  const audio = createAudioFeedback();
  let viewfinder: ViewfinderController | null = null;
  let rootHost: HTMLElement | null = null;
  let unsubscribeCore: (() => void) | null = null;
  let unregisterBack: (() => void) | null = null;
  let latestSnapshot: StoreSnapshot = core.getSnapshot();

  const initialCatId = latestSnapshot.settings.categories[0]?.id ?? 'FOOD';

  const uiState: UiState = {
    frameCount: 0,
    activeView: 'CAPTURE',
    summarySubView: 'TODAY',
    settingsSubTab: 'DISPLAY',
    redDayMarkMode: false,
    editingCategoryId: initialCatId,
    pendingAddIconId: 'STAR',
    categoryIconTarget: 'EDIT',
    summaryMoreOpen: false,
    mottoEditorOpen: false,
    captureStage: 'VIEWFINDER',
    guideOpen: false,
    safariGuideOpen: false,
    selectedCategory: initialCatId,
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
  let guideTitleEl: HTMLElement | null = null;
  let guideListEl: HTMLUListElement | null = null;

  let navCaptureBtn: HTMLButtonElement | null = null;
  let navSummaryBtn: HTMLButtonElement | null = null;
  let themeCycleBtn: HTMLButtonElement | null = null;
  let navSettingsBtn: HTMLButtonElement | null = null;
  let guideToggleBtn: HTMLButtonElement | null = null;

  let capturePanel: HTMLElement | null = null;
  let viewfinderBox: HTMLElement | null = null;
  let pickGalleryBtnEl: HTMLButtonElement | null = null;
  let shutterBtnEl: HTMLButtonElement | null = null;
  let flipBtnEl: HTMLButtonElement | null = null;
  let swipeFeedBtnEl: HTMLButtonElement | null = null;
  let openGridBtnEl: HTMLButtonElement | null = null;
  let vfDeckTitleEl: HTMLElement | null = null;
  let vfDeckMottoEl: HTMLElement | null = null;
  let vfRecentStripEl: HTMLElement | null = null;
  let vfBgLabelEl: HTMLElement | null = null;
  let vfBgSwatchRowEl: HTMLElement | null = null;
  let vfBgPhotoBtnEl: HTMLButtonElement | null = null;
  let bgFileInputEl: HTMLInputElement | null = null;

  let composeBox: HTMLElement | null = null;
  let composeImg: HTMLImageElement | null = null;
  let composeCaptionOverlay: HTMLElement | null = null;
  let amountInput: HTMLInputElement | null = null;
  let noteInput: HTMLInputElement | null = null;
  let amountPreviewEl: HTMLElement | null = null;
  let capCenterBtn: HTMLButtonElement | null = null;
  let capBottomBtn: HTMLButtonElement | null = null;
  let ocrScanBtn: HTMLButtonElement | null = null;
  let composeCatRow: HTMLElement | null = null;
  let saveExpenseBtn: HTMLButtonElement | null = null;
  let downloadPhotoBtn: HTMLButtonElement | null = null;
  let sharePhotoBtnEl: HTMLButtonElement | null = null;
  let retakePhotoBtn: HTMLButtonElement | null = null;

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
  let gridMonthPrevBtn: HTMLButtonElement | null = null;
  let gridMonthNextBtn: HTMLButtonElement | null = null;
  let gridBackCalBtnEl: HTMLButtonElement | null = null;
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
  let histEditBtnEl: HTMLButtonElement | null = null;
  let histDownloadBtnEl: HTMLButtonElement | null = null;
  let histDeleteBtnEl: HTMLButtonElement | null = null;
  let historyEditForm: HTMLElement | null = null;
  let editAmountInput: HTMLInputElement | null = null;
  let editNoteInput: HTMLInputElement | null = null;
  let editCatSelect: HTMLSelectElement | null = null;
  let editCapSelect: HTMLSelectElement | null = null;
  let editCapCenterOpt: HTMLOptionElement | null = null;
  let editCapBottomOpt: HTMLOptionElement | null = null;
  let histEditSaveBtnEl: HTMLButtonElement | null = null;
  let histEditCancelBtnEl: HTMLButtonElement | null = null;

  let summaryHandle: ReturnType<typeof createSummaryView> | null = null;

  let settingsPanel: HTMLElement | null = null;
  const settingsTabButtons = new Map<SettingsSubTab, HTMLButtonElement>();
  const settingsTabPanes = new Map<SettingsSubTab, HTMLElement>();

  let setLangHeading: HTMLElement | null = null;
  let langViBtn: HTMLButtonElement | null = null;
  let langEnBtn: HTMLButtonElement | null = null;
  let setThemeHeading: HTMLElement | null = null;
  const themeButtons = new Map<ThemeId, HTMLButtonElement>();
  let setBgHeading: HTMLElement | null = null;
  let bgUploadBtn: HTMLButtonElement | null = null;
  let bgResetBtn: HTMLButtonElement | null = null;
  let setCycleHeading: HTMLElement | null = null;
  let settingsCycleInput: HTMLInputElement | null = null;
  let settingsCycleSaveBtn: HTMLButtonElement | null = null;
  let setMarkerHeading: HTMLElement | null = null;
  const markerButtons = new Map<SpendingMarkerId, HTMLButtonElement>();

  let setCatHeading: HTMLElement | null = null;
  let catTargetRow: HTMLElement | null = null;
  let catEditNameInput: HTMLInputElement | null = null;
  let catEditSaveBtn: HTMLButtonElement | null = null;
  let catDeleteBtn: HTMLButtonElement | null = null;
  let setCatIconHeading: HTMLElement | null = null;
  const catIconButtons = new Map<CategoryIconId, HTMLButtonElement>();
  let catAddNameInput: HTMLInputElement | null = null;
  let catAddSubmitBtn: HTMLButtonElement | null = null;
  let catResetBtn: HTMLButtonElement | null = null;

  let setAiHeading: HTMLElement | null = null;
  let geminiKeyInput: HTMLInputElement | null = null;
  let geminiSaveBtn: HTMLButtonElement | null = null;
  let geminiClearBtn: HTMLButtonElement | null = null;
  let geminiStatusEl: HTMLElement | null = null;
  let setBackupHeading: HTMLElement | null = null;
  let backupExportBtn: HTMLButtonElement | null = null;
  let shareBackupBtnEl: HTMLButtonElement | null = null;
  let backupModeHintEl: HTMLElement | null = null;
  let mergeModeBtn: HTMLButtonElement | null = null;
  let replaceModeBtn: HTMLButtonElement | null = null;
  let backupImportBtn: HTMLButtonElement | null = null;
  let privacyNoteEl: HTMLElement | null = null;
  let settingsStoreLinkEl: HTMLAnchorElement | null = null;
  let safariToggleBtn: HTMLButtonElement | null = null;
  let safariStepsCard: HTMLElement | null = null;
  let safariOlEl: HTMLOListElement | null = null;

  const IOS_INSTALL_DISMISS_KEY = 'snapchi_ios_a2hs_dismissed_v1';
  let iosInAppDismissed = false;
  let cameraDenied = false;
  let trialModalOpen = false;
  let trialModalReason: 'LIMIT' | 'BACKUP' | 'MANUAL' = 'LIMIT';
  let iosInstallBannerEl: HTMLElement | null = null;
  let iosInstallMsgEl: HTMLElement | null = null;
  let trialStripEl: HTMLElement | null = null;
  let trialStripMsgEl: HTMLElement | null = null;
  let trialStripBtnEl: HTMLButtonElement | null = null;
  let licenseCardEl: HTMLElement | null = null;
  let licenseHeadingEl: HTMLElement | null = null;
  let licenseStatusEl: HTMLElement | null = null;
  let licenseRowEl: HTMLElement | null = null;
  let licenseInputEl: HTMLInputElement | null = null;
  let licenseActivateBtnEl: HTMLButtonElement | null = null;
  let licenseContactRowEl: HTMLElement | null = null;
  let licenseZaloLinkEl: HTMLAnchorElement | null = null;
  let licenseMsgLinkEl: HTMLAnchorElement | null = null;
  let trialModalEl: HTMLElement | null = null;
  let trialModalTitleEl: HTMLElement | null = null;
  let trialModalDescEl: HTMLElement | null = null;
  let trialModalBenefitsEl: HTMLUListElement | null = null;
  let trialModalZaloLinkEl: HTMLAnchorElement | null = null;
  let trialModalMsgLinkEl: HTMLAnchorElement | null = null;
  let trialModalStoreLinkEl: HTMLAnchorElement | null = null;
  let trialModalInputEl: HTMLInputElement | null = null;
  let trialModalUnlockBtnEl: HTMLButtonElement | null = null;
  let trialModalCloseBtnEl: HTMLButtonElement | null = null;

  const ensureValidUiCategories = (snap: StoreSnapshot): void => {
    const cats = snap.settings.categories;
    const validIds = new Set(cats.map((c) => c.id));
    const fallbackId = cats[0]?.id ?? 'OTHER';

    if (!validIds.has(uiState.selectedCategory)) {
      uiState.selectedCategory = fallbackId;
    }
    if (!validIds.has(uiState.editingCategoryId)) {
      uiState.editingCategoryId = fallbackId;
    }
    if (uiState.filterCategory !== 'ALL' && !validIds.has(uiState.filterCategory)) {
      uiState.filterCategory = 'ALL';
      core.setQueryFilters('ALL', uiState.filterTodayOnly);
    }
  };

  const getSimState = (): SimState => {
    const snap = latestSnapshot;
    const paletteMode: PaletteMode = core.getPaletteMode(snap.settings.theme);
    return {
      frameCount: uiState.frameCount,
      audio: audio.getState(),
      activeView: uiState.activeView,
      summarySubView: uiState.summarySubView,
      settingsSubTab: uiState.settingsSubTab,
      language: snap.settings.language,
      viewedWeekStartDateKey: snap.viewedWeekStartDateKey,
      viewedMonthKey: snap.viewedMonthKey,
      cycleStartDay: snap.settings.cycleStartDay,
      redDayMarkMode: uiState.redDayMarkMode,
      redDaysCount: snap.redDays.length,
      spendingMarker: snap.settings.spendingMarker,
      categoriesCount: snap.settings.categories.length,
      categoryLabels: snap.settings.categories.map((c) => core.getCategoryDisplay(c.id).label),
      editingCategoryId: uiState.editingCategoryId,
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

  const setToast = (message: string): void => {
    uiState.localToastVi = message;
    const t = getUiText(latestSnapshot.settings.language);
    if (toastBannerEl) {
      toastBannerEl.textContent = message || t.toastReady;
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
    const { cycleStartDateKey, cycleEndDateKey } = snap.summary.habitStats;
    return snap.expenses
      .filter((item) => {
        const key = toLocalDateKey(item.createdAt);
        return key >= cycleStartDateKey && key <= cycleEndDateKey;
      })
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

    if (parsed.ok) {
      amountPreviewEl.textContent = `= ${parsed.fullLabel}`;
      amountPreviewEl.classList.remove('is-hidden');
    } else {
      amountPreviewEl.textContent = '';
      amountPreviewEl.classList.add('is-hidden');
    }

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

  const renderComposeCategories = (snap: StoreSnapshot): void => {
    if (!composeCatRow) return;
    composeCatRow.innerHTML = '';
    snap.settings.categories.slice(0, 12).forEach((cat, idx) => {
      const disp = core.getCategoryDisplay(cat.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn is-compact';
      btn.dataset.key = `CAT_SELECT_${idx}`;
      btn.textContent = `${disp.icon} ${disp.label}`;
      btn.classList.toggle('is-active', uiState.selectedCategory === cat.id);
      btn.addEventListener('click', () => {
        uiState.selectedCategory = cat.id;
        renderAll(latestSnapshot);
      });
      composeCatRow?.appendChild(btn);
    });
  };

  const renderHistory = (snap: StoreSnapshot): void => {
    const lang = snap.settings.language;
    const t = getUiText(lang);
    const isFeed = uiState.activeView === 'HISTORY_FEED';
    const isGrid = uiState.activeView === 'HISTORY_GRID';
    if (!isFeed && !isGrid) {
      if (gridContainerEl) gridContainerEl.innerHTML = '';
      if (historyDetailCard) historyDetailCard.classList.add('is-hidden');
      return;
    }

    viewFeedBtn?.classList.toggle('is-active', isFeed);
    viewGridBtn?.classList.toggle('is-active', isGrid);
    if (viewFeedBtn) viewFeedBtn.textContent = t.histFeedTab;
    if (viewGridBtn) viewGridBtn.textContent = t.histGridTab;
    feedSection?.classList.toggle('is-hidden', !isFeed);
    gridSection?.classList.toggle('is-hidden', !isGrid);

    if (isFeed) {
      if (gridContainerEl) gridContainerEl.innerHTML = '';
      if (feedPrevBtn) feedPrevBtn.textContent = `↑ ${t.feedPrev}`;
      if (feedNextBtn) feedNextBtn.textContent = `↓ ${t.feedNext}`;
      if (feedEmptyEl) feedEmptyEl.textContent = t.feedEmpty;

      const list = getFeedExpenses(snap);
      if (list.length === 0) {
        feedPhotoWrap?.classList.add('is-hidden');
        feedMetaEl?.classList.add('is-hidden');
        feedEmptyEl?.classList.remove('is-hidden');
        if (feedCounterEl) feedCounterEl.textContent = t.feedCounterEmpty;
        if (feedPrevBtn) feedPrevBtn.disabled = true;
        if (feedNextBtn) feedNextBtn.disabled = true;
      } else {
        uiState.feedIndex = Math.min(Math.max(0, uiState.feedIndex), list.length - 1);
        const current = list[uiState.feedIndex]!;
        const catDisp = core.getCategoryDisplay(current.category);
        feedEmptyEl?.classList.add('is-hidden');
        feedPhotoWrap?.classList.remove('is-hidden');
        feedPhotoWrap?.classList.toggle('is-compact', uiState.isEditingExpense);
        feedMetaEl?.classList.remove('is-hidden');
        if (feedPhotoImg) {
          feedPhotoImg.src = current.bakedImageDataUrl || current.imageDataUrl;
          feedPhotoImg.alt = `${current.compactAmountLabel} ${current.note}`.trim() || t.appTitle;
        }
        if (feedMetaEl) {
          feedMetaEl.textContent = `${core.formatFullVnd(current.amount)} · ${catDisp.icon} ${catDisp.label} · ${formatDateTimeShort(current.createdAt)}${current.note ? ` · ${current.note}` : ''}`;
        }
        if (feedCounterEl) feedCounterEl.textContent = `${uiState.feedIndex + 1} / ${list.length}`;
        if (feedPrevBtn) feedPrevBtn.disabled = uiState.feedIndex <= 0;
        if (feedNextBtn) feedNextBtn.disabled = uiState.feedIndex >= list.length - 1;
      }
    }

    if (isGrid && gridContainerEl) {
      gridContainerEl.innerHTML = '';
      if (gridMonthPrevBtn) {
        gridMonthPrevBtn.setAttribute('aria-label', lang === 'EN' ? 'Previous cycle' : 'Kỳ trước');
      }
      if (gridMonthNextBtn) {
        gridMonthNextBtn.setAttribute('aria-label', lang === 'EN' ? 'Next cycle' : 'Kỳ sau');
      }
      if (gridBackCalBtnEl) gridBackCalBtnEl.textContent = t.gridBackCalendar;
      if (gridClearFilterBtn) gridClearFilterBtn.textContent = t.gridAllMonth;
      if (gridEmptyEl) gridEmptyEl.textContent = t.gridEmpty;
      if (gridPagePrevBtn) gridPagePrevBtn.textContent = t.gridPagePrev;
      if (gridPageNextBtn) gridPageNextBtn.textContent = t.gridPageNext;

      const list = getGridExpenses(snap);
      const parts = snap.viewedMonthKey.split('-');
      if (gridMonthLabel) {
        gridMonthLabel.textContent =
          snap.settings.cycleStartDay > 1
            ? snap.summary.habitStats.cycleLabelVi
            : `${t.monthHeadingPrefix} ${Number.parseInt(parts[1] ?? '1', 10)}/${parts[0] ?? '2026'}`;
      }

      const hasDateFilter = snap.historyFilterDate !== null;
      gridClearFilterBtn?.classList.toggle('is-hidden', !hasDateFilter);
      gridDateFilterBadge?.classList.toggle('is-hidden', !hasDateFilter);
      if (gridDateFilterBadge && snap.historyFilterDate) {
        const [, m, d] = snap.historyFilterDate.split('-');
        gridDateFilterBadge.textContent = `${t.dayLabel} ${d}/${m}`;
      }

      const pageSize = 9;
      const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
      uiState.gridPage = Math.min(Math.max(0, uiState.gridPage), totalPages - 1);
      const pageItems = list.slice(uiState.gridPage * pageSize, (uiState.gridPage + 1) * pageSize);

      if (gridPageLabel) {
        gridPageLabel.textContent =
          lang === 'EN'
            ? `Page ${uiState.gridPage + 1}/${totalPages}`
            : `Trang ${uiState.gridPage + 1}/${totalPages}`;
      }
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

    if (editCatSelect) {
      const currentVal = editCatSelect.value;
      editCatSelect.innerHTML = '';
      for (const cat of snap.settings.categories) {
        const disp = core.getCategoryDisplay(cat.id);
        const opt = document.createElement('option');
        opt.value = cat.id;
        opt.textContent = `${disp.icon} ${disp.label}`;
        editCatSelect.appendChild(opt);
      }
      const hasVal = snap.settings.categories.some((c) => c.id === currentVal);
      if (hasVal) {
        editCatSelect.value = currentVal;
      }
    }
    if (editAmountInput) editAmountInput.placeholder = getAmountPlaceholder(lang);
    if (editNoteInput) editNoteInput.placeholder = t.histEditNotePlaceholder;
    if (editCapCenterOpt) editCapCenterOpt.textContent = t.capCenter;
    if (editCapBottomOpt) editCapBottomOpt.textContent = t.capBottom;
    if (histEditBtnEl) histEditBtnEl.textContent = t.histEdit;
    if (histDownloadBtnEl) histDownloadBtnEl.textContent = t.histDownload;
    if (histDeleteBtnEl) histDeleteBtnEl.textContent = t.histDelete;
    if (histEditSaveBtnEl) histEditSaveBtnEl.textContent = t.histEditSave;
    if (histEditCancelBtnEl) histEditCancelBtnEl.textContent = t.histEditCancel;

    const activeExpense = getActiveHistoryExpense(snap);
    if (!historyDetailCard) return;
    if (!activeExpense) {
      historyDetailCard.classList.add('is-hidden');
      return;
    }

    const activeDisp = core.getCategoryDisplay(activeExpense.category);
    historyDetailCard.classList.remove('is-hidden');
    if (historyDetailTitle) {
      historyDetailTitle.textContent = `${core.formatFullVnd(activeExpense.amount)} · ${activeDisp.icon} ${activeDisp.label}${activeExpense.note ? ` · ${activeExpense.note}` : ''}`;
    }
    historyActionsRow?.classList.toggle('is-hidden', uiState.isEditingExpense);
    historyEditForm?.classList.toggle('is-hidden', !uiState.isEditingExpense);
  };

  const renderSettings = (snap: StoreSnapshot): void => {
    const lang = snap.settings.language;
    const t = getUiText(lang);

    const tabLabels: Record<SettingsSubTab, string> = {
      DISPLAY: t.settingsTabDisplay,
      CATEGORIES: t.settingsTabCategories,
      DATA: t.settingsTabData
    };
    for (const [tab, btn] of settingsTabButtons.entries()) {
      const active = uiState.settingsSubTab === tab;
      btn.textContent = tabLabels[tab];
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    for (const [tab, pane] of settingsTabPanes.entries()) {
      pane.classList.toggle('is-hidden', uiState.settingsSubTab !== tab);
    }

    if (setLangHeading) setLangHeading.textContent = t.setLangTitle;
    if (langViBtn) {
      langViBtn.textContent = t.langViLabel;
      langViBtn.classList.toggle('is-active', lang === 'VI');
    }
    if (langEnBtn) {
      langEnBtn.textContent = t.langEnLabel;
      langEnBtn.classList.toggle('is-active', lang === 'EN');
    }

    if (setThemeHeading) setThemeHeading.textContent = t.setThemeTitle;
    for (const [tid, btn] of themeButtons.entries()) {
      btn.textContent = t.themes[tid];
      btn.classList.toggle('is-active', snap.settings.theme === tid);
    }

    if (setBgHeading) setBgHeading.textContent = t.setBgTitle;
    if (bgUploadBtn) bgUploadBtn.textContent = t.setBgUpload;
    if (bgResetBtn) {
      bgResetBtn.textContent = t.setBgReset;
      bgResetBtn.disabled = !snap.settings.customBgDataUrl;
    }

    if (setCycleHeading) setCycleHeading.textContent = t.setCycleTitle;
    if (settingsCycleInput) {
      settingsCycleInput.placeholder = t.sumCyclePlaceholder;
      settingsCycleInput.setAttribute('aria-label', t.setCycleTitle);
      if (document.activeElement !== settingsCycleInput) {
        settingsCycleInput.value = String(snap.settings.cycleStartDay);
      }
    }
    if (settingsCycleSaveBtn) settingsCycleSaveBtn.textContent = t.sumCycleSave;

    if (setMarkerHeading) setMarkerHeading.textContent = t.setMarkerTitle;
    for (const [mid, btn] of markerButtons.entries()) {
      btn.textContent = SPENDING_MARKER_SYMBOLS[mid];
      btn.classList.toggle('is-active', snap.settings.spendingMarker === mid);
    }

    if (setCatHeading) setCatHeading.textContent = t.setCatManageTitle;
    if (catTargetRow) {
      catTargetRow.innerHTML = '';
      snap.settings.categories.slice(0, 12).forEach((cat, idx) => {
        const disp = core.getCategoryDisplay(cat.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn is-compact';
        btn.dataset.key = `CAT_TARGET_${idx}`;
        btn.textContent = `${disp.icon} ${disp.label}`;
        btn.classList.toggle('is-active', uiState.editingCategoryId === cat.id);
        btn.addEventListener('click', () => {
          uiState.editingCategoryId = cat.id;
          uiState.categoryIconTarget = 'EDIT';
          if (catEditNameInput) {
            catEditNameInput.value = disp.label;
          }
          renderAll(latestSnapshot);
        });
        catTargetRow?.appendChild(btn);
      });
    }

    const editingCat =
      snap.settings.categories.find((c) => c.id === uiState.editingCategoryId) ??
      snap.settings.categories[0];
    const editingDisp = editingCat ? core.getCategoryDisplay(editingCat.id) : null;

    if (catEditNameInput) {
      catEditNameInput.placeholder = t.setCatEditPlaceholder;
      catEditNameInput.setAttribute('aria-label', t.setCatEditPlaceholder);
      if (editingDisp && document.activeElement !== catEditNameInput) {
        catEditNameInput.value = editingDisp.label;
      }
    }
    if (catEditSaveBtn) catEditSaveBtn.textContent = t.setCatEditSave;
    if (catDeleteBtn) {
      catDeleteBtn.textContent = t.setCatDelete;
      catDeleteBtn.disabled = !editingCat || !editingCat.deletable;
      catDeleteBtn.title = !editingCat || !editingCat.deletable ? t.catLockedOtherHint : '';
    }

    if (setCatIconHeading) setCatIconHeading.textContent = t.setCatIconTitle;
    const highlightedIconId: CategoryIconId =
      uiState.categoryIconTarget === 'ADD'
        ? uiState.pendingAddIconId
        : (editingCat?.iconId ?? uiState.pendingAddIconId);
    for (const [iconId, btn] of catIconButtons.entries()) {
      btn.classList.toggle('is-active', highlightedIconId === iconId);
    }

    if (catAddNameInput) {
      catAddNameInput.placeholder = t.setCatAddPlaceholder;
      catAddNameInput.setAttribute('aria-label', t.setCatAddPlaceholder);
    }
    if (catAddSubmitBtn) catAddSubmitBtn.textContent = t.setCatAddSubmit;
    if (catResetBtn) catResetBtn.textContent = t.setCatResetDefaults;

    if (setAiHeading) setAiHeading.textContent = t.setAiTitle;
    if (geminiKeyInput) {
      geminiKeyInput.placeholder = t.setAiPlaceholder;
      geminiKeyInput.setAttribute('aria-label', t.setAiTitle);
    }
    if (geminiSaveBtn) geminiSaveBtn.textContent = t.setAiSave;
    if (geminiClearBtn) geminiClearBtn.textContent = t.setAiClear;
    if (geminiStatusEl) {
      const { groqKey, geminiKey } = parseDualApiKeys(snap.settings.geminiApiKey);
      if (groqKey && geminiKey) {
        geminiStatusEl.textContent =
          lang === 'EN'
            ? 'Dual mode active: Groq + Google (auto fallback).'
            : 'Đang bật song song: Groq + Google (tự dự phòng).';
      } else if (groqKey) {
        geminiStatusEl.textContent =
          lang === 'EN'
            ? 'Saved Groq key (~1,000 req/day) — optionally add Google key.'
            : 'Đã lưu mã Groq (~1.000 lượt/ngày) — có thể dán thêm mã Google.';
      } else if (geminiKey) {
        geminiStatusEl.textContent =
          lang === 'EN'
            ? 'Saved Google key — add Groq key for parallel OCR.'
            : 'Đã lưu mã Google — dán thêm mã Groq để chạy song song.';
      } else {
        geminiStatusEl.textContent =
          lang === 'EN'
            ? 'No API key — get a free key at console.groq.com or aistudio.google.com.'
            : 'Chưa gắn mã — lấy miễn phí tại console.groq.com hoặc aistudio.google.com.';
      }
    }

    if (setBackupHeading) setBackupHeading.textContent = t.setBackupTitle;
    if (backupExportBtn) backupExportBtn.textContent = t.setBackupExport;
    if (shareBackupBtnEl) {
      shareBackupBtnEl.textContent =
        lang === 'EN' ? 'Share backup (Zalo / Drive)' : 'Chia sẻ sao lưu (Zalo / Drive)';
    }
    if (mergeModeBtn) {
      mergeModeBtn.textContent = t.setBackupMerge;
      mergeModeBtn.classList.toggle('is-active', snap.settings.preferBackupMode === 'MERGE');
    }
    if (replaceModeBtn) {
      replaceModeBtn.textContent = t.setBackupReplace;
      replaceModeBtn.classList.toggle('is-active', snap.settings.preferBackupMode === 'REPLACE');
    }
    if (backupModeHintEl) {
      const isReplace = snap.settings.preferBackupMode === 'REPLACE';
      backupModeHintEl.textContent = isReplace
        ? lang === 'EN'
          ? 'Warning: "Replace all" erases current photos on this device and keeps only the backup file.'
          : 'Cảnh báo: "Thay thế toàn bộ" sẽ xóa ảnh đang có trên máy và chỉ giữ ảnh trong tệp sao lưu.'
        : lang === 'EN'
          ? 'Recommended: "Merge" keeps current photos and only adds missing items from the backup.'
          : 'Khuyên dùng: "Gộp thêm" giữ nguyên ảnh cũ trên máy và chỉ thêm các khoản còn thiếu.';
      backupModeHintEl.classList.toggle('is-danger', isReplace);
    }
    if (backupImportBtn) backupImportBtn.textContent = t.setBackupImport;
    if (privacyNoteEl) {
      privacyNoteEl.textContent =
        lang === 'EN'
          ? '🔒 Privacy: Photos & logs stay 100% on your phone (never uploaded unless you add your own AI key).'
          : '🔒 Riêng tư: Ảnh & sổ chi tiêu lưu 100% trên máy bạn, không đẩy lên mạng (chỉ gửi ảnh đọc chữ khi bạn tự gắn mã AI).';
    }
    if (settingsStoreLinkEl) {
      settingsStoreLinkEl.textContent =
        lang === 'EN'
          ? '🏪 G-Store AI — AI Pro upgrades & more lightweight apps ↗'
          : '🏪 G-Store AI — Nâng TK AI Pro & kho app nhẹ khác ↗';
    }
    if (safariToggleBtn) {
      safariToggleBtn.textContent = t.setSafariToggle;
      safariToggleBtn.classList.toggle('is-active', uiState.safariGuideOpen);
      safariToggleBtn.setAttribute('aria-expanded', uiState.safariGuideOpen ? 'true' : 'false');
    }
    safariStepsCard?.classList.toggle('is-hidden', !uiState.safariGuideOpen);
    if (safariOlEl) {
      safariOlEl.innerHTML = '';
      for (const stepText of t.safariSteps) {
        const li = document.createElement('li');
        li.textContent = stepText;
        safariOlEl.appendChild(li);
      }
    }
  };

  const renderViewfinderLowerDeck = (snap: StoreSnapshot): void => {
    const lang = snap.settings.language;
    const isEn = lang === 'EN';

    if (vfDeckTitleEl) {
      vfDeckTitleEl.textContent = isEn ? 'Recent captures' : 'Vừa chụp gần đây';
    }
    if (vfDeckMottoEl) {
      vfDeckMottoEl.textContent =
        snap.settings.mottoVi ||
        (isEn ? 'Snap & track gently 🎀' : 'Chi tiêu gọn xinh mỗi ngày 🎀');
    }

    if (vfRecentStripEl) {
      vfRecentStripEl.innerHTML = '';
      const recentItems = snap.expenses.slice(0, 4);
      const emptyIcons = ['📷', '🍜', '🧋', '✨'];
      const emptyHintsVi = ['Chụp ngay', 'Ăn uống', 'Trà sữa', 'Lưu nhớ'];
      const emptyHintsEn = ['Snap', 'Food', 'Drink', 'Memory'];

      for (let i = 0; i < 4; i += 1) {
        const exp = recentItems[i];
        if (exp) {
          const tile = document.createElement('button');
          tile.type = 'button';
          tile.className = 'vf-recent-tile';
          tile.setAttribute(
            'aria-label',
            isEn
              ? `View expense ${core.formatCompactVnd(exp.amount)}`
              : `Xem khoản chi ${core.formatCompactVnd(exp.amount)}`
          );
          const img = document.createElement('img');
          img.src = exp.bakedImageDataUrl || exp.imageDataUrl;
          img.alt = exp.note || core.formatCompactVnd(exp.amount);
          const amt = document.createElement('span');
          amt.className = 'vf-recent-amt';
          amt.textContent = core.formatCompactVnd(exp.amount);
          tile.append(img, amt);
          tile.addEventListener('click', () => {
            uiState.feedIndex = i;
            uiState.activeView = 'HISTORY_FEED';
            uiState.isEditingExpense = false;
            renderAll(latestSnapshot);
          });
          vfRecentStripEl.appendChild(tile);
        } else {
          const slot = document.createElement('button');
          slot.type = 'button';
          slot.className = 'vf-recent-slot-empty';
          slot.setAttribute(
            'aria-label',
            isEn ? 'Capture new spending photo' : 'Chụp ảnh chi tiêu mới'
          );
          const ico = document.createElement('div');
          ico.textContent = emptyIcons[i] ?? '📷';
          const lbl = document.createElement('span');
          lbl.textContent = (isEn ? emptyHintsEn[i] : emptyHintsVi[i]) ?? '';
          slot.append(ico, lbl);
          slot.addEventListener('click', () => {
            shutterBtnEl?.click();
          });
          vfRecentStripEl.appendChild(slot);
        }
      }
    }

    if (vfBgLabelEl) {
      vfBgLabelEl.textContent = isEn ? 'Backdrop' : 'Nền';
    }
    if (vfBgPhotoBtnEl) {
      vfBgPhotoBtnEl.textContent = isEn ? '🖼 Photo' : '🖼 Ảnh máy';
    }
    if (vfBgSwatchRowEl) {
      vfBgSwatchRowEl.innerHTML = '';
      const currentBg = snap.settings.customBgDataUrl;
      for (const preset of WALLPAPER_PRESETS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isActive =
          preset.dataUrl === null ? !currentBg : currentBg === preset.dataUrl;
        btn.className = isActive ? 'vf-bg-swatch is-active' : 'vf-bg-swatch';
        btn.style.background = preset.swatch;
        const label = isEn ? preset.labelEn : preset.labelVi;
        btn.setAttribute('aria-label', label);
        btn.title = label;
        btn.addEventListener('click', () => {
          void core.setCustomBackground(preset.dataUrl).then(() => {
            setToast(
              preset.dataUrl === null
                ? isEn
                  ? 'Restored default backdrop.'
                  : 'Đã về nền mặc định.'
                : isEn
                  ? `Applied backdrop: ${preset.labelEn}`
                  : `Đã đổi nền: ${preset.labelVi}`
            );
          });
        });
        vfBgSwatchRowEl.appendChild(btn);
      }
    }
  };

  const renderAll = (snap: StoreSnapshot): void => {
    latestSnapshot = snap;
    if (!appStageEl || !phoneShellEl || !lcdScreenEl) return;

    ensureValidUiCategories(snap);

    const lang = snap.settings.language;
    const t = getUiText(lang);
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
      navSummaryBtn.textContent = `${t.topTodayPrefix} ${core.formatCompactVnd(snap.summary.totals.day)}`;
      navSummaryBtn.classList.toggle('is-active', uiState.activeView === 'SUMMARY');
    }
    navCaptureBtn?.classList.toggle('is-active', uiState.activeView === 'CAPTURE');
    navSettingsBtn?.classList.toggle('is-active', uiState.activeView === 'SETTINGS');
    themeCycleBtn?.setAttribute('aria-label', t.themeCycleAria);
    navSettingsBtn?.setAttribute('aria-label', t.settingsAria);
    guideToggleBtn?.setAttribute('aria-label', t.guideAria);
    guideToggleBtn?.classList.toggle('is-active', uiState.guideOpen);
    guideDockEl?.classList.toggle('is-hidden', !uiState.guideOpen);

    if (guideTitleEl) guideTitleEl.textContent = t.guideTitle;
    if (guideListEl) {
      guideListEl.innerHTML = '';
      for (const tip of t.guideTips) {
        const li = document.createElement('li');
        li.textContent = tip;
        guideListEl.appendChild(li);
      }
    }

    if (toastBannerEl) {
      toastBannerEl.textContent = uiState.localToastVi || snap.lastToastVi || t.toastReady;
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

    if (pickGalleryBtnEl) pickGalleryBtnEl.textContent = t.vfLibrary;
    if (shutterBtnEl) shutterBtnEl.setAttribute('aria-label', t.vfShutterAria);
    if (flipBtnEl) flipBtnEl.textContent = t.vfFlip;
    if (swipeFeedBtnEl) swipeFeedBtnEl.textContent = `↑ ${t.vfSwipeFeed}`;
    if (openGridBtnEl) openGridBtnEl.textContent = `▦ ${t.vfOpenGrid}`;

    if (capCenterBtn) capCenterBtn.textContent = t.capCenter;
    if (capBottomBtn) capBottomBtn.textContent = t.capBottom;
    if (ocrScanBtn && !ocrScanBtn.disabled) {
      ocrScanBtn.textContent = `✨ ${t.ocrScan}`;
    }
    if (amountInput) {
      amountInput.placeholder = getAmountPlaceholder(lang);
      amountInput.setAttribute('aria-label', getAmountPlaceholder(lang));
    }
    if (noteInput) {
      noteInput.placeholder = t.notePlaceholder;
      noteInput.setAttribute('aria-label', t.notePlaceholder);
    }
    if (saveExpenseBtn) saveExpenseBtn.textContent = t.saveExpense;
    if (downloadPhotoBtn) downloadPhotoBtn.textContent = t.downloadPhoto;
    if (sharePhotoBtnEl) sharePhotoBtnEl.textContent = lang === 'EN' ? 'Share' : 'Chia sẻ';
    if (retakePhotoBtn) retakePhotoBtn.textContent = t.retakePhoto;

    if (isCapture) {
      const isVf = uiState.captureStage === 'VIEWFINDER';
      viewfinderBox?.classList.toggle('is-hidden', !isVf);
      composeBox?.classList.toggle('is-hidden', isVf);
      if (isVf) {
        renderViewfinderLowerDeck(snap);
      } else if (composeImg) {
        composeImg.src = uiState.draftImageDataUrl;
        capCenterBtn?.classList.toggle('is-active', uiState.captionPosition === 'CENTER');
        capBottomBtn?.classList.toggle('is-active', uiState.captionPosition === 'BOTTOM');
        renderComposeCategories(snap);
        updateComposePreview();
      }
    }

    renderHistory(snap);

    if (isSummary && summaryHandle) {
      summaryHandle.sync(snap);
    }

    if (isSettings) {
      renderSettings(snap);
    }

    renderLicenseUi(snap.settings.language, snap.expenses.length);
    publishSimState();
  };

  const renderLicenseUi = (lang: AppLanguage, expenseCount: number): void => {
    const isEn = lang === 'EN';

    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(IOS_INSTALL_DISMISS_KEY) === '1';
    } catch {
      dismissed = false;
    }
    const inApp = isInAppBrowser();
    const showIosBanner =
      isIosWeb() && !isStandalonePwa() && (inApp ? !iosInAppDismissed : !dismissed);
    iosInstallBannerEl?.classList.toggle('is-hidden', !showIosBanner);
    if (iosInstallMsgEl) {
      if (inApp) {
        iosInstallMsgEl.textContent = isEn
          ? 'Opened in Zalo/app browser: tap ⋯ → "Open in Safari" first to install.'
          : 'Đang mở trong Zalo/app khác: bấm ⋯ → chọn "Mở bằng Safari" rồi mới thêm ra Màn hình chính.';
      } else {
        iosInstallMsgEl.textContent = isEn
          ? 'Install first: tap Share (↑) → scroll up → Add to Home Screen, then open the icon.'
          : 'Cài trước khi chụp: bấm Chia sẻ (↑) → kéo lên chọn "Thêm vào Màn hình chính" rồi mở ngoài màn hình.';
      }
    }

    const lic = getLicenseState();
    const isTrial = lic.status === 'TRIAL';
    const used = Math.min(expenseCount, TRIAL_MAX_EXPENSES);

    trialStripEl?.classList.toggle('is-hidden', !isTrial);
    if (isTrial) {
      if (trialStripMsgEl) {
        trialStripMsgEl.textContent = isEn
          ? `Trial: ${used}/${TRIAL_MAX_EXPENSES} photos`
          : `Dùng thử: ${used}/${TRIAL_MAX_EXPENSES} ảnh`;
      }
      if (trialStripBtnEl) {
        trialStripBtnEl.textContent = isEn ? 'Unlock / Buy' : 'Nhập mã / Mua';
      }
    }

    const showLicCard = lic.status !== 'NATIVE_FULL';
    licenseCardEl?.classList.toggle('is-hidden', !showLicCard);
    if (showLicCard) {
      if (licenseHeadingEl) {
        licenseHeadingEl.textContent = isEn ? 'SnapChi Web / iOS License' : 'Bản quyền SnapChi Web / iOS';
      }
      if (lic.status === 'UNLOCKED') {
        if (licenseStatusEl) {
          licenseStatusEl.textContent = isEn
            ? `Full version unlocked (${lic.maskedKey ?? 'ACTIVE'}) · Unlimited.`
            : `Đã mở khóa bản đầy đủ (${lic.maskedKey ?? 'FULL'}) · Dùng không giới hạn.`;
        }
        licenseRowEl?.classList.add('is-hidden');
        licenseContactRowEl?.classList.add('is-hidden');
      } else {
        if (licenseStatusEl) {
          licenseStatusEl.textContent = isEn
            ? `Trial mode: ${used}/${TRIAL_MAX_EXPENSES} photos used. Enter your G-Store AI key for unlimited offline use.`
            : `Bản dùng thử: đã lưu ${used}/${TRIAL_MAX_EXPENSES} ảnh. Nhập mã G-Store AI để mở khóa trọn đời (giữ nguyên ảnh đã chụp).`;
        }
        licenseRowEl?.classList.remove('is-hidden');
        licenseContactRowEl?.classList.remove('is-hidden');
        if (licenseInputEl) {
          licenseInputEl.placeholder = isEn ? 'SNAP-PHONE-XXXX' : 'SNAP-09xxxxxxxx-XXXX';
        }
        if (licenseActivateBtnEl) {
          licenseActivateBtnEl.textContent = isEn ? 'Unlock' : 'Mở khóa';
        }
        if (licenseZaloLinkEl) {
          licenseZaloLinkEl.textContent = isEn
            ? `Zalo ${SUPPORT_ZALO_PHONE}`
            : `Nhắn Zalo ${SUPPORT_ZALO_PHONE}`;
        }
        if (licenseMsgLinkEl) {
          licenseMsgLinkEl.textContent = isEn ? 'Messenger' : 'Nhắn Messenger';
        }
      }
    }

    trialModalEl?.classList.toggle('is-hidden', !trialModalOpen);
    if (trialModalOpen) {
      if (trialModalTitleEl) {
        if (trialModalReason === 'BACKUP') {
          trialModalTitleEl.textContent = isEn
            ? 'Unlock to export backup'
            : 'Mở khóa để xuất tệp sao lưu';
        } else if (trialModalReason === 'MANUAL') {
          trialModalTitleEl.textContent = isEn
            ? 'Unlock SnapChi Full'
            : 'Mở khóa SnapChi bản đầy đủ';
        } else {
          trialModalTitleEl.textContent = isEn
            ? `Trial limit (${TRIAL_MAX_EXPENSES} photos) reached`
            : `Đã hết ${TRIAL_MAX_EXPENSES} ảnh dùng thử`;
        }
      }
      if (trialModalDescEl) {
        trialModalDescEl.textContent = isEn
          ? 'One-time purchase — enter your phone-bound G-Store AI key (SNAP-PHONE-XXXX) to keep all trial photos & unlock forever:'
          : 'Mua đứt 1 lần dùng mãi mãi — nhập mã gắn theo SĐT từ G-Store AI (SNAP-SDT-XXXX) để giữ nguyên ảnh đã chụp & mở khóa trọn đời:';
      }
      if (trialModalBenefitsEl) {
        const items = isEn
          ? [
              'Unlimited photos & full backup/restore anytime',
              '100% offline & private — photos stay on your phone',
              'No ads, no monthly subscription',
            ]
          : [
              'Chụp không giới hạn ảnh & sao lưu/khôi phục khi đổi máy',
              'Lưu 100% trên máy bạn — không đẩy ảnh lên mạng',
              'Không quảng cáo · Không thu phí hàng tháng',
            ];
        trialModalBenefitsEl.innerHTML = '';
        for (const text of items) {
          const li = document.createElement('li');
          li.textContent = text;
          trialModalBenefitsEl.appendChild(li);
        }
      }
      if (trialModalZaloLinkEl) {
        trialModalZaloLinkEl.textContent = isEn
          ? `💬 Buy via Zalo (${SUPPORT_ZALO_PHONE})`
          : `💬 Nhắn Zalo mua mã (${SUPPORT_ZALO_PHONE})`;
      }
      if (trialModalMsgLinkEl) {
        trialModalMsgLinkEl.textContent = isEn ? '💙 Messenger' : '💙 Nhắn Messenger';
      }
      if (trialModalStoreLinkEl) {
        trialModalStoreLinkEl.textContent = isEn
          ? '🏪 G-Store AI — AI Pro upgrades & more lightweight apps ↗'
          : '🏪 Trang chủ G-Store AI — Nâng TK AI Pro & app nhẹ khác ↗';
      }
      if (trialModalInputEl) {
        trialModalInputEl.placeholder = isEn ? 'SNAP-PHONE-XXXX' : 'SNAP-09xxxxxxxx-XXXX';
      }
      if (trialModalUnlockBtnEl) {
        trialModalUnlockBtnEl.textContent = isEn ? 'Unlock now' : 'Mở khóa ngay';
      }
      if (trialModalCloseBtnEl) {
        trialModalCloseBtnEl.textContent = isEn ? 'Later' : 'Để sau';
      }
    }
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
    navCap.textContent = '📷 SnapChi';
    navCaptureBtn = navCap;

    const navSum = document.createElement('button');
    navSum.type = 'button';
    navSum.className = 'pill-btn';
    navSum.dataset.key = 'NAV_SUMMARY';
    navSummaryBtn = navSum;

    const topActions = document.createElement('div');
    topActions.className = 'top-bar-actions';

    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.className = 'icon-btn';
    themeBtn.dataset.key = 'THEME_CYCLE';
    themeBtn.textContent = '🎨';
    themeCycleBtn = themeBtn;

    const setBtn = document.createElement('button');
    setBtn.type = 'button';
    setBtn.className = 'icon-btn';
    setBtn.dataset.key = 'NAV_SETTINGS';
    setBtn.textContent = '⚙';
    navSettingsBtn = setBtn;

    const guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.className = 'icon-btn';
    guideBtn.dataset.key = 'GUIDE_TOGGLE';
    guideBtn.textContent = '?';
    guideToggleBtn = guideBtn;

    topActions.append(themeBtn, setBtn, guideBtn);
    topBar.append(navCap, navSum, topActions);

    const toastEl = document.createElement('div');
    toastEl.className = 'toast-banner';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    toastBannerEl = toastEl;

    const iosBanner = document.createElement('div');
    iosBanner.className = 'ios-install-banner is-hidden';
    const iosMsg = document.createElement('span');
    iosInstallMsgEl = iosMsg;
    const iosClose = document.createElement('button');
    iosClose.type = 'button';
    iosClose.className = 'ios-install-close';
    iosClose.setAttribute('aria-label', 'Close');
    iosClose.textContent = '×';
    iosClose.addEventListener('click', () => {
      if (isInAppBrowser()) {
        iosInAppDismissed = true;
      } else {
        try {
          window.localStorage.setItem(IOS_INSTALL_DISMISS_KEY, '1');
        } catch {
          // Ignore storage error
        }
      }
      iosBanner.classList.add('is-hidden');
    });
    iosBanner.append(iosMsg, iosClose);
    iosInstallBannerEl = iosBanner;

    const trialStrip = document.createElement('div');
    trialStrip.className = 'trial-strip is-hidden';
    const trialStripMsg = document.createElement('span');
    trialStripMsg.className = 'trial-strip-msg';
    trialStripMsgEl = trialStripMsg;
    const trialStripBtn = document.createElement('button');
    trialStripBtn.type = 'button';
    trialStripBtn.className = 'chip-btn is-compact is-active';
    trialStripBtn.addEventListener('click', () => {
      trialModalReason = 'MANUAL';
      trialModalOpen = true;
      renderAll(latestSnapshot);
    });
    trialStripBtnEl = trialStripBtn;
    trialStrip.append(trialStripMsg, trialStripBtn);
    trialStripEl = trialStrip;

    const capPanel = document.createElement('section');
    capPanel.className = 'view-panel';
    capPanel.setAttribute('aria-label', 'Capture');
    capturePanel = capPanel;

    const vfBox = document.createElement('div');
    vfBox.className = 'view-panel';
    viewfinderBox = vfBox;

    const vfFrame = document.createElement('div');
    vfFrame.className = 'squircle-frame viewfinder-frame';

    const canvas = document.createElement('canvas');
    canvas.dataset.testid = 'camera-canvas';
    canvas.setAttribute('aria-label', 'Viewfinder');
    vfFrame.appendChild(canvas);

    const camDeniedBanner = document.createElement('div');
    camDeniedBanner.className = 'is-hidden';
    camDeniedBanner.style.cssText =
      'position:absolute;inset:auto 10px 10px 10px;background:rgba(20,16,24,0.94);color:#fff;padding:10px 12px;border-radius:14px;font-size:11.5px;line-height:1.35;display:flex;flex-direction:column;gap:8px;z-index:4;border:1px solid rgba(255,255,255,0.18);';
    const camDeniedMsg = document.createElement('span');
    camDeniedMsg.textContent = 'Chưa có quyền Máy ảnh — bật quyền để chụp trực tiếp.';
    const camDeniedActions = document.createElement('div');
    camDeniedActions.style.cssText = 'display:flex;gap:6px;';
    const camRetryBtn = document.createElement('button');
    camRetryBtn.type = 'button';
    camRetryBtn.className = 'chip-btn is-compact is-active';
    camRetryBtn.style.flex = '1';
    camRetryBtn.textContent = 'Bật lại quyền';
    const camLibBtn = document.createElement('button');
    camLibBtn.type = 'button';
    camLibBtn.className = 'chip-btn is-compact';
    camLibBtn.style.flex = '1';
    camLibBtn.textContent = 'Chọn từ Thư viện';
    let camDeniedCount = 0;
    camRetryBtn.addEventListener('click', () => {
      viewfinder?.retryCamera();
    });
    camLibBtn.addEventListener('click', () => {
      pickGalleryBtnEl?.click();
    });
    camDeniedActions.append(camRetryBtn, camLibBtn);
    camDeniedBanner.append(camDeniedMsg, camDeniedActions);
    vfFrame.appendChild(camDeniedBanner);

    const shutterRow = document.createElement('div');
    shutterRow.className = 'shutter-row';

    const pickGalleryBtn = document.createElement('button');
    pickGalleryBtn.type = 'button';
    pickGalleryBtn.className = 'shutter-side-btn';
    pickGalleryBtn.dataset.key = 'PICK_GALLERY';
    pickGalleryBtnEl = pickGalleryBtn;

    const shutterBtn = document.createElement('button');
    shutterBtn.type = 'button';
    shutterBtn.className = 'shutter-btn';
    shutterBtn.dataset.key = 'SHUTTER_CAPTURE';
    shutterBtnEl = shutterBtn;
    const shutterCore = document.createElement('span');
    shutterCore.className = 'shutter-btn-core';
    shutterBtn.appendChild(shutterCore);

    const flipBtn = document.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'shutter-side-btn';
    flipBtn.dataset.key = 'CAMERA_FLIP';
    flipBtnEl = flipBtn;

    shutterRow.append(pickGalleryBtn, shutterBtn, flipBtn);

    const vfLowerDeck = document.createElement('div');
    vfLowerDeck.className = 'vf-lower-deck';

    const vfDeckHead = document.createElement('div');
    vfDeckHead.className = 'vf-deck-head';
    const vfDeckTitle = document.createElement('span');
    vfDeckTitle.className = 'vf-deck-title';
    vfDeckTitleEl = vfDeckTitle;
    const vfDeckMotto = document.createElement('span');
    vfDeckMotto.className = 'vf-deck-motto';
    vfDeckMottoEl = vfDeckMotto;
    vfDeckHead.append(vfDeckTitle, vfDeckMotto);

    const vfRecentStrip = document.createElement('div');
    vfRecentStrip.className = 'vf-recent-strip';
    vfRecentStripEl = vfRecentStrip;

    const vfBgBar = document.createElement('div');
    vfBgBar.className = 'vf-bg-bar';
    const vfBgLabel = document.createElement('span');
    vfBgLabel.className = 'vf-bg-label';
    vfBgLabelEl = vfBgLabel;
    const vfBgSwatches = document.createElement('div');
    vfBgSwatches.className = 'vf-bg-swatches';
    vfBgSwatchRowEl = vfBgSwatches;
    const vfBgPhotoBtn = document.createElement('button');
    vfBgPhotoBtn.type = 'button';
    vfBgPhotoBtn.className = 'vf-bg-photo-btn';
    vfBgPhotoBtn.addEventListener('click', () => {
      bgFileInputEl?.click();
    });
    vfBgPhotoBtnEl = vfBgPhotoBtn;
    vfBgBar.append(vfBgLabel, vfBgSwatches, vfBgPhotoBtn);

    vfLowerDeck.append(vfDeckHead, vfRecentStrip, vfBgBar);

    const bottomStrip = document.createElement('div');
    bottomStrip.className = 'bottom-nav-strip';

    const swipeFeedBtn = document.createElement('button');
    swipeFeedBtn.type = 'button';
    swipeFeedBtn.className = 'pill-btn';
    swipeFeedBtn.dataset.key = 'SWIPE_FEED';
    swipeFeedBtnEl = swipeFeedBtn;

    const openGridBtn = document.createElement('button');
    openGridBtn.type = 'button';
    openGridBtn.className = 'pill-btn';
    openGridBtn.dataset.key = 'OPEN_GRID';
    openGridBtnEl = openGridBtn;

    bottomStrip.append(swipeFeedBtn, openGridBtn);
    vfBox.append(vfFrame, shutterRow, vfLowerDeck, bottomStrip);

    const cmpBox = document.createElement('div');
    cmpBox.className = 'view-panel is-hidden';
    composeBox = cmpBox;

    const cmpFrame = document.createElement('div');
    cmpFrame.className = 'squircle-frame compose-frame';
    const cmpImg = document.createElement('img');
    cmpImg.alt = 'Captured photo';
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
    cCenterBtn.className = 'chip-btn is-compact is-active';
    cCenterBtn.dataset.key = 'CAPTION_POS_CENTER';
    capCenterBtn = cCenterBtn;

    const cBottomBtn = document.createElement('button');
    cBottomBtn.type = 'button';
    cBottomBtn.className = 'chip-btn is-compact';
    cBottomBtn.dataset.key = 'CAPTION_POS_BOTTOM';
    capBottomBtn = cBottomBtn;

    const ocrBtn = document.createElement('button');
    ocrBtn.type = 'button';
    ocrBtn.className = 'chip-btn is-compact';
    ocrBtn.style.marginLeft = 'auto';
    ocrBtn.dataset.key = 'OCR_SCAN';
    ocrScanBtn = ocrBtn;

    posAndOcrRow.append(cCenterBtn, cBottomBtn, ocrBtn);

    const amtRow = document.createElement('div');
    amtRow.className = 'row-inline';
    const amtInput = document.createElement('input');
    amtInput.type = 'text';
    amtInput.className = 'text-input';
    amtInput.dataset.key = 'AMOUNT_INPUT';
    amountInput = amtInput;

    const amtPrev = document.createElement('span');
    amtPrev.className = 'amount-preview-tag is-hidden';
    amountPreviewEl = amtPrev;
    amtRow.append(amtInput, amtPrev);

    const ntInput = document.createElement('input');
    ntInput.type = 'text';
    ntInput.className = 'text-input';
    ntInput.dataset.key = 'NOTE_INPUT';
    ntInput.maxLength = 60;
    noteInput = ntInput;

    const catRow = document.createElement('div');
    catRow.className = 'row-wrap';
    composeCatRow = catRow;

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'primary-btn';
    saveBtn.dataset.key = 'SAVE_EXPENSE';
    saveExpenseBtn = saveBtn;

    const secActRow = document.createElement('div');
    secActRow.className = 'row-inline';
    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'secondary-btn';
    dlBtn.dataset.key = 'DOWNLOAD_PHOTO';
    downloadPhotoBtn = dlBtn;

    const sharePhotoBtn = document.createElement('button');
    sharePhotoBtn.type = 'button';
    sharePhotoBtn.className = 'secondary-btn';
    sharePhotoBtn.textContent = 'Chia sẻ';
    sharePhotoBtnEl = sharePhotoBtn;
    sharePhotoBtnEl = sharePhotoBtn;

    const retakeBtn = document.createElement('button');
    retakeBtn.type = 'button';
    retakeBtn.className = 'secondary-btn';
    retakeBtn.dataset.key = 'RETAKE_PHOTO';
    retakePhotoBtn = retakeBtn;

    secActRow.append(dlBtn, sharePhotoBtn, retakeBtn);
    cmpControls.append(posAndOcrRow, amtRow, ntInput, catRow, saveBtn, secActRow);
    cmpBox.append(cmpFrame, cmpControls);
    capPanel.append(vfBox, cmpBox);

    const histPanel = document.createElement('section');
    histPanel.className = 'view-panel is-hidden';
    histPanel.setAttribute('aria-label', 'History');
    historyPanel = histPanel;

    const histModeBar = document.createElement('div');
    histModeBar.className = 'segmented-bar';
    const vFeedBtn = document.createElement('button');
    vFeedBtn.type = 'button';
    vFeedBtn.className = 'seg-btn';
    vFeedBtn.dataset.key = 'VIEW_MODE_FEED';
    viewFeedBtn = vFeedBtn;

    const vGridBtn = document.createElement('button');
    vGridBtn.type = 'button';
    vGridBtn.className = 'seg-btn';
    vGridBtn.dataset.key = 'VIEW_MODE_GRID';
    viewGridBtn = vGridBtn;

    histModeBar.append(vFeedBtn, vGridBtn);

    const fSec = document.createElement('div');
    fSec.className = 'settings-group';
    feedSection = fSec;

    const fPhotoWrap = document.createElement('div');
    fPhotoWrap.className = 'squircle-frame feed-photo-box';
    feedPhotoWrap = fPhotoWrap;
    const fPhotoImg = document.createElement('img');
    fPhotoImg.alt = 'Expense photo';
    feedPhotoImg = fPhotoImg;
    fPhotoWrap.appendChild(fPhotoImg);

    const fMeta = document.createElement('div');
    fMeta.className = 'mini-meta';
    fMeta.style.textAlign = 'center';
    feedMetaEl = fMeta;

    const fEmpty = document.createElement('div');
    fEmpty.className = 'empty-card is-hidden';
    feedEmptyEl = fEmpty;

    const fNavRow = document.createElement('div');
    fNavRow.className = 'row-inline';
    const fPrev = document.createElement('button');
    fPrev.type = 'button';
    fPrev.className = 'secondary-btn';
    fPrev.dataset.key = 'FEED_PREV';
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
    gmPrev.textContent = '‹';
    gridMonthPrevBtn = gmPrev;

    const gmLabel = document.createElement('span');
    gmLabel.className = 'mini-meta';
    gmLabel.style.flex = '1';
    gmLabel.style.textAlign = 'center';
    gridMonthLabel = gmLabel;

    const gmNext = document.createElement('button');
    gmNext.type = 'button';
    gmNext.className = 'icon-btn';
    gmNext.dataset.key = 'HISTORY_MONTH_NEXT';
    gmNext.textContent = '›';
    gridMonthNextBtn = gmNext;

    const gBackCalBtn = document.createElement('button');
    gBackCalBtn.type = 'button';
    gBackCalBtn.className = 'chip-btn';
    gBackCalBtn.dataset.key = 'HISTORY_BACK_CALENDAR';
    gridBackCalBtnEl = gBackCalBtn;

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
    gridClearFilterBtn = gClearBtn;
    gFilterBar.append(gFilterBadge, gClearBtn);

    const gGrid = document.createElement('div');
    gGrid.className = 'grid-3x3';
    gridContainerEl = gGrid;

    const gEmpty = document.createElement('div');
    gEmpty.className = 'empty-card is-hidden';
    gridEmptyEl = gEmpty;

    const gPageRow = document.createElement('div');
    gPageRow.className = 'row-inline';
    const gpPrev = document.createElement('button');
    gpPrev.type = 'button';
    gpPrev.className = 'secondary-btn';
    gpPrev.dataset.key = 'GRID_PAGE_PREV';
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
    histEditBtnEl = hEditBtn;

    const hDlBtn = document.createElement('button');
    hDlBtn.type = 'button';
    hDlBtn.className = 'secondary-btn';
    hDlBtn.dataset.key = 'HISTORY_DOWNLOAD';
    histDownloadBtnEl = hDlBtn;

    const hDelBtn = document.createElement('button');
    hDelBtn.type = 'button';
    hDelBtn.className = 'danger-btn';
    hDelBtn.dataset.key = 'HISTORY_DELETE';
    histDeleteBtnEl = hDelBtn;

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
    eAmt.setAttribute('aria-label', 'Edit amount');
    editAmountInput = eAmt;

    const eNote = document.createElement('input');
    eNote.type = 'text';
    eNote.className = 'text-input';
    eNote.dataset.testid = 'edit-note-input';
    eNote.maxLength = 60;
    eNote.setAttribute('aria-label', 'Edit note');
    editNoteInput = eNote;
    eRow1.append(eAmt, eNote);

    const eRow2 = document.createElement('div');
    eRow2.className = 'row-inline';
    const eCat = document.createElement('select');
    eCat.className = 'text-input';
    eCat.dataset.testid = 'edit-category-select';
    eCat.setAttribute('aria-label', 'Edit category');
    editCatSelect = eCat;

    const eCap = document.createElement('select');
    eCap.className = 'text-input';
    eCap.dataset.testid = 'edit-caption-pos-select';
    eCap.setAttribute('aria-label', 'Edit caption position');
    const optC = document.createElement('option');
    optC.value = 'CENTER';
    editCapCenterOpt = optC;
    const optB = document.createElement('option');
    optB.value = 'BOTTOM';
    editCapBottomOpt = optB;
    eCap.append(optC, optB);
    editCapSelect = eCap;
    eRow2.append(eCat, eCap);

    const eRow3 = document.createElement('div');
    eRow3.className = 'row-inline';
    const eSave = document.createElement('button');
    eSave.type = 'button';
    eSave.className = 'chip-btn is-active';
    eSave.dataset.key = 'HISTORY_EDIT_SAVE';
    histEditSaveBtnEl = eSave;

    const eCancel = document.createElement('button');
    eCancel.type = 'button';
    eCancel.className = 'secondary-btn';
    eCancel.dataset.key = 'HISTORY_EDIT_CANCEL';
    histEditCancelBtnEl = eCancel;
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
      get redDayMarkMode() {
        return uiState.redDayMarkMode;
      },
      get filterCategory() {
        return uiState.filterCategory;
      },
      get filterTodayOnly() {
        return uiState.filterTodayOnly;
      },
      onSubViewChange(next) {
        uiState.summarySubView = next;
        uiState.summaryMoreOpen = false;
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
      onToggleRedDayMode() {
        uiState.redDayMarkMode = !uiState.redDayMarkMode;
        renderAll(latestSnapshot);
      },
      onToggleRedDay(dateKey) {
        void core.toggleRedDay(dateKey);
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
    setPanel.setAttribute('aria-label', 'Settings');
    settingsPanel = setPanel;

    const setTabBar = document.createElement('div');
    setTabBar.className = 'segmented-bar is-3col';
    setTabBar.setAttribute('role', 'tablist');

    const setTabSpecs: Array<{ tab: SettingsSubTab; key: string }> = [
      { tab: 'DISPLAY', key: 'SETTINGS_TAB_DISPLAY' },
      { tab: 'CATEGORIES', key: 'SETTINGS_TAB_CATEGORIES' },
      { tab: 'DATA', key: 'SETTINGS_TAB_DATA' }
    ];
    for (const spec of setTabSpecs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.dataset.key = spec.key;
      btn.setAttribute('role', 'tab');
      btn.addEventListener('click', () => {
        uiState.settingsSubTab = spec.tab;
        renderAll(latestSnapshot);
      });
      setTabBar.appendChild(btn);
      settingsTabButtons.set(spec.tab, btn);
    }

    const displayPane = document.createElement('div');
    displayPane.className = 'settings-tab-pane';
    settingsTabPanes.set('DISPLAY', displayPane);

    const langCard = document.createElement('div');
    langCard.className = 'surface-card settings-group';
    const lHeading = document.createElement('h2');
    lHeading.className = 'section-title';
    setLangHeading = lHeading;
    const langRow = document.createElement('div');
    langRow.className = 'row-inline';

    const lVi = document.createElement('button');
    lVi.type = 'button';
    lVi.className = 'secondary-btn';
    lVi.dataset.key = 'LANG_VI';
    langViBtn = lVi;

    const lEn = document.createElement('button');
    lEn.type = 'button';
    lEn.className = 'secondary-btn';
    lEn.dataset.key = 'LANG_EN';
    langEnBtn = lEn;

    langRow.append(lVi, lEn);
    langCard.append(lHeading, langRow);

    const themeCard = document.createElement('div');
    themeCard.className = 'surface-card settings-group';
    const themeHeading = document.createElement('h2');
    themeHeading.className = 'section-title';
    setThemeHeading = themeHeading;
    const themeRow = document.createElement('div');
    themeRow.className = 'row-wrap';
    for (const opt of THEME_SPECS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn is-compact';
      btn.dataset.key = opt.key;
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
    setBgHeading = bgHeading;
    const bgRow = document.createElement('div');
    bgRow.className = 'row-inline';
    const bgUpBtn = document.createElement('button');
    bgUpBtn.type = 'button';
    bgUpBtn.className = 'secondary-btn';
    bgUpBtn.dataset.key = 'BG_UPLOAD';
    bgUploadBtn = bgUpBtn;

    const bgResBtn = document.createElement('button');
    bgResBtn.type = 'button';
    bgResBtn.className = 'secondary-btn';
    bgResBtn.dataset.key = 'BG_RESET';
    bgResetBtn = bgResBtn;
    bgRow.append(bgUpBtn, bgResBtn);
    bgCard.append(bgHeading, bgRow);

    const cycleMarkerCard = document.createElement('div');
    cycleMarkerCard.className = 'surface-card settings-group';

    const cHeading = document.createElement('h2');
    cHeading.className = 'section-title';
    setCycleHeading = cHeading;

    const cRow = document.createElement('div');
    cRow.className = 'row-inline';
    const sCycleInput = document.createElement('input');
    sCycleInput.type = 'number';
    sCycleInput.min = '1';
    sCycleInput.max = '28';
    sCycleInput.inputMode = 'numeric';
    sCycleInput.className = 'text-input';
    sCycleInput.dataset.key = 'SETTINGS_CYCLE_DAY_INPUT';
    settingsCycleInput = sCycleInput;

    const sCycleSave = document.createElement('button');
    sCycleSave.type = 'button';
    sCycleSave.className = 'chip-btn is-active';
    sCycleSave.dataset.key = 'SETTINGS_CYCLE_DAY_SAVE';
    settingsCycleSaveBtn = sCycleSave;
    cRow.append(sCycleInput, sCycleSave);

    const mHeading = document.createElement('h2');
    mHeading.className = 'section-title';
    mHeading.style.marginTop = '3px';
    setMarkerHeading = mHeading;

    const mRow = document.createElement('div');
    mRow.className = 'row-wrap';
    for (const ms of MARKER_SPECS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.key = ms.key;
      btn.setAttribute('aria-label', `Marker ${ms.id}`);
      btn.textContent = SPENDING_MARKER_SYMBOLS[ms.id];
      btn.addEventListener('click', () => {
        void core.setSpendingMarker(ms.id);
      });
      mRow.appendChild(btn);
      markerButtons.set(ms.id, btn);
    }
    cycleMarkerCard.append(cHeading, cRow, mHeading, mRow);
    displayPane.append(langCard, themeCard, bgCard, cycleMarkerCard);

    const categoriesPane = document.createElement('div');
    categoriesPane.className = 'settings-tab-pane is-hidden';
    settingsTabPanes.set('CATEGORIES', categoriesPane);

    const catManageCard = document.createElement('div');
    catManageCard.className = 'surface-card settings-group';

    const cmHeading = document.createElement('h2');
    cmHeading.className = 'section-title';
    setCatHeading = cmHeading;

    const cTargetRow = document.createElement('div');
    cTargetRow.className = 'row-wrap';
    catTargetRow = cTargetRow;

    const cEditRow = document.createElement('div');
    cEditRow.className = 'row-inline';
    const cEditInput = document.createElement('input');
    cEditInput.type = 'text';
    cEditInput.maxLength = 24;
    cEditInput.className = 'text-input';
    cEditInput.dataset.key = 'CAT_EDIT_NAME_INPUT';
    catEditNameInput = cEditInput;

    const cEditSave = document.createElement('button');
    cEditSave.type = 'button';
    cEditSave.className = 'chip-btn is-active';
    cEditSave.dataset.key = 'CAT_EDIT_SAVE';
    catEditSaveBtn = cEditSave;

    const cDelete = document.createElement('button');
    cDelete.type = 'button';
    cDelete.className = 'danger-btn';
    cDelete.dataset.key = 'CAT_DELETE';
    catDeleteBtn = cDelete;

    cEditRow.append(cEditInput, cEditSave, cDelete);

    const ciHeading = document.createElement('div');
    ciHeading.className = 'mini-meta';
    setCatIconHeading = ciHeading;

    const ciGrid = document.createElement('div');
    ciGrid.className = 'cat-icon-grid';
    for (const ic of CATEGORY_ICON_SPECS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-icon-btn';
      btn.dataset.key = ic.key;
      btn.setAttribute('aria-label', ic.id);
      btn.textContent = CATEGORY_ICON_SYMBOLS[ic.id];
      btn.addEventListener('click', () => {
        const lang = latestSnapshot.settings.language;
        if (uiState.categoryIconTarget === 'ADD' || (catAddNameInput?.value.trim().length ?? 0) > 0) {
          uiState.pendingAddIconId = ic.id;
          renderAll(latestSnapshot);
        } else {
          uiState.pendingAddIconId = ic.id;
          void core.setCategoryIcon(uiState.editingCategoryId, ic.id).then((ok) => {
            if (ok) {
              setToast(lang === 'EN' ? 'Updated category icon.' : 'Đã đổi biểu tượng nhóm.');
            }
          });
        }
      });
      ciGrid.appendChild(btn);
      catIconButtons.set(ic.id, btn);
    }

    catManageCard.append(cmHeading, cTargetRow, cEditRow, ciHeading, ciGrid);

    const catAddCard = document.createElement('div');
    catAddCard.className = 'surface-card settings-group';

    const cAddRow = document.createElement('div');
    cAddRow.className = 'row-inline';
    const cAddInput = document.createElement('input');
    cAddInput.type = 'text';
    cAddInput.maxLength = 24;
    cAddInput.className = 'text-input';
    cAddInput.dataset.key = 'CAT_ADD_NAME_INPUT';
    catAddNameInput = cAddInput;

    const cAddBtn = document.createElement('button');
    cAddBtn.type = 'button';
    cAddBtn.className = 'chip-btn is-active';
    cAddBtn.dataset.key = 'CAT_ADD_SUBMIT';
    catAddSubmitBtn = cAddBtn;

    cAddRow.append(cAddInput, cAddBtn);

    const cResetBtn = document.createElement('button');
    cResetBtn.type = 'button';
    cResetBtn.className = 'secondary-btn';
    cResetBtn.dataset.key = 'CAT_RESET_DEFAULTS';
    catResetBtn = cResetBtn;

    catAddCard.append(cAddRow, cResetBtn);
    categoriesPane.append(catManageCard, catAddCard);

    const dataPane = document.createElement('div');
    dataPane.className = 'settings-tab-pane is-hidden';
    settingsTabPanes.set('DATA', dataPane);

    const geminiCard = document.createElement('div');
    geminiCard.className = 'surface-card settings-group';
    const gemHeading = document.createElement('h2');
    gemHeading.className = 'section-title';
    setAiHeading = gemHeading;
    const gemRow = document.createElement('div');
    gemRow.className = 'row-inline';
    const gemInput = document.createElement('input');
    gemInput.type = 'password';
    gemInput.className = 'text-input';
    gemInput.dataset.key = 'GEMINI_KEY_INPUT';
    geminiKeyInput = gemInput;

    const gemSave = document.createElement('button');
    gemSave.type = 'button';
    gemSave.className = 'chip-btn is-active';
    gemSave.dataset.key = 'GEMINI_KEY_SAVE';
    geminiSaveBtn = gemSave;

    const gemClear = document.createElement('button');
    gemClear.type = 'button';
    gemClear.className = 'chip-btn';
    gemClear.dataset.key = 'GEMINI_KEY_CLEAR';
    geminiClearBtn = gemClear;

    gemRow.append(gemInput, gemSave, gemClear);
    const gemStatus = document.createElement('div');
    gemStatus.className = 'mini-meta';
    geminiStatusEl = gemStatus;
    geminiCard.append(gemHeading, gemRow, gemStatus);

    const backupCard = document.createElement('div');
    backupCard.className = 'surface-card settings-group';
    const bkpHeading = document.createElement('h2');
    bkpHeading.className = 'section-title';
    setBackupHeading = bkpHeading;

    const expBtn = document.createElement('button');
    expBtn.type = 'button';
    expBtn.className = 'primary-btn';
    expBtn.dataset.key = 'BACKUP_EXPORT_JSON';
    backupExportBtn = expBtn;

    const modeRow = document.createElement('div');
    modeRow.className = 'row-inline';
    const mMerge = document.createElement('button');
    mMerge.type = 'button';
    mMerge.className = 'secondary-btn';
    mMerge.dataset.key = 'BACKUP_IMPORT_MODE_MERGE';
    mergeModeBtn = mMerge;

    const mReplace = document.createElement('button');
    mReplace.type = 'button';
    mReplace.className = 'secondary-btn';
    mReplace.dataset.key = 'BACKUP_IMPORT_MODE_REPLACE';
    replaceModeBtn = mReplace;
    modeRow.append(mMerge, mReplace);

    const impBtn = document.createElement('button');
    impBtn.type = 'button';
    impBtn.className = 'secondary-btn';
    impBtn.dataset.key = 'BACKUP_IMPORT_JSON';
    backupImportBtn = impBtn;

    const shareBkpBtn = document.createElement('button');
    shareBkpBtn.type = 'button';
    shareBkpBtn.className = 'secondary-btn';
    shareBkpBtn.textContent = 'Chia sẻ sao lưu (Zalo / Drive)';
    shareBackupBtnEl = shareBkpBtn;

    const bkpModeHint = document.createElement('div');
    bkpModeHint.className = 'backup-mode-hint';
    backupModeHintEl = bkpModeHint;

    backupCard.append(bkpHeading, expBtn, shareBkpBtn, modeRow, bkpModeHint, impBtn);

    const safCard = document.createElement('div');
    safCard.className = isNativeAndroid()
      ? 'surface-card settings-group is-hidden'
      : 'surface-card settings-group';
    const safBtn = document.createElement('button');
    safBtn.type = 'button';
    safBtn.className = 'secondary-btn';
    safBtn.dataset.key = 'SAFARI_GUIDE_TOGGLE';
    safariToggleBtn = safBtn;

    const safSteps = document.createElement('div');
    safSteps.className = 'is-hidden';
    safariStepsCard = safSteps;
    const safOl = document.createElement('ol');
    safOl.className = 'safari-steps';
    safariOlEl = safOl;
    safSteps.appendChild(safOl);
    safCard.append(safBtn, safSteps);

    const privNote = document.createElement('div');
    privNote.className = 'privacy-note';
    privacyNoteEl = privNote;

    const settingsStoreLink = document.createElement('a');
    settingsStoreLink.className = 'store-home-link';
    settingsStoreLink.href = SUPPORT_HOME_URL;
    settingsStoreLink.target = '_blank';
    settingsStoreLink.rel = 'noopener noreferrer';
    settingsStoreLinkEl = settingsStoreLink;

    const verNote = document.createElement('div');
    verNote.className = 'mini-meta';
    verNote.style.textAlign = 'center';
    verNote.style.padding = '2px 0';
    verNote.textContent = 'SnapChi v1.3';

    const licCard = document.createElement('div');
    licCard.className = 'surface-card settings-group is-hidden';
    licenseCardEl = licCard;
    const licHeading = document.createElement('h2');
    licHeading.className = 'section-title';
    licenseHeadingEl = licHeading;
    const licStatus = document.createElement('div');
    licStatus.className = 'mini-meta';
    licenseStatusEl = licStatus;
    const licRow = document.createElement('div');
    licRow.className = 'row-inline';
    licenseRowEl = licRow;
    const licInput = document.createElement('input');
    licInput.type = 'text';
    licInput.maxLength = 32;
    licInput.className = 'text-input';
    licInput.autocomplete = 'off';
    licInput.spellcheck = false;
    licenseInputEl = licInput;
    const licBtn = document.createElement('button');
    licBtn.type = 'button';
    licBtn.className = 'chip-btn is-active';
    licenseActivateBtnEl = licBtn;
    const handleUnlockAttempt = (rawVal: string): void => {
      const lang = latestSnapshot.settings.language;
      const res = activateLicenseKey(rawVal);
      if (res.ok) {
        if (licenseInputEl) licenseInputEl.value = '';
        if (trialModalInputEl) trialModalInputEl.value = '';
        trialModalOpen = false;
        renderAll(latestSnapshot);
        setToast(
          lang === 'EN'
            ? `Unlocked full version (${res.key}).`
            : `Đã mở khóa bản đầy đủ (${res.key})!`
        );
      } else {
        setToast(lang === 'EN' ? res.errorEn : res.errorVi);
      }
    };
    licBtn.addEventListener('click', () => handleUnlockAttempt(licInput.value));
    licRow.append(licInput, licBtn);

    const licContactRow = document.createElement('div');
    licContactRow.className = 'support-links-row';
    licenseContactRowEl = licContactRow;
    const licZalo = document.createElement('a');
    licZalo.className = 'support-link-btn is-zalo';
    licZalo.href = SUPPORT_ZALO_URL;
    licZalo.target = '_blank';
    licZalo.rel = 'noopener noreferrer';
    licenseZaloLinkEl = licZalo;
    const licMsg = document.createElement('a');
    licMsg.className = 'support-link-btn is-messenger';
    licMsg.href = SUPPORT_MESSENGER_URL;
    licMsg.target = '_blank';
    licMsg.rel = 'noopener noreferrer';
    licenseMsgLinkEl = licMsg;
    licContactRow.append(licZalo, licMsg);

    licCard.append(licHeading, licStatus, licRow, licContactRow);

    dataPane.append(licCard, geminiCard, backupCard, safCard, privNote, settingsStoreLink, verNote);
    setPanel.append(setTabBar, displayPane, categoriesPane, dataPane);

    const tModal = document.createElement('div');
    tModal.className = 'trial-modal-backdrop is-hidden';
    tModal.setAttribute('role', 'dialog');
    tModal.setAttribute('aria-modal', 'true');
    tModal.addEventListener('click', (ev) => {
      if (ev.target === tModal) {
        trialModalOpen = false;
        renderAll(latestSnapshot);
      }
    });
    trialModalEl = tModal;
    const tCard = document.createElement('div');
    tCard.className = 'trial-modal-card';
    const tTitle = document.createElement('h3');
    tTitle.className = 'trial-modal-title';
    trialModalTitleEl = tTitle;
    const tDesc = document.createElement('p');
    tDesc.className = 'trial-modal-desc';
    trialModalDescEl = tDesc;
    const tBenefits = document.createElement('ul');
    tBenefits.className = 'trial-benefits';
    trialModalBenefitsEl = tBenefits;
    const tSupportRow = document.createElement('div');
    tSupportRow.className = 'support-links-row';
    const tZalo = document.createElement('a');
    tZalo.className = 'support-link-btn is-zalo';
    tZalo.href = SUPPORT_ZALO_URL;
    tZalo.target = '_blank';
    tZalo.rel = 'noopener noreferrer';
    trialModalZaloLinkEl = tZalo;
    const tMsg = document.createElement('a');
    tMsg.className = 'support-link-btn is-messenger';
    tMsg.href = SUPPORT_MESSENGER_URL;
    tMsg.target = '_blank';
    tMsg.rel = 'noopener noreferrer';
    trialModalMsgLinkEl = tMsg;
    tSupportRow.append(tZalo, tMsg);
    const tStoreLink = document.createElement('a');
    tStoreLink.className = 'store-home-link';
    tStoreLink.href = SUPPORT_HOME_URL;
    tStoreLink.target = '_blank';
    tStoreLink.rel = 'noopener noreferrer';
    trialModalStoreLinkEl = tStoreLink;
    const tInput = document.createElement('input');
    tInput.type = 'text';
    tInput.maxLength = 32;
    tInput.className = 'text-input';
    tInput.autocomplete = 'off';
    tInput.spellcheck = false;
    trialModalInputEl = tInput;
    const tActions = document.createElement('div');
    tActions.className = 'trial-modal-actions';
    const tUnlock = document.createElement('button');
    tUnlock.type = 'button';
    tUnlock.className = 'primary-btn';
    tUnlock.addEventListener('click', () => handleUnlockAttempt(tInput.value));
    trialModalUnlockBtnEl = tUnlock;
    const tClose = document.createElement('button');
    tClose.type = 'button';
    tClose.className = 'secondary-btn';
    tClose.addEventListener('click', () => {
      trialModalOpen = false;
      renderAll(latestSnapshot);
    });
    trialModalCloseBtnEl = tClose;
    tActions.append(tUnlock, tClose);
    tCard.append(tTitle, tDesc, tBenefits, tSupportRow, tStoreLink, tInput, tActions);
    tModal.appendChild(tCard);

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
    bgFileInputEl = bFileInput;

    const kFileInput = document.createElement('input');
    kFileInput.type = 'file';
    kFileInput.hidden = true;
    kFileInput.accept = '.json,application/json';
    kFileInput.dataset.testid = 'backup-file-input';

    lcd.append(
      topBar,
      toastEl,
      iosBanner,
      trialStrip,
      capPanel,
      histPanel,
      sumHandle.element,
      setPanel,
      tModal,
      gFileInput,
      bFileInput,
      kFileInput
    );
    shell.appendChild(lcd);

    const guide = document.createElement('aside');
    guide.className = 'guide-dock is-hidden';
    guide.setAttribute('aria-label', 'Quick Tips');
    const guideTitle = document.createElement('h2');
    guideTitleEl = guideTitle;
    const guideUl = document.createElement('ul');
    guideListEl = guideUl;
    guide.append(guideTitle, guideUl);
    guideDockEl = guide;

    stage.append(shell, guide);
    root.appendChild(stage);

    viewfinder = createViewfinderController(canvas, (camStatus) => {
      if (camStatus === 'DENIED') {
        cameraDenied = true;
        camDeniedCount += 1;
        const isEn = latestSnapshot.settings.language === 'EN';
        camLibBtn.textContent = isEn ? 'Pick from Library' : 'Chọn từ Thư viện';
        if (isIosWeb()) {
          camDeniedMsg.textContent = isEn
            ? 'Camera blocked on iPhone — open Settings → Safari → Camera → Allow, or pick from Library.'
            : 'Chưa có quyền Máy ảnh trên iPhone — vào Cài đặt → Safari → Camera → Cho phép (rồi tải lại), hoặc chọn ảnh từ Thư viện.';
          camRetryBtn.textContent = isEn ? 'Retry' : 'Thử lại';
        } else if (camDeniedCount >= 2) {
          camDeniedMsg.textContent = isEn
            ? 'Camera blocked — open Settings → Apps → SnapChi → Permissions → Camera.'
            : 'Máy đã khóa hỏi lại — vào Cài đặt → Ứng dụng → SnapChi → Quyền → Máy ảnh để bật.';
          camRetryBtn.textContent = isEn ? 'Retry' : 'Thử lại';
        } else {
          camDeniedMsg.textContent = isEn
            ? 'Camera permission denied — tap Allow or pick a photo from Library.'
            : 'Bạn đã từ chối quyền Máy ảnh — bấm để bật lại hoặc chọn ảnh sẵn từ Thư viện.';
          camRetryBtn.textContent = isEn ? 'Allow camera' : 'Bật lại quyền';
        }
        camDeniedBanner.classList.remove('is-hidden');
      } else {
        cameraDenied = false;
        camDeniedCount = 0;
        camDeniedBanner.classList.add('is-hidden');
      }
    });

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
      const lang = latestSnapshot.settings.language;
      void cropFileToSquareDataUrl(file)
        .then((squareUrl) => {
          uiState.draftImageDataUrl = squareUrl;
          uiState.captureStage = 'COMPOSE';
          renderAll(latestSnapshot);
          setToast(lang === 'EN' ? 'Selected photo from library.' : 'Đã chọn ảnh từ thư viện.');
        })
        .catch(() =>
          setToast(lang === 'EN' ? 'Could not read selected image.' : 'Không thể đọc ảnh đã chọn.')
        );
    });

    shutterBtn.addEventListener('click', () => {
      if (!viewfinder) return;
      const lang = latestSnapshot.settings.language;
      if (cameraDenied && (isNativeAndroid() || isIosWeb())) {
        camDeniedBanner.classList.remove('is-hidden');
        setToast(
          lang === 'EN'
            ? 'Camera permission needed — allow camera or tap Library.'
            : 'Chưa có quyền Máy ảnh — bấm "Bật lại quyền" hoặc chọn ảnh từ Thư viện.'
        );
        return;
      }
      uiState.draftImageDataUrl = viewfinder.captureCleanSquare();
      uiState.captureStage = 'COMPOSE';
      audio.playBeep();
      renderAll(latestSnapshot);
      setToast(
        lang === 'EN'
          ? 'Captured photo. Enter amount and note.'
          : 'Đã chụp ảnh, nhập số tiền và ghi chú.'
      );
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
      const lang = latestSnapshot.settings.language;
      const t = getUiText(lang);
      const endpointParam = new URLSearchParams(window.location.search).get('ocrEndpoint');
      ocrScanBtn.disabled = true;
      ocrScanBtn.textContent = t.ocrScanning;
      void core
        .scanReceipt(uiState.draftImageDataUrl, {
          ocrEndpoint: endpointParam,
          timeoutMs: endpointParam ? 1200 : 15000
        })
        .then((outcome) => {
          if (outcome.ok) {
            amtInput.value = core.formatCompactVnd(outcome.data.amount);
            ntInput.value = outcome.data.note;
            const validCat = latestSnapshot.settings.categories.some(
              (c) => c.id === outcome.data.category
            );
            uiState.selectedCategory = validCat ? outcome.data.category : 'OTHER';
            renderAll(latestSnapshot);
            setToast(lang === 'EN' ? 'Receipt scanned.' : 'Đã đọc hóa đơn tự động.');
          } else {
            setToast(outcome.messageVi);
          }
        })
        .finally(() => {
          if (ocrScanBtn) {
            ocrScanBtn.disabled = false;
            ocrScanBtn.textContent = `✨ ${getUiText(latestSnapshot.settings.language).ocrScan}`;
          }
        });
    });

    saveBtn.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      if (!canSaveMoreExpenses(latestSnapshot.expenses.length)) {
        trialModalReason = 'LIMIT';
        trialModalOpen = true;
        renderAll(latestSnapshot);
        return;
      }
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
          setToast(lang === 'EN' ? `Saved ${parsed.fullLabel}.` : `Đã lưu ${parsed.fullLabel}.`);
        });
    });

    dlBtn.addEventListener('click', () => {
      const t = getUiText(latestSnapshot.settings.language);
      const parsed = core.parseAmountInput(amtInput.value);
      const compact = parsed.ok ? parsed.compactLabel : '';
      const noteClean = ntInput.value.trim();
      void bakePhotoWithCaption(
        uiState.draftImageDataUrl,
        compact,
        noteClean,
        uiState.captionPosition
      ).then((baked) => {
        void saveOrShareImage(baked, `snapchi-${Date.now()}.jpg`, 'SAVE', 'SnapChi').then((res) => {
          if (res === 'CANCELLED') return;
          const isEn = latestSnapshot.settings.language === 'EN';
          if (res === 'GALLERY') {
            setToast(
              isEn
                ? 'Saved to Gallery (SnapChi album).'
                : 'Đã lưu vào Thư viện ảnh (Album SnapChi).'
            );
          } else if (res === 'IOS_SHARE') {
            setToast(
              isEn
                ? 'Choose "Save Image" in the share sheet to save to Photos.'
                : 'Chọn "Lưu hình ảnh" trong bảng Chia sẻ để lưu vào Ảnh.'
            );
          } else if (res === 'DOCUMENTS') {
            setToast(
              isEn
                ? 'Saved in Documents/SnapChi · Tap Share to send'
                : 'Đã lưu ở Tài liệu/SnapChi · Bấm Chia sẻ để gửi Zalo'
            );
          } else {
            setToast(t.toastSavedPhoto);
          }
        });
      });
    });

    sharePhotoBtn.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      const parsed = core.parseAmountInput(amtInput.value);
      const compact = parsed.ok ? parsed.compactLabel : '';
      const noteClean = ntInput.value.trim();
      void bakePhotoWithCaption(
        uiState.draftImageDataUrl,
        compact,
        noteClean,
        uiState.captionPosition
      ).then((baked) => {
        void saveOrShareImage(baked, `snapchi-${Date.now()}.jpg`, 'SHARE', 'SnapChi').then((res) => {
          if (res === 'CANCELLED') return;
          setToast(
            res === 'SHARED'
              ? lang === 'EN'
                ? 'Opened share sheet.'
                : 'Đã mở chia sẻ ảnh SnapChi.'
              : lang === 'EN'
                ? 'Saved photo.'
                : 'Đã lưu ảnh SnapChi.'
          );
        });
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
      const validCat = latestSnapshot.settings.categories.some((c) => c.id === target.category);
      editCatSelect.value = validCat ? target.category : 'OTHER';
      editCapSelect.value = target.captionPosition;
      uiState.isEditingExpense = true;
      renderAll(latestSnapshot);
    });

    eSave.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      const target = getActiveHistoryExpense(latestSnapshot);
      if (!target || !editAmountInput || !editNoteInput || !editCatSelect || !editCapSelect) return;
      const parsed = core.parseAmountInput(editAmountInput.value);
      if (!parsed.ok) {
        setToast(parsed.error);
        return;
      }
      const nextNote = editNoteInput.value.trim();
      const nextCat = editCatSelect.value;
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
          setToast(
            lang === 'EN' ? `Updated ${parsed.fullLabel}.` : `Đã cập nhật ${parsed.fullLabel}.`
          );
        });
    });

    eCancel.addEventListener('click', () => {
      uiState.isEditingExpense = false;
      renderAll(latestSnapshot);
    });

    hDlBtn.addEventListener('click', () => {
      const t = getUiText(latestSnapshot.settings.language);
      const target = getActiveHistoryExpense(latestSnapshot);
      if (!target) {
        setToast(t.toastNoExpenseSelected);
        return;
      }
      void saveOrShareImage(
        target.bakedImageDataUrl || target.imageDataUrl,
        `snapchi-${target.id}.jpg`,
        'SAVE',
        'SnapChi'
      ).then((res) => {
        if (res === 'CANCELLED') return;
        const isEn = latestSnapshot.settings.language === 'EN';
        if (res === 'GALLERY') {
          setToast(
            isEn
              ? 'Saved to Gallery (SnapChi album).'
              : 'Đã lưu vào Thư viện ảnh (Album SnapChi).'
          );
        } else if (res === 'IOS_SHARE') {
          setToast(
            isEn
              ? 'Choose "Save Image" in the share sheet to save to Photos.'
              : 'Chọn "Lưu hình ảnh" trong bảng Chia sẻ để lưu vào Ảnh.'
          );
        } else if (res === 'DOCUMENTS') {
          setToast(
            isEn
              ? 'Saved in Documents/SnapChi · Tap Share to send'
              : 'Đã lưu ở Tài liệu/SnapChi · Bấm Chia sẻ để gửi Zalo'
          );
        } else {
          setToast(t.toastSavedPhoto);
        }
      });
    });

    hDelBtn.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      const target = getActiveHistoryExpense(latestSnapshot);
      if (!target) return;
      void core.deleteExpense(target.id).then(() => {
        uiState.selectedGridExpenseId = null;
        uiState.isEditingExpense = false;
        renderAll(core.getSnapshot());
        setToast(lang === 'EN' ? 'Deleted expense.' : 'Đã xóa khoản chi tiêu.');
      });
    });

    const switchLanguage = (nextLang: AppLanguage): void => {
      void core.setLanguage(nextLang).then(() => {
        setToast(getUiText(nextLang).toastReady);
      });
    };
    lVi.addEventListener('click', () => switchLanguage('VI'));
    lEn.addEventListener('click', () => switchLanguage('EN'));

    sCycleSave.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      const parsed = Number.parseInt(sCycleInput.value.trim(), 10);
      if (Number.isNaN(parsed)) {
        setToast(
          lang === 'EN' ? 'Please enter cycle day 1–28.' : 'Vui lòng nhập ngày đầu kỳ từ 1 đến 28.'
        );
        return;
      }
      void core.setCycleStartDay(parsed).then((savedDay) => {
        sCycleInput.value = String(savedDay);
        setToast(
          lang === 'EN'
            ? `Saved cycle start day ${savedDay}.`
            : `Đã lưu ngày đầu kỳ là ngày ${savedDay}.`
        );
      });
    });

    cEditInput.addEventListener('focus', () => {
      uiState.categoryIconTarget = 'EDIT';
    });

    cAddInput.addEventListener('focus', () => {
      uiState.categoryIconTarget = 'ADD';
      renderAll(latestSnapshot);
    });
    cAddInput.addEventListener('input', () => {
      uiState.categoryIconTarget = cAddInput.value.trim().length > 0 ? 'ADD' : 'EDIT';
    });

    cEditSave.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      void core.renameCategory(uiState.editingCategoryId, cEditInput.value).then((res) => {
        if (res.ok) {
          setToast(lang === 'EN' ? 'Renamed category.' : 'Đã đổi tên nhóm.');
        } else {
          setToast(res.error);
        }
      });
    });

    cDelete.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      void core.deleteCategory(uiState.editingCategoryId).then((res) => {
        if (res.ok) {
          uiState.categoryIconTarget = 'EDIT';
          renderAll(core.getSnapshot());
          setToast(
            lang === 'EN'
              ? `Deleted category (moved ${res.reassignedCount} items to Other).`
              : `Đã xóa nhóm (chuyển ${res.reassignedCount} khoản về Khác).`
          );
        } else {
          setToast(getUiText(lang).catLockedOtherHint);
        }
      });
    });

    cAddBtn.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      void core.addCategory(cAddInput.value, uiState.pendingAddIconId).then((res) => {
        if (res.ok) {
          cAddInput.value = '';
          uiState.editingCategoryId = res.category.id;
          uiState.categoryIconTarget = 'EDIT';
          renderAll(core.getSnapshot());
          setToast(
            lang === 'EN'
              ? `Added category ${res.category.name}.`
              : `Đã thêm nhóm ${res.category.name}.`
          );
        } else {
          setToast(res.error);
        }
      });
    });

    cResetBtn.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      void core.resetCategoriesToDefault().then(() => {
        uiState.categoryIconTarget = 'EDIT';
        renderAll(core.getSnapshot());
        setToast(
          lang === 'EN' ? 'Restored 5 default categories.' : 'Đã khôi phục 5 nhóm mặc định.'
        );
      });
    });

    bgUpBtn.addEventListener('click', () => bFileInput.click());
    bFileInput.addEventListener('change', () => {
      const file = bFileInput.files?.[0];
      bFileInput.value = '';
      if (!file) return;
      const t = getUiText(latestSnapshot.settings.language);
      void cropFileToSquareDataUrl(file).then((bgUrl) => {
        void core.setCustomBackground(bgUrl).then(() => {
          setToast(t.toastSavedBg);
        });
      });
    });

    bgResBtn.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      void core.setCustomBackground(null).then(() => {
        setToast(lang === 'EN' ? 'Restored default background.' : 'Đã khôi phục hình nền mặc định.');
      });
    });

    gemSave.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      const val = gemInput.value.trim();
      void core.setGeminiApiKey(val).then(() => {
        gemInput.value = '';
        setToast(lang === 'EN' ? 'Saved AI key locally.' : 'Đã lưu mã AI trên máy.');
      });
    });

    gemClear.addEventListener('click', () => {
      const lang = latestSnapshot.settings.language;
      void core.setGeminiApiKey('').then(() => {
        gemInput.value = '';
        setToast(lang === 'EN' ? 'Cleared AI key.' : 'Đã xóa mã AI.');
      });
    });

    expBtn.addEventListener('click', () => {
      if (!canExportBackup()) {
        trialModalReason = 'BACKUP';
        trialModalOpen = true;
        renderAll(latestSnapshot);
        return;
      }
      const t = getUiText(latestSnapshot.settings.language);
      const jsonStr = core.exportBackupJson();
      const dayTag = new Date(latestSnapshot.simTime).toISOString().slice(0, 10);
      void saveOrShareTextFile(jsonStr, `snapchi-backup-${dayTag}.json`, 'SAVE', 'SnapChi Backup').then((res) => {
        if (res === 'DOCUMENTS') {
          const isEn = latestSnapshot.settings.language === 'EN';
          setToast(
            isEn
              ? 'Saved .json in Documents/SnapChi · Tap Share to back up'
              : 'Đã lưu .json ở Tài liệu/SnapChi · Bấm Chia sẻ để gửi'
          );
        } else {
          setToast(t.toastExportedJson);
        }
      });
    });

    shareBkpBtn.addEventListener('click', () => {
      if (!canExportBackup()) {
        trialModalReason = 'BACKUP';
        trialModalOpen = true;
        renderAll(latestSnapshot);
        return;
      }
      const lang = latestSnapshot.settings.language;
      const jsonStr = core.exportBackupJson();
      const dayTag = new Date(latestSnapshot.simTime).toISOString().slice(0, 10);
      void saveOrShareTextFile(jsonStr, `snapchi-backup-${dayTag}.json`, 'SHARE', 'SnapChi Backup').then((res) => {
        if (res === 'CANCELLED') return;
        setToast(
          res === 'SHARED'
            ? lang === 'EN'
              ? 'Opened backup share sheet.'
              : 'Đã mở chia sẻ tệp sao lưu.'
            : lang === 'EN'
              ? 'Exported .json backup file.'
              : 'Đã xuất tệp sao lưu .json.'
        );
      });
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
          const nextSnap = core.getSnapshot();
          uiState.gridPage = 0;
          uiState.selectedGridExpenseId = null;
          ensureValidUiCategories(nextSnap);
          renderAll(nextSnap);
          const nextLang = nextSnap.settings.language;
          if (res.importedCount > 0 || res.totalCount >= 0) {
            setToast(
              nextLang === 'EN'
                ? `Restored ${res.importedCount} items (total ${res.totalCount}).`
                : `Đã khôi phục ${res.importedCount} khoản (tổng ${res.totalCount}).`
            );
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

    unregisterBack = registerAndroidBackHandler(() => {
      if (trialModalOpen) {
        trialModalOpen = false;
        renderAll(latestSnapshot);
        return true;
      }
      if (uiState.guideOpen) {
        uiState.guideOpen = false;
        renderAll(latestSnapshot);
        return true;
      }
      if (uiState.activeView !== 'CAPTURE') {
        uiState.activeView = 'CAPTURE';
        uiState.isEditingExpense = false;
        renderAll(latestSnapshot);
        return true;
      }
      if (uiState.captureStage === 'COMPOSE') {
        uiState.captureStage = 'VIEWFINDER';
        renderAll(latestSnapshot);
        return true;
      }
      return false;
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
      if (unregisterBack) {
        unregisterBack();
        unregisterBack = null;
      }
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
