import type {
  AppLanguage,
  BuiltinCategoryId,
  CategoryDefinition,
  CategoryIconId,
  SpendingMarkerId,
  ThemeId,
} from '../types.ts';

export const BUILTIN_CATEGORY_DEFAULTS: ReadonlyArray<{
  id: BuiltinCategoryId;
  vi: string;
  en: string;
  iconId: CategoryIconId;
  deletable: boolean;
}> = [
  { id: 'FOOD', vi: 'Ăn uống', en: 'Food', iconId: 'FOOD_BOWL', deletable: true },
  {
    id: 'SHOPPING',
    vi: 'Mua sắm',
    en: 'Shopping',
    iconId: 'SHOPPING_BAG',
    deletable: true,
  },
  { id: 'TRANSPORT', vi: 'Đi lại', en: 'Transport', iconId: 'SCOOTER', deletable: true },
  {
    id: 'BUBBLE_TEA',
    vi: 'Trà sữa',
    en: 'Bubble Tea',
    iconId: 'MILK_TEA',
    deletable: true,
  },
  { id: 'OTHER', vi: 'Khác', en: 'Other', iconId: 'STAR', deletable: false },
];

export const CATEGORY_ICON_SYMBOLS: Record<CategoryIconId, string> = {
  FOOD_BOWL: '🍜',
  MILK_TEA: '🧋',
  SHOPPING_BAG: '🛍️',
  SCOOTER: '🛵',
  COFFEE: '☕',
  BOOK: '📚',
  COSMETIC: '💄',
  GIFT: '🎁',
  PASTEL_DOT: '●',
  STAR: '★',
  MINI_HEART: '♡',
  FLOWER: '✿',
};

export const SPENDING_MARKER_SYMBOLS: Record<SpendingMarkerId, string> = {
  DOT: '●',
  STAR: '★',
  FLOWER: '✿',
  SPARKLE: '✦',
  BOW: '🎀',
};

const WEEKDAY_HEADERS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const WEEKDAY_HEADERS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function getWeekdayHeaders(
  lang: AppLanguage
): readonly [string, string, string, string, string, string, string] {
  return lang === 'EN' ? WEEKDAY_HEADERS_EN : WEEKDAY_HEADERS_VI;
}

export function getAmountPlaceholder(lang: AppLanguage): string {
  return lang === 'EN' ? 'Amount' : 'Nhập số tiền';
}

export function resolveCategoryLabel(
  cat: Pick<CategoryDefinition, 'id' | 'name' | 'isBuiltin' | 'isCustomName'>,
  lang: AppLanguage
): string {
  if (cat.isBuiltin && !cat.isCustomName) {
    const builtin = BUILTIN_CATEGORY_DEFAULTS.find((item) => item.id === cat.id);
    if (builtin) {
      return lang === 'EN' ? builtin.en : builtin.vi;
    }
  }
  return cat.name;
}

interface UiTextDictionary {
  appTitle: string;
  topTodayPrefix: string;
  themeCycleAria: string;
  settingsAria: string;
  guideAria: string;
  toastReady: string;
  vfLibrary: string;
  vfShutterAria: string;
  vfFlip: string;
  vfSwipeFeed: string;
  vfOpenGrid: string;
  capCenter: string;
  capBottom: string;
  ocrScan: string;
  ocrScanning: string;
  notePlaceholder: string;
  saveExpense: string;
  downloadPhoto: string;
  retakePhoto: string;
  histFeedTab: string;
  histGridTab: string;
  feedPrev: string;
  feedNext: string;
  feedEmpty: string;
  feedCounterEmpty: string;
  gridAllMonth: string;
  gridBackCalendar: string;
  gridPagePrev: string;
  gridPageNext: string;
  gridEmpty: string;
  histEdit: string;
  histDownload: string;
  histDelete: string;
  histEditNotePlaceholder: string;
  histEditSave: string;
  histEditCancel: string;
  sumTabToday: string;
  sumTabWeek: string;
  sumTabMonth: string;
  sumTabReview: string;
  sumMottoToggleAria: string;
  sumMottoPlaceholder: string;
  sumMottoSave: string;
  sumAlarmAck: string;
  sumTodayTotalLabel: string;
  sumSmallWinTitle: string;
  sumSmallWinPlaceholder: string;
  sumSmallWinAddAria: string;
  sumSmallWinEmpty: string;
  sumTodayExpensesEmpty: string;
  sumWeekPrev: string;
  sumWeekToday: string;
  sumWeekNext: string;
  sumRedDayModeOn: string;
  sumRedDayModeOff: string;
  sumMonthTotalPrefix: string;
  sumMonthTapHint: string;
  sumReviewTitle: string;
  sumStatTotal: string;
  sumStatRecordedDays: string;
  sumStatWithinBudget: string;
  sumStatStreak: string;
  sumMoreOpen: string;
  sumMoreClose: string;
  sumCycleLabel: string;
  sumCyclePlaceholder: string;
  sumCycleSave: string;
  sumBudgetSave: string;
  sumFilterAll: string;
  sumFilterToday: string;
  settingsTabDisplay: string;
  settingsTabCategories: string;
  settingsTabData: string;
  setLangTitle: string;
  setThemeTitle: string;
  setBgTitle: string;
  setBgUpload: string;
  setBgReset: string;
  setCycleTitle: string;
  setMarkerTitle: string;
  setCatManageTitle: string;
  setCatEditPlaceholder: string;
  setCatEditSave: string;
  setCatDelete: string;
  setCatIconTitle: string;
  setCatAddPlaceholder: string;
  setCatAddSubmit: string;
  setCatResetDefaults: string;
  setAiTitle: string;
  setAiPlaceholder: string;
  setAiSave: string;
  setAiClear: string;
  setBackupTitle: string;
  setBackupExport: string;
  setBackupMerge: string;
  setBackupReplace: string;
  setBackupImport: string;
  setSafariToggle: string;
  safariSteps: string[];
  guideTitle: string;
  guideTips: string[];
  themes: Record<ThemeId, string>;
  dayLabel: string;
  daysUnit: string;
  currentStreakPrefix: string;
  filterSummaryPrefix: string;
  langViLabel: string;
  langEnLabel: string;
  statusEmpty: string;
  statusOverDaily: string;
  statusKeepWallet: string;
  statusRedDay: string;
  monthHeadingPrefix: string;
  cycleHeadingPrefix: string;
  weekCurrentLabel: string;
  weekPrefix: string;
  catLockedOtherHint: string;
  catMaxLimitHint: string;
  toastSavedPhoto: string;
  toastPhotoNotReady: string;
  toastInvalidAmount: string;
  toastNoExpenseSelected: string;
  toastExportedJson: string;
  toastBackupInvalid: string;
  toastSavedBg: string;
  toastSmallWinEmpty: string;
  toastCatSelectHint: string;
}

const UI_TEXT_BY_LANG: Record<AppLanguage, UiTextDictionary> = {
  VI: {
    appTitle: 'SnapChi',
    topTodayPrefix: 'Hôm nay:',
    themeCycleAria: 'Đổi bảng màu nhanh',
    settingsAria: 'Mở cài đặt',
    guideAria: 'Mở hướng dẫn nhanh',
    toastReady: 'Sẵn sàng ghi lại khoảnh khắc chi tiêu.',
    vfLibrary: 'Thư viện',
    vfShutterAria: 'Chụp ảnh chi tiêu',
    vfFlip: 'Đổi cam',
    vfSwipeFeed: 'Vuốt lên xem nhật ký',
    vfOpenGrid: 'Lưới',
    capCenter: 'Giữa ảnh',
    capBottom: 'Góc dưới',
    ocrScan: 'Đọc hóa đơn',
    ocrScanning: 'Đang đọc hóa đơn...',
    notePlaceholder: 'Ghi chú chi tiêu...',
    saveExpense: 'Lưu chi tiêu',
    downloadPhoto: 'Lưu ảnh về máy',
    retakePhoto: 'Chụp lại',
    histFeedTab: 'Dòng thời gian',
    histGridTab: 'Lưới kỳ/tháng',
    feedPrev: 'Ảnh mới hơn',
    feedNext: 'Ảnh cũ hơn',
    feedEmpty: 'Chưa có ảnh chi tiêu nào. Hãy chụp tấm đầu tiên!',
    feedCounterEmpty: '0 / 0',
    gridAllMonth: 'Xem cả tháng',
    gridBackCalendar: 'Về lịch',
    gridPagePrev: 'Trang trước',
    gridPageNext: 'Trang sau',
    gridEmpty: 'Không có ảnh chi tiêu trong kỳ/ngày này.',
    histEdit: 'Sửa',
    histDownload: 'Tải ảnh',
    histDelete: 'Xóa',
    histEditNotePlaceholder: 'Ghi chú mới',
    histEditSave: 'Lưu sửa',
    histEditCancel: 'Hủy',
    sumTabToday: 'Hôm nay',
    sumTabWeek: 'Tuần',
    sumTabMonth: 'Tháng',
    sumTabReview: 'Nhìn lại',
    sumMottoToggleAria: 'Sửa câu nhắn động lực',
    sumMottoPlaceholder: 'Nhập câu nhắn động lực (tối đa 80 ký tự)',
    sumMottoSave: 'Lưu câu nhắn',
    sumAlarmAck: 'Đã hiểu cảnh báo',
    sumTodayTotalLabel: 'Tổng chi hôm nay',
    sumSmallWinTitle: 'Chiến thắng nhỏ hôm nay',
    sumSmallWinPlaceholder: 'Ghi lại một điều tốt đẹp hôm nay...',
    sumSmallWinAddAria: 'Thêm chiến thắng nhỏ',
    sumSmallWinEmpty: 'Chưa có chiến thắng nhỏ nào hôm nay.',
    sumTodayExpensesEmpty: 'Hôm nay chưa có khoản chi nào.',
    sumWeekPrev: '< Tuần trước',
    sumWeekToday: 'Tuần này',
    sumWeekNext: 'Tuần sau >',
    sumRedDayModeOn: 'Chấm ngày đèn đỏ ❤️: BẬT',
    sumRedDayModeOff: 'Chấm ngày đèn đỏ ❤️',
    sumMonthTotalPrefix: 'Tổng kỳ:',
    sumMonthTapHint: 'Chạm ô ngày để xem ảnh hoặc chấm ❤️ khi bật công tắc.',
    sumReviewTitle: 'Tổng kết kỳ',
    sumStatTotal: 'Tổng chi kỳ',
    sumStatRecordedDays: 'Ngày có ghi chép',
    sumStatWithinBudget: 'Ngày giữ ví tốt',
    sumStatStreak: 'Chuỗi giữ ví dài nhất',
    sumMoreOpen: 'Quản lý hạn mức, Chu kỳ & Lọc',
    sumMoreClose: 'Thu gọn Hạn mức & Lọc',
    sumCycleLabel: 'Ngày đầu kỳ (1–28)',
    sumCyclePlaceholder: '1–28',
    sumCycleSave: 'Lưu chu kỳ',
    sumBudgetSave: 'Đặt hạn mức',
    sumFilterAll: 'Tất cả',
    sumFilterToday: 'Chỉ hôm nay',
    settingsTabDisplay: 'Hiển thị & Lịch',
    settingsTabCategories: 'Nhóm chi tiêu',
    settingsTabData: 'Bản quyền & Sao lưu',
    setLangTitle: 'Ngôn ngữ hiển thị',
    setThemeTitle: 'Bảng màu giao diện',
    setBgTitle: 'Hình nền riêng',
    setBgUpload: 'Chọn ảnh nền',
    setBgReset: 'Về nền mặc định',
    setCycleTitle: 'Ngày bắt đầu chu kỳ (1–28)',
    setMarkerTitle: 'Biểu tượng ngày chi tiêu',
    setCatManageTitle: 'Quản lý nhóm chi tiêu (tối đa 12)',
    setCatEditPlaceholder: 'Đổi tên nhóm đang chọn...',
    setCatEditSave: 'Lưu tên',
    setCatDelete: 'Xóa nhóm',
    setCatIconTitle: 'Chọn biểu tượng cho nhóm',
    setCatAddPlaceholder: 'Tên nhóm mới (tối đa 24 ký tự)',
    setCatAddSubmit: '+ Thêm nhóm',
    setCatResetDefaults: 'Khôi phục mặc định',
    setAiTitle: 'Mã AI đọc hóa đơn (Groq / Google)',
    setAiPlaceholder: 'Dán mã gsk_... hoặc mã Google AI...',
    setAiSave: 'Lưu mã',
    setAiClear: 'Xóa mã',
    setBackupTitle: 'Sao lưu & Khôi phục sổ chi tiêu',
    setBackupExport: 'Tải tệp sao lưu về máy',
    setBackupMerge: 'Gộp thêm',
    setBackupReplace: 'Thay thế toàn bộ',
    setBackupImport: 'Khôi phục từ file',
    setSafariToggle: 'Cách cài ra iPhone',
    safariSteps: [
      'Nếu mở từ Zalo/Messenger, bấm dấu 3 chấm (⋯) chọn "Mở bằng Safari" trước.',
      'Trong Safari, chạm nút Chia sẻ (ô vuông mũi tên lên) rồi kéo danh sách lên trên.',
      'Chọn "Thêm vào Màn hình chính" (Add to Home Screen) → bấm "Thêm" góc phải trên.',
      'Đóng Safari, mở biểu tượng SnapChi ngoài màn hình rồi mới bắt đầu chụp & nhập mã.',
    ],
    guideTitle: 'Mẹo dùng SnapChi nhanh',
    guideTips: [
      'Chụp ngay 1 chạm ở màn chính hoặc chọn ảnh sẵn từ Thư viện.',
      'Gõ nhanh số tiền kèm đơn vị k hoặc tr, hệ thống tự định dạng tiền Việt.',
      'Lịch Tuần/Tháng căn đúng Thứ Hai đến Chủ Nhật; bật công tắc ❤️ để chấm ngày đèn đỏ.',
      'Tùy chỉnh tối đa 12 nhóm chi tiêu và đổi ngôn ngữ Việt / English bất kỳ lúc nào.',
      'Ảnh & sổ chi tiêu lưu 100% trên máy bạn, không đẩy lên mạng (chỉ gửi ảnh đọc chữ khi bạn tự gắn mã AI).',
      'Nên gửi tệp sao lưu sang Cloud của tôi trên Zalo định kỳ để đổi máy không mất ảnh.',
    ],
    themes: {
      DARK_LOCKET: 'Tối Locket',
      PASTEL_PINK: 'Hồng Pastel',
      WARM_CREAM: 'Kem Ấm',
      MINT_FRESH: 'Xanh Mint',
      SOFT_LAVENDER: 'Tím Nhạt',
    },
    dayLabel: 'Ngày',
    daysUnit: 'ngày',
    currentStreakPrefix: 'Chuỗi hiện tại:',
    filterSummaryPrefix: 'Đang lọc:',
    langViLabel: 'Tiếng Việt',
    langEnLabel: 'English',
    statusEmpty: 'Chưa ghi',
    statusOverDaily: 'Vượt mức ngày',
    statusKeepWallet: 'Giữ ví tốt',
    statusRedDay: 'Ngày đèn đỏ',
    monthHeadingPrefix: 'Tháng',
    cycleHeadingPrefix: 'Kỳ',
    weekCurrentLabel: 'Tuần này',
    weekPrefix: 'Tuần',
    catLockedOtherHint: 'Nhóm mặc định Khác được khóa bảo vệ an toàn.',
    catMaxLimitHint: 'Đã đạt giới hạn tối đa 12 nhóm chi tiêu.',
    toastSavedPhoto: 'Đã tải ảnh chi tiêu về máy.',
    toastPhotoNotReady: 'Chưa có ảnh để xử lý.',
    toastInvalidAmount: 'Vui lòng nhập số tiền hợp lệ lớn hơn 0.',
    toastNoExpenseSelected: 'Chưa chọn khoản chi tiêu.',
    toastExportedJson: 'Đã xuất tệp sao lưu .json.',
    toastBackupInvalid: 'Tệp sao lưu không hợp lệ.',
    toastSavedBg: 'Đã cập nhật ảnh nền.',
    toastSmallWinEmpty: 'Vui lòng nhập nội dung chiến thắng nhỏ.',
    toastCatSelectHint: 'Chọn một nhóm ở trên để sửa tên hoặc đổi biểu tượng.',
  },
  EN: {
    appTitle: 'SnapChi',
    topTodayPrefix: 'Today:',
    themeCycleAria: 'Cycle theme palette',
    settingsAria: 'Open settings',
    guideAria: 'Toggle quick tips',
    toastReady: 'Ready to capture your spending moment.',
    vfLibrary: 'Library',
    vfShutterAria: 'Capture spending photo',
    vfFlip: 'Flip',
    vfSwipeFeed: 'Swipe up for feed',
    vfOpenGrid: 'Grid',
    capCenter: 'Center',
    capBottom: 'Bottom',
    ocrScan: 'Scan receipt',
    ocrScanning: 'Scanning receipt...',
    notePlaceholder: 'Expense note...',
    saveExpense: 'Save expense',
    downloadPhoto: 'Save photo',
    retakePhoto: 'Retake',
    histFeedTab: 'Feed',
    histGridTab: 'Grid',
    feedPrev: 'Newer',
    feedNext: 'Older',
    feedEmpty: 'No spending photos yet. Capture your first one!',
    feedCounterEmpty: '0 / 0',
    gridAllMonth: 'All cycle',
    gridBackCalendar: 'Calendar',
    gridPagePrev: 'Prev',
    gridPageNext: 'Next',
    gridEmpty: 'No spending photos for this cycle/day.',
    histEdit: 'Edit',
    histDownload: 'Download',
    histDelete: 'Delete',
    histEditNotePlaceholder: 'Updated note',
    histEditSave: 'Save',
    histEditCancel: 'Cancel',
    sumTabToday: 'Today',
    sumTabWeek: 'Week',
    sumTabMonth: 'Month',
    sumTabReview: 'Review',
    sumMottoToggleAria: 'Edit daily motto',
    sumMottoPlaceholder: 'Enter daily motto (max 80 chars)',
    sumMottoSave: 'Save',
    sumAlarmAck: 'Dismiss',
    sumTodayTotalLabel: "Today's total",
    sumSmallWinTitle: "Today's small wins",
    sumSmallWinPlaceholder: 'Add a small win today...',
    sumSmallWinAddAria: 'Add small win',
    sumSmallWinEmpty: 'No small wins recorded today.',
    sumTodayExpensesEmpty: 'No expenses recorded today.',
    sumWeekPrev: '< Prev',
    sumWeekToday: 'This week',
    sumWeekNext: 'Next >',
    sumRedDayModeOn: 'Mark red days ❤️: ON',
    sumRedDayModeOff: 'Mark red days ❤️',
    sumMonthTotalPrefix: 'Cycle total:',
    sumMonthTapHint: 'Tap a day to view photos or toggle ❤️ when mark mode is on.',
    sumReviewTitle: 'Cycle summary',
    sumStatTotal: 'Cycle total',
    sumStatRecordedDays: 'Recorded days',
    sumStatWithinBudget: 'Within-budget days',
    sumStatStreak: 'Longest streak',
    sumMoreOpen: 'Budget, Cycle & Filters',
    sumMoreClose: 'Hide Budget & Filters',
    sumCycleLabel: 'Cycle start day (1–28)',
    sumCyclePlaceholder: '1–28',
    sumCycleSave: 'Save cycle',
    sumBudgetSave: 'Set budget',
    sumFilterAll: 'All',
    sumFilterToday: 'Today only',
    settingsTabDisplay: 'Display & Calendar',
    settingsTabCategories: 'Categories',
    settingsTabData: 'License & Backup',
    setLangTitle: 'Display language',
    setThemeTitle: 'Color theme',
    setBgTitle: 'Custom wallpaper',
    setBgUpload: 'Custom BG',
    setBgReset: 'Reset BG',
    setCycleTitle: 'Cycle start day (1–28)',
    setMarkerTitle: 'Spending day marker',
    setCatManageTitle: 'Manage categories (max 12)',
    setCatEditPlaceholder: 'Rename selected category...',
    setCatEditSave: 'Rename',
    setCatDelete: 'Delete group',
    setCatIconTitle: 'Pick category icon',
    setCatAddPlaceholder: 'New category name (max 24 chars)',
    setCatAddSubmit: '+ Add',
    setCatResetDefaults: 'Reset defaults',
    setAiTitle: 'Receipt OCR API Key (Groq / Google)',
    setAiPlaceholder: 'Paste gsk_... or Google AI key...',
    setAiSave: 'Save key',
    setAiClear: 'Clear key',
    setBackupTitle: 'Backup & Restore',
    setBackupExport: 'Save backup file',
    setBackupMerge: 'Merge',
    setBackupReplace: 'Replace all',
    setBackupImport: 'Restore from file',
    setSafariToggle: 'iPhone install guide',
    safariSteps: [
      'If opened inside Zalo/Messenger, tap ⋯ and choose "Open in Safari" first.',
      'In Safari, tap the Share button (square with upward arrow) and scroll the list up.',
      'Choose "Add to Home Screen", then tap "Add" at the top right.',
      'Close Safari and open the SnapChi Home Screen icon before snapping or entering your key.',
    ],
    guideTitle: 'SnapChi Quick Tips',
    guideTips: [
      'Capture in one tap from the viewfinder or pick an existing photo from Library.',
      'Type compact amounts with k or tr/m suffixes for instant VND formatting.',
      'Week & Month calendars align Mon to Sun; toggle ❤️ mark mode to tag red days.',
      'Customize up to 12 spending categories and switch VI / EN anytime.',
      'Photos & logs stay 100% on your device (never uploaded unless you add your own AI key).',
      'Share a backup file periodically to Zalo/Drive so you never lose photos when switching phones.',
    ],
    themes: {
      DARK_LOCKET: 'Dark Locket',
      PASTEL_PINK: 'Pastel Pink',
      WARM_CREAM: 'Warm Cream',
      MINT_FRESH: 'Mint Fresh',
      SOFT_LAVENDER: 'Soft Lavender',
    },
    dayLabel: 'Day',
    daysUnit: 'days',
    currentStreakPrefix: 'Current streak:',
    filterSummaryPrefix: 'Filtered:',
    langViLabel: 'Tiếng Việt',
    langEnLabel: 'English',
    statusEmpty: 'Empty',
    statusOverDaily: 'Over daily limit',
    statusKeepWallet: 'Within budget',
    statusRedDay: 'Red day',
    monthHeadingPrefix: 'Month',
    cycleHeadingPrefix: 'Cycle',
    weekCurrentLabel: 'This week',
    weekPrefix: 'Week',
    catLockedOtherHint: 'Default Other group is locked for data safety.',
    catMaxLimitHint: 'Reached maximum limit of 12 categories.',
    toastSavedPhoto: 'Saved photo to device.',
    toastPhotoNotReady: 'Photo is not ready yet.',
    toastInvalidAmount: 'Please enter a valid amount greater than 0.',
    toastNoExpenseSelected: 'No expense selected.',
    toastExportedJson: 'Exported .json backup file.',
    toastBackupInvalid: 'Invalid backup file.',
    toastSavedBg: 'Updated custom wallpaper.',
    toastSmallWinEmpty: 'Please enter a small win note.',
    toastCatSelectHint: 'Select a category above to rename or change its icon.',
  },
};

export function getUiText(lang: AppLanguage): UiTextDictionary {
  return UI_TEXT_BY_LANG[lang];
}
