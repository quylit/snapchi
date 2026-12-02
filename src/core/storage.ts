import type { AppSettings, ExpenseRecord, SmallWinItem } from '../types.ts';
import {
  AppSettingsSchema,
  ExpenseRecordSchema,
  SmallWinItemSchema,
  createDefaultAppSettings,
  normalizeMottoVi,
} from './schemas.ts';

const DB_NAME = 'mailocket_db';
const DB_VERSION = 1;
const STORE_EXPENSES = 'expenses';
const STORE_SMALL_WINS = 'smallWins';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY = 'app';
const MIRROR_KEY = 'mailocket_mirror_v1';
const IDB_TIMEOUT_MS = 400;

export interface PersistedState {
  expenses: ExpenseRecord[];
  smallWins: SmallWinItem[];
  settings: AppSettings;
}

interface StorageAdapter {
  load(): Promise<PersistedState>;
  save(state: PersistedState): Promise<void>;
}

function clonePersisted(state: PersistedState): PersistedState {
  return {
    expenses: state.expenses.map((item) => ({ ...item })),
    smallWins: state.smallWins.map((item) => ({ ...item })),
    settings: { ...state.settings },
  };
}

function sanitizePersisted(raw: unknown): PersistedState {
  const defaults = createDefaultAppSettings();
  if (!raw || typeof raw !== 'object') {
    return { expenses: [], smallWins: [], settings: defaults };
  }
  const obj = raw as Record<string, unknown>;
  const expenses: ExpenseRecord[] = [];
  if (Array.isArray(obj.expenses)) {
    for (const item of obj.expenses) {
      const parsed = ExpenseRecordSchema.safeParse(item);
      if (parsed.success) {
        expenses.push(parsed.data);
      }
    }
  }
  const smallWins: SmallWinItem[] = [];
  if (Array.isArray(obj.smallWins)) {
    for (const item of obj.smallWins) {
      const parsed = SmallWinItemSchema.safeParse(item);
      if (parsed.success) {
        smallWins.push(parsed.data);
      }
    }
  }
  const parsedSettings = AppSettingsSchema.safeParse(obj.settings);
  const settings: AppSettings = parsedSettings.success
    ? {
        ...parsedSettings.data,
        mottoVi: normalizeMottoVi(parsedSettings.data.mottoVi),
      }
    : defaults;
  return { expenses, smallWins, settings };
}

function readLocalStorageMirror(): PersistedState | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    const raw = localStorage.getItem(MIRROR_KEY);
    if (!raw) {
      return null;
    }
    return sanitizePersisted(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalStorageMirror(state: PersistedState): void {
  try {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(MIRROR_KEY, JSON.stringify(state));
  } catch {
    void 0;
  }
}

function openMailocketDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null): void => {
      if (!settled) {
        settled = true;
        resolve(db);
      }
    };
    const timer = setTimeout(() => finish(null), IDB_TIMEOUT_MS);
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_EXPENSES)) {
          db.createObjectStore(STORE_EXPENSES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SMALL_WINS)) {
          db.createObjectStore(STORE_SMALL_WINS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS);
        }
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        finish(request.result);
      };
      request.onerror = () => {
        clearTimeout(timer);
        finish(null);
      };
      request.onblocked = () => {
        clearTimeout(timer);
        finish(null);
      };
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

function readAllFromDb(db: IDBDatabase): Promise<PersistedState | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: PersistedState | null): void => {
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };
    const timer = setTimeout(() => finish(null), IDB_TIMEOUT_MS);
    try {
      const tx = db.transaction(
        [STORE_EXPENSES, STORE_SMALL_WINS, STORE_SETTINGS],
        'readonly'
      );
      const expReq = tx.objectStore(STORE_EXPENSES).getAll();
      const winReq = tx.objectStore(STORE_SMALL_WINS).getAll();
      const setReq = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);

      tx.oncomplete = () => {
        clearTimeout(timer);
        finish(
          sanitizePersisted({
            expenses: expReq.result ?? [],
            smallWins: winReq.result ?? [],
            settings: setReq.result,
          })
        );
      };
      tx.onerror = () => {
        clearTimeout(timer);
        finish(null);
      };
      tx.onabort = () => {
        clearTimeout(timer);
        finish(null);
      };
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

function writeAllToDb(db: IDBDatabase, state: PersistedState): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    const timer = setTimeout(finish, IDB_TIMEOUT_MS);
    try {
      const tx = db.transaction(
        [STORE_EXPENSES, STORE_SMALL_WINS, STORE_SETTINGS],
        'readwrite'
      );
      const expStore = tx.objectStore(STORE_EXPENSES);
      const winStore = tx.objectStore(STORE_SMALL_WINS);
      const setStore = tx.objectStore(STORE_SETTINGS);

      expStore.clear();
      for (const item of state.expenses) {
        expStore.put(item);
      }
      winStore.clear();
      for (const item of state.smallWins) {
        winStore.put(item);
      }
      setStore.put(state.settings, SETTINGS_KEY);

      tx.oncomplete = () => {
        clearTimeout(timer);
        finish();
      };
      tx.onerror = () => {
        clearTimeout(timer);
        finish();
      };
      tx.onabort = () => {
        clearTimeout(timer);
        finish();
      };
    } catch {
      clearTimeout(timer);
      finish();
    }
  });
}

export function createStorageAdapter(forceMemoryStorage = false): StorageAdapter {
  let memoryState: PersistedState = {
    expenses: [],
    smallWins: [],
    settings: createDefaultAppSettings(),
  };

  return {
    async load(): Promise<PersistedState> {
      if (forceMemoryStorage) {
        return clonePersisted(memoryState);
      }

      const db = await openMailocketDb();
      if (db) {
        const dbData = await readAllFromDb(db);
        try {
          db.close();
        } catch {
          void 0;
        }
        if (dbData) {
          const isDbEmpty =
            dbData.expenses.length === 0 &&
            dbData.smallWins.length === 0 &&
            dbData.settings.monthlyBudget === 0 &&
            dbData.settings.theme === 'DARK_LOCKET' &&
            dbData.settings.customBgDataUrl === null;
          if (isDbEmpty) {
            const mirror = readLocalStorageMirror();
            if (mirror) {
              memoryState = clonePersisted(mirror);
              return clonePersisted(mirror);
            }
          }
          memoryState = clonePersisted(dbData);
          return clonePersisted(dbData);
        }
      }

      const mirror = readLocalStorageMirror();
      if (mirror) {
        memoryState = clonePersisted(mirror);
        return clonePersisted(mirror);
      }

      return clonePersisted(memoryState);
    },

    async save(state: PersistedState): Promise<void> {
      memoryState = clonePersisted(state);
      if (forceMemoryStorage) {
        return;
      }

      writeLocalStorageMirror(memoryState);
      const db = await openMailocketDb();
      if (db) {
        await writeAllToDb(db, memoryState);
        try {
          db.close();
        } catch {
          void 0;
        }
      }
    },
  };
}
