import type { AmountParseResult, AppLanguage } from '../types.ts';

const MAX_AMOUNT = 10_000_000_000;
const UNIT_MULTIPLIER: Record<'k' | 'm' | 'tr', number> = {
  k: 1_000,
  m: 1_000_000,
  tr: 1_000_000,
};

function stripTrailingCurrency(compact: string): string {
  return compact.replace(/(vnđ|vnd|đ|₫)+$/i, '');
}

function parseWithUnit(cleaned: string): number | null {
  const infixMatch = cleaned.match(/^(\d+)(tr|m|k)(\d+)$/);
  if (infixMatch) {
    const [, intPart, unit, fracPart] = infixMatch;
    const multiplier = UNIT_MULTIPLIER[unit as 'k' | 'm' | 'tr'];
    const num = Number(`${intPart}.${fracPart}`);
    return Number.isFinite(num) ? Math.round(num * multiplier) : null;
  }

  const suffixMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)(tr|m|k)$/);
  if (suffixMatch) {
    const [, numPart, unit] = suffixMatch;
    const multiplier = UNIT_MULTIPLIER[unit as 'k' | 'm' | 'tr'];
    const normalized = numPart.replace(',', '.');
    const num = Number(normalized);
    return Number.isFinite(num) ? Math.round(num * multiplier) : null;
  }

  return null;
}

function parsePlainNumber(cleaned: string): number | null {
  if (/^\d+$/.test(cleaned)) {
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num) : null;
  }

  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    const num = Number(cleaned.replace(/\./g, ''));
    return Number.isFinite(num) ? Math.round(num) : null;
  }

  if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) {
    const num = Number(cleaned.replace(/,/g, ''));
    return Number.isFinite(num) ? Math.round(num) : null;
  }

  if (/^\d+[.,]\d{1,2}$/.test(cleaned)) {
    const num = Number(cleaned.replace(',', '.'));
    return Number.isFinite(num) ? Math.round(num) : null;
  }

  return null;
}

export function formatCompactVnd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    return '0đ';
  }
  const rounded = Math.round(amount);
  if (rounded >= 1_000_000) {
    const millions = Math.round((rounded / 1_000_000) * 10) / 10;
    return `${String(millions).replace('.', ',')}tr`;
  }
  if (rounded >= 1_000) {
    const thousands = Math.round((rounded / 1_000) * 10) / 10;
    if (thousands >= 1_000) {
      return '1tr';
    }
    return `${String(thousands).replace('.', ',')}k`;
  }
  return `${rounded}đ`;
}

export function formatFullVnd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    return '0 đ';
  }
  const rounded = Math.round(amount);
  const grouped = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${grouped} đ`;
}

export function parseAmountInput(
  raw: string,
  language: AppLanguage = 'VI'
): AmountParseResult {
  const isEn = language === 'EN';
  if (typeof raw !== 'string') {
    return {
      ok: false,
      error: isEn ? 'Invalid amount.' : 'Số tiền không hợp lệ.',
    };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120) {
    return {
      ok: false,
      error: isEn ? 'Please enter a valid amount.' : 'Vui lòng nhập số tiền hợp lệ.',
    };
  }

  const compact = trimmed.toLowerCase().replace(/\s+/g, '');
  const cleaned = stripTrailingCurrency(compact);
  if (!cleaned) {
    return {
      ok: false,
      error: isEn ? 'Please enter a valid amount.' : 'Vui lòng nhập số tiền hợp lệ.',
    };
  }

  const parsed = parseWithUnit(cleaned) ?? parsePlainNumber(cleaned);
  if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
    return {
      ok: false,
      error: isEn ? 'Amount must be greater than 0.' : 'Số tiền phải lớn hơn 0.',
    };
  }
  if (parsed > MAX_AMOUNT) {
    return {
      ok: false,
      error: isEn
        ? 'Amount exceeds the 10 billion limit.'
        : 'Số tiền vượt quá giới hạn 10 tỷ.',
    };
  }

  return {
    ok: true,
    amount: parsed,
    compactLabel: formatCompactVnd(parsed),
    fullLabel: formatFullVnd(parsed),
  };
}
