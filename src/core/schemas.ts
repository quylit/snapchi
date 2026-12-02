import { z } from 'zod';
import type { AppSettings, BackupPayloadV1 } from '../types.ts';

export const MAX_EXPENSE_AMOUNT = 10_000_000_000;
const DEFAULT_MOTTO_VI = 'Giữ ví xinh, sống nhẹ nhàng 🎀';

const ExpenseCategorySchema = z.enum([
  'FOOD',
  'SHOPPING',
  'TRANSPORT',
  'BUBBLE_TEA',
  'OTHER',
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
  category: ExpenseCategorySchema,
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

export const AppSettingsSchema = z.object({
  theme: ThemeIdSchema.default('DARK_LOCKET'),
  customBgDataUrl: z.string().nullable().default(null),
  monthlyBudget: z.number().finite().nonnegative().max(MAX_EXPENSE_AMOUNT).default(0),
  mottoVi: z.string().optional().default(DEFAULT_MOTTO_VI),
  geminiApiKey: z.string().optional().default(''),
  soundEnabled: z.boolean().optional().default(true),
  preferBackupMode: BackupImportModeSchema.optional().default('MERGE'),
});

const BackupSettingsSchema = z.object({
  theme: ThemeIdSchema,
  customBgDataUrl: z.string().nullable(),
  monthlyBudget: z.number().finite().nonnegative().max(MAX_EXPENSE_AMOUNT),
  mottoVi: z.string().optional().default(DEFAULT_MOTTO_VI),
  soundEnabled: z.boolean().optional().default(true),
  preferBackupMode: BackupImportModeSchema.optional().default('MERGE'),
});

const BackupPayloadV1Schema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  app: z.literal('mailocket'),
  settings: BackupSettingsSchema,
  expenses: z.array(ExpenseRecordSchema),
  smallWins: z.array(SmallWinItemSchema).optional().default([]),
});

export const OcrExtractPayloadSchema = z.object({
  amount: z.number().finite().positive().max(MAX_EXPENSE_AMOUNT),
  note: z.string().trim().max(200).optional().default(''),
  category: ExpenseCategorySchema.optional().default('OTHER'),
});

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
    theme: 'DARK_LOCKET',
    customBgDataUrl: null,
    monthlyBudget: 0,
    mottoVi: DEFAULT_MOTTO_VI,
    geminiApiKey: '',
    soundEnabled: true,
    preferBackupMode: 'MERGE',
  };
}

export function sanitizeBackupPayload(
  raw: unknown
): { ok: true; data: BackupPayloadV1 } | { ok: false } {
  const parsed = BackupPayloadV1Schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false };
  }
  const value = parsed.data;
  return {
    ok: true,
    data: {
      schemaVersion: 1,
      exportedAt: value.exportedAt,
      app: 'mailocket',
      settings: {
        theme: value.settings.theme,
        customBgDataUrl: value.settings.customBgDataUrl,
        monthlyBudget: value.settings.monthlyBudget,
        mottoVi: normalizeMottoVi(value.settings.mottoVi),
        soundEnabled: value.settings.soundEnabled,
        preferBackupMode: value.settings.preferBackupMode,
      },
      expenses: value.expenses,
      smallWins: value.smallWins ?? [],
    },
  };
}
