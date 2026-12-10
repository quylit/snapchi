import { isNativeAndroid } from './nativeBridge';

export const TRIAL_MAX_EXPENSES = 5;

const LICENSE_STORAGE_KEY = 'snapchi_license_v1';
const LICENSE_SALT = 'GSTORE-SNAPCHI-V13-IOS-2026';
const CHECKSUM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface LicenseState {
  status: 'NATIVE_FULL' | 'UNLOCKED' | 'TRIAL';
  key: string | null;
  maskedKey: string | null;
  trialLimit: number;
}

export type LicenseVerifyResult =
  | { ok: true; normalized: string; tag: string }
  | { ok: false };

export type LicenseActivateResult =
  | { ok: true; key: string }
  | { ok: false; errorVi: string; errorEn: string };

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function normalizeTag(rawTag: string): string {
  const cleaned = rawTag.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4) {
    return cleaned.padEnd(4, 'X');
  }
  return cleaned.slice(0, 12);
}

export function computeLicenseChecksum(tag: string): string {
  const cleanTag = normalizeTag(tag);
  const h1 = fnv1a32(`${LICENSE_SALT}:${cleanTag}`);
  const h2 = fnv1a32(`${cleanTag}:${LICENSE_SALT}:${h1.toString(16)}`);
  const base = CHECKSUM_ALPHABET.length;
  const c0 = CHECKSUM_ALPHABET[h1 % base] ?? 'A';
  const c1 = CHECKSUM_ALPHABET[Math.floor(h1 / base) % base] ?? 'B';
  const c2 = CHECKSUM_ALPHABET[h2 % base] ?? 'C';
  const c3 = CHECKSUM_ALPHABET[Math.floor(h2 / base) % base] ?? 'D';
  return `${c0}${c1}${c2}${c3}`;
}

export function generateLicenseKey(rawTag: string): string {
  const tag = normalizeTag(rawTag);
  const checksum = computeLicenseChecksum(tag);
  return `SNAP-${tag}-${checksum}`;
}

export function verifyLicenseKey(rawInput: string): LicenseVerifyResult {
  const compact = rawInput.trim().toUpperCase().replace(/\s+/g, '');
  const match = /^SNAP-?([A-Z0-9]{4,12})-?([A-Z0-9]{4})$/.exec(compact);
  if (!match) {
    return { ok: false };
  }
  const tag = match[1] ?? '';
  const providedChecksum = match[2] ?? '';
  const expectedChecksum = computeLicenseChecksum(tag);
  if (providedChecksum !== expectedChecksum) {
    return { ok: false };
  }
  return {
    ok: true,
    normalized: `SNAP-${tag}-${providedChecksum}`,
    tag,
  };
}

function readStoredLicenseKey(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return null;
    const checked = verifyLicenseKey(raw);
    return checked.ok ? checked.normalized : null;
  } catch {
    return null;
  }
}

export function isTrialEnvironment(): boolean {
  if (isNativeAndroid()) return false;
  if (typeof window === 'undefined' || !window.location) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('trial') === '1') return true;
    const { protocol, hostname } = window.location;
    if (protocol === 'https:' && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function getLicenseState(): LicenseState {
  if (isNativeAndroid()) {
    return {
      status: 'NATIVE_FULL',
      key: null,
      maskedKey: null,
      trialLimit: TRIAL_MAX_EXPENSES,
    };
  }
  const stored = readStoredLicenseKey();
  if (stored) {
    const parts = stored.split('-');
    return {
      status: 'UNLOCKED',
      key: stored,
      maskedKey: `SNAP-${parts[1] ?? '****'}-****`,
      trialLimit: TRIAL_MAX_EXPENSES,
    };
  }
  if (!isTrialEnvironment()) {
    return {
      status: 'NATIVE_FULL',
      key: null,
      maskedKey: null,
      trialLimit: TRIAL_MAX_EXPENSES,
    };
  }
  return {
    status: 'TRIAL',
    key: null,
    maskedKey: null,
    trialLimit: TRIAL_MAX_EXPENSES,
  };
}

export function activateLicenseKey(rawInput: string): LicenseActivateResult {
  const checked = verifyLicenseKey(rawInput);
  if (!checked.ok) {
    return {
      ok: false,
      errorVi: 'Mã mở khóa chưa đúng. Kiểm tra lại dạng SNAP-SDT-XXXX.',
      errorEn: 'Invalid unlock key. Check format SNAP-PHONE-XXXX.',
    };
  }
  try {
    window.localStorage.setItem(LICENSE_STORAGE_KEY, checked.normalized);
  } catch {
    // Ignore storage quota errors
  }
  return { ok: true, key: checked.normalized };
}

export function canSaveMoreExpenses(currentCount: number): boolean {
  const state = getLicenseState();
  if (state.status !== 'TRIAL') return true;
  return currentCount < state.trialLimit;
}

export function canExportBackup(): boolean {
  return getLicenseState().status !== 'TRIAL';
}
