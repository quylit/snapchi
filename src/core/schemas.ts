import { z } from 'zod';
import type {
  AppLanguage,
  AppSettings,
  BackupPayloadV1,
  BuiltinCategoryId,
  CategoryDefinition,
  CategoryIconId,
} from '../types.ts';
import { BUILTIN_CATEGORY_DEFAULTS, CATEGORY_ICON_SYMBOLS } from './i18n.ts';

export const MAX_EXPENSE_AMOUNT = 10_000_000_000;
export const MAX_CATEGORIES = 12;
export const MAX_CATEGORY_NAME_LENGTH = 24;
const DEFAULT_MOTTO_VI = 'Giữ ví xinh, sống nhẹ nhàng 🎀';

const BUILTIN_IDS = new Set<string>(BUILTIN_CATEGORY_DEFAULTS.map((item) => item.id));
const VALID_ICON_IDS = new Set<string>(Object.keys(CATEGORY_ICON_SYMBOLS));

const AppLanguageSchema = z.enum(['VI', 'EN']);
const SpendingMarkerIdSchema = z.enum(['DOT', 'STAR', 'FLOWER', 'SPARKLE', 'BOW']);
const CategoryIconIdSchema = z.enum([
  'FOOD_BOWL',
  'MILK_TEA',
  'SHOPPING_BAG',
  'SCOOTER',
  'COFFEE',
  'BOOK',
  'COSMETIC',
  'GIFT',
  'PASTEL_DOT',
  'STAR',
  'MINI_HEART',
  'FLOWER',
]);

const CaptionPositionSchema = z.enum(['CENTER', 'BOTTOM']);

const ThemeIdSchema = z.enum([
  'DARK_LOCKET',
  'PASTEL_PINK',
  'WARM_CREAM',
  'MINT_FRESH',
  'SOFT_LAVENDER',
]);

const BackupImportModeSchema = z.enum(['MERGE', 'REPLACE']);

export const ExpenseRecordSchema = z.object({
  id: z.string().trim().min(1).max(120),
  amount: z.number().finite().positive().max(MAX_EXPENSE_AMOUNT),
  compactAmountLabel: z.string().trim().min(1).max(40),
  note: z.string().max(300),
  category: z.string().trim().min(1).max(64),
  captionPosition: CaptionPositionSchema,
  imageDataUrl: z.string().min(1),
  bakedImageDataUrl: z.string().min(1),
  createdAt: z.number().finite().nonnegative(),
  updatedAt: z.number().finite().nonnegative(),
});

export const SmallWinItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(100),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  createdAt: z.number().finite().nonnegative(),
});

export const OcrExtractPayloadSchema = z.object({
  amount: z.number().finite().positive().max(MAX_EXPENSE_AMOUNT),
  note: z.string().trim().max(200).optional().default(''),
  category: z.string().trim().min(1).max(64).optional().default('OTHER'),
});

const BackupPayloadEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  app: z.literal('mailocket'),
  settings: z.record(z.unknown()),
  expenses: z.array(ExpenseRecordSchema),
  smallWins: z.array(SmallWinItemSchema).optional().default([]),
  redDays: z.array(z.string()).optional().default([]),
});

export function normalizeCategoryKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function clampCycleStartDay(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return 1;
  }
  return Math.min(28, Math.max(1, Math.round(raw)));
}

export function normalizeRedDays(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item)) {
      seen.add(item);
    }
  }
  return [...seen].sort();
}

function resolveValidIconId(
  rawIcon: unknown,
  fallback: CategoryIconId = 'STAR'
): CategoryIconId {
  if (typeof rawIcon === 'string' && VALID_ICON_IDS.has(rawIcon)) {
    return rawIcon as CategoryIconId;
  }
  return fallback;
}

export function createDefaultCategories(
  language: AppLanguage = 'VI'
): CategoryDefinition[] {
  return BUILTIN_CATEGORY_DEFAULTS.map((item) => ({
    id: item.id,
    name: language === 'EN' ? item.en : item.vi,
    iconId: item.iconId,
    isBuiltin: true,
    isCustomName: false,
    deletable: item.deletable,
  }));
}

function upgradeLegacyCategoryIcons(
  legacyIcons: Record<string, unknown> | undefined,
  language: AppLanguage
): CategoryDefinition[] {
  return BUILTIN_CATEGORY_DEFAULTS.map((item) => ({
    id: item.id,
    name: language === 'EN' ? item.en : item.vi,
    iconId: resolveValidIconId(legacyIcons?.[item.id], item.iconId),
    isBuiltin: true,
    isCustomName: false,
    deletable: item.deletable,
  }));
}

function normalizeCategories(
  rawCategories: unknown,
  legacyCategoryIcons?: unknown,
  language: AppLanguage = 'VI'
): CategoryDefinition[] {
  const legacyMap =
    legacyCategoryIcons && typeof legacyCategoryIcons === 'object'
      ? (legacyCategoryIcons as Record<string, unknown>)
      : undefined;

  if (!Array.isArray(rawCategories) || rawCategories.length === 0) {
    return upgradeLegacyCategoryIcons(legacyMap, language);
  }

  const result: CategoryDefinition[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const rawItem of rawCategories) {
    if (!rawItem || typeof rawItem !== 'object') {
      continue;
    }
    const obj = rawItem as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
    if (!rawId || seenIds.has(rawId)) {
      continue;
    }

    const isBuiltin = BUILTIN_IDS.has(rawId);
    const builtinMeta = isBuiltin
      ? BUILTIN_CATEGORY_DEFAULTS.find((b) => b.id === (rawId as BuiltinCategoryId))
      : undefined;

    const rawName = typeof obj.name === 'string' ? obj.name.trim().replace(/\s+/g, ' ') : '';
    const fallbackName = builtinMeta
      ? language === 'EN'
        ? builtinMeta.en
        : builtinMeta.vi
      : '';
    const safeName = (rawName || fallbackName).slice(0, MAX_CATEGORY_NAME_LENGTH);
    if (!safeName) {
      continue;
    }

    const nameKey = normalizeCategoryKey(safeName);
    if (seenNames.has(nameKey)) {
      continue;
    }

    const isCustomName =
      typeof obj.isCustomName === 'boolean'
        ? obj.isCustomName
        : builtinMeta
          ? rawName !== '' && rawName !== builtinMeta.vi && rawName !== builtinMeta.en
          : true;

    const iconId = resolveValidIconId(obj.iconId, builtinMeta?.iconId ?? 'STAR');

    seenIds.add(rawId);
    seenNames.add(nameKey);
    result.push({
      id: rawId,
      name: safeName,
      iconId,
      isBuiltin,
      isCustomName,
      deletable: rawId !== 'OTHER',
    });
  }

  const otherMeta = BUILTIN_CATEGORY_DEFAULTS.find((item) => item.id === 'OTHER')!;
  const hasOther = result.some((item) => item.id === 'OTHER');

  if (!hasOther) {
    const trimmedList = result.slice(0, MAX_CATEGORIES - 1);
    trimmedList.push({
      id: 'OTHER',
      name: language === 'EN' ? otherMeta.en : otherMeta.vi,
      iconId: resolveValidIconId(legacyMap?.OTHER, otherMeta.iconId),
      isBuiltin: true,
      isCustomName: false,
      deletable: false,
    });
    return trimmedList;
  }

  return result.slice(0, MAX_CATEGORIES);
}

export function normalizeMottoVi(raw: unknown): string {
  if (typeof raw !== 'string') {
    return DEFAULT_MOTTO_VI;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return DEFAULT_MOTTO_VI;
  }
  return trimmed.slice(0, 80);
}

export function normalizeSmallWinText(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.trim().slice(0, 100);
}

export function createDefaultAppSettings(): AppSettings {
  return {
    language: 'VI',
    theme: 'DARK_LOCKET',
    customBgDataUrl: null,
    monthlyBudget: 0,
    cycleStartDay: 1,
    spendingMarker: 'DOT',
    categories: createDefaultCategories('VI'),
    mottoVi: DEFAULT_MOTTO_VI,
    geminiApiKey: '',
    soundEnabled: true,
    preferBackupMode: 'MERGE',
  };
}

export function sanitizeAppSettings(raw: unknown): AppSettings {
  const defaults = createDefaultAppSettings();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const langParsed = AppLanguageSchema.safeParse(obj.language);
  const language: AppLanguage = langParsed.success ? langParsed.data : 'VI';

  const themeParsed = ThemeIdSchema.safeParse(obj.theme);
  const theme = themeParsed.success ? themeParsed.data : defaults.theme;

  const customBgDataUrl =
    typeof obj.customBgDataUrl === 'string' && obj.customBgDataUrl.length > 0
      ? obj.customBgDataUrl
      : null;

  const monthlyBudget =
    typeof obj.monthlyBudget === 'number' &&
    Number.isFinite(obj.monthlyBudget) &&
    obj.monthlyBudget >= 0
      ? Math.min(Math.round(obj.monthlyBudget), MAX_EXPENSE_AMOUNT)
      : 0;

  const cycleStartDay = clampCycleStartDay(obj.cycleStartDay);

  const markerParsed = SpendingMarkerIdSchema.safeParse(obj.spendingMarker);
  const spendingMarker = markerParsed.success ? markerParsed.data : 'DOT';

  const categories = normalizeCategories(
    obj.categories,
    obj.categoryIcons,
    language
  );

  const mottoVi = normalizeMottoVi(obj.mottoVi);
  const geminiApiKey = typeof obj.geminiApiKey === 'string' ? obj.geminiApiKey : '';
  const soundEnabled =
    typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : true;

  const modeParsed = BackupImportModeSchema.safeParse(obj.preferBackupMode);
  const preferBackupMode = modeParsed.success ? modeParsed.data : 'MERGE';

  return {
    language,
    theme,
    customBgDataUrl,
    monthlyBudget,
    cycleStartDay,
    spendingMarker,
    categories,
    mottoVi,
    geminiApiKey,
    soundEnabled,
    preferBackupMode,
  };
}

export function sanitizeBackupPayload(
  raw: unknown
): { ok: true; data: BackupPayloadV1 } | { ok: false } {
  const parsed = BackupPayloadEnvelopeSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false };
  }
  const value = parsed.data;
  const themeCheck = ThemeIdSchema.safeParse(value.settings.theme);
  if (!themeCheck.success) {
    return { ok: false };
  }
  const budgetVal = value.settings.monthlyBudget;
  if (
    typeof budgetVal !== 'number' ||
    !Number.isFinite(budgetVal) ||
    budgetVal < 0 ||
    budgetVal > MAX_EXPENSE_AMOUNT
  ) {
    return { ok: false };
  }

  const sanitizedSettings = sanitizeAppSettings({
    ...value.settings,
    geminiApiKey: '',
  });
  const { geminiApiKey: _omitted, ...backupSettings } = sanitizedSettings;
  void _omitted;

  return {
    ok: true,
    data: {
      schemaVersion: 1,
      exportedAt: value.exportedAt,
      app: 'mailocket',
      settings: backupSettings,
      expenses: value.expenses,
      smallWins: value.smallWins ?? [],
      redDays: normalizeRedDays(value.redDays),
    },
  };
}

export function isValidCategoryIconId(raw: unknown): raw is CategoryIconId {
  return CategoryIconIdSchema.safeParse(raw).success;
}
