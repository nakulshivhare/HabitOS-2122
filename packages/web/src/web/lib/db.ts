/**
 * IndexedDB persistence layer for HabitOS.
 *
 * Hand-rolled over the raw IndexedDB API — no wrapper dependency, so the app
 * has zero runtime deps for storage and works with the service worker offline.
 *
 * Reliability rules enforced here:
 *  - every read is defensive: a corrupt or unreadable store degrades to a safe
 *    default instead of blanking the app (see `safeGetAll` / `readState`);
 *  - writes are idempotent (`put` with deterministic ids);
 *  - if IndexedDB is entirely unavailable (private mode, disabled storage) we
 *    fall back to an in-memory shim so the UI still functions for the session.
 */

import {
  DEFAULT_SETTINGS,
  type AchievementRecord,
  type Habit,
  type HabitCompletion,
  type Settings,
  type Task,
} from "./types";

const DB_NAME = "habitos";
const DB_VERSION = 1;

export const STORES = {
  settings: "settings",
  habits: "habits",
  completions: "completions",
  tasks: "tasks",
  achievements: "achievements",
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

/** Everything the app holds in memory, hydrated from IndexedDB on boot. */
export interface AppState {
  settings: Settings;
  habits: Habit[];
  completions: HabitCompletion[];
  tasks: Task[];
  achievements: AchievementRecord[];
}

export interface StorageStatus {
  /** True when IndexedDB is backing the data; false when using the memory shim. */
  persistent: boolean;
  /** Set when the last operation failed, surfaced in Settings → Data. */
  error: string | null;
}

export const storageStatus: StorageStatus = { persistent: true, error: null };

// ---------------------------------------------------------------------------
// In-memory fallback
// ---------------------------------------------------------------------------

const memory: Record<string, Map<string, unknown>> = {
  settings: new Map(),
  habits: new Map(),
  completions: new Map(),
  tasks: new Map(),
  achievements: new Map(),
};

let dbPromise: Promise<IDBDatabase> | null = null;

function idbAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (!idbAvailable()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.habits)) {
        db.createObjectStore(STORES.habits, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORES.completions)) {
        const store = db.createObjectStore(STORES.completions, { keyPath: "id" });
        store.createIndex("by-habit", "habitId", { unique: false });
        store.createIndex("by-date", "date", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.tasks)) {
        const store = db.createObjectStore(STORES.tasks, { keyPath: "id" });
        store.createIndex("by-date", "date", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.achievements)) {
        db.createObjectStore(STORES.achievements, { keyPath: "id" });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // If another tab triggers an upgrade, drop our handle so the next call reopens.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
    request.onblocked = () => reject(new Error("IndexedDB open blocked by another tab"));
  }).catch((err) => {
    // Permanent downgrade to the memory shim for this session.
    storageStatus.persistent = false;
    storageStatus.error =
      err instanceof Error ? err.message : "Storage unavailable — changes will not persist";
    dbPromise = null;
    throw err;
  });

  return dbPromise;
}

/** Ask the browser to keep our data (best-effort, silently ignored if refused). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* not fatal */
  }
  return false;
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

function tx<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let request: IDBRequest<T>;
        try {
          const transaction = db.transaction(store, mode);
          request = run(transaction.objectStore(store));
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error(`${store} operation failed`));
      }),
  );
}

export async function put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
  memory[store].set(value.id, value);
  if (!storageStatus.persistent) return;
  try {
    await tx(store, "readwrite", (s) => s.put(value) as IDBRequest<IDBValidKey>);
    storageStatus.error = null;
  } catch (err) {
    storageStatus.error = err instanceof Error ? err.message : "Write failed";
  }
}

export async function putMany<T extends { id: string }>(store: StoreName, values: T[]): Promise<void> {
  for (const value of values) memory[store].set(value.id, value);
  if (!storageStatus.persistent || values.length === 0) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(store, "readwrite");
      const objectStore = transaction.objectStore(store);
      for (const value of values) objectStore.put(value);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Bulk write failed"));
      transaction.onabort = () => reject(transaction.error ?? new Error("Bulk write aborted"));
    });
    storageStatus.error = null;
  } catch (err) {
    storageStatus.error = err instanceof Error ? err.message : "Write failed";
  }
}

export async function remove(store: StoreName, id: string): Promise<void> {
  memory[store].delete(id);
  if (!storageStatus.persistent) return;
  try {
    await tx(store, "readwrite", (s) => s.delete(id) as unknown as IDBRequest<undefined>);
    storageStatus.error = null;
  } catch (err) {
    storageStatus.error = err instanceof Error ? err.message : "Delete failed";
  }
}

export async function removeMany(store: StoreName, ids: string[]): Promise<void> {
  for (const id of ids) memory[store].delete(id);
  if (!storageStatus.persistent || ids.length === 0) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(store, "readwrite");
      const objectStore = transaction.objectStore(store);
      for (const id of ids) objectStore.delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Bulk delete failed"));
    });
    storageStatus.error = null;
  } catch (err) {
    storageStatus.error = err instanceof Error ? err.message : "Delete failed";
  }
}

export async function clearStore(store: StoreName): Promise<void> {
  memory[store].clear();
  if (!storageStatus.persistent) return;
  try {
    await tx(store, "readwrite", (s) => s.clear() as unknown as IDBRequest<undefined>);
  } catch (err) {
    storageStatus.error = err instanceof Error ? err.message : "Clear failed";
  }
}

/**
 * Read a whole store, dropping any individual record that fails validation.
 * A single corrupt row can never take down the app.
 */
async function safeGetAll<T>(store: StoreName, validate: (row: unknown) => T | null): Promise<T[]> {
  let rows: unknown[] = [];
  try {
    if (storageStatus.persistent) {
      rows = await tx<unknown[]>(store, "readonly", (s) => s.getAll() as IDBRequest<unknown[]>);
    } else {
      rows = [...memory[store].values()];
    }
  } catch (err) {
    storageStatus.error = err instanceof Error ? err.message : `Could not read ${store}`;
    rows = [...memory[store].values()];
  }

  const out: T[] = [];
  for (const row of rows) {
    try {
      const valid = validate(row);
      if (valid) out.push(valid);
    } catch {
      /* skip the bad row, keep the rest */
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Validators — tolerant, so partially-written or older records still load.
// ---------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const bool = (v: unknown, fallback = false): boolean => (typeof v === "boolean" ? v : fallback);
const isDateKey = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function validateHabit(row: unknown): Habit | null {
  if (!isObj(row) || !str(row.id) || !str(row.name)) return null;

  let frequency: Habit["frequency"] = { kind: "daily" };
  const freq = row.frequency;
  if (isObj(freq)) {
    if (freq.kind === "weekly") {
      frequency = { kind: "weekly", timesPerWeek: Math.min(7, Math.max(1, num(freq.timesPerWeek, 3))) };
    } else if (freq.kind === "custom") {
      const days = Array.isArray(freq.weekdays)
        ? freq.weekdays.filter((d): d is number => typeof d === "number" && d >= 0 && d <= 6)
        : [];
      frequency = { kind: "custom", weekdays: days.length ? days : [1, 3, 5] };
    }
  }

  return {
    id: str(row.id),
    name: str(row.name, "Untitled habit"),
    description: str(row.description),
    icon: str(row.icon, "Check"),
    category: str(row.category, "General"),
    frequency,
    startDate: isDateKey(row.startDate) ? row.startDate : todayKeyFallback(),
    reminderTime: typeof row.reminderTime === "string" ? row.reminderTime : null,
    target: Math.max(1, num(row.target, 1)),
    targetUnit: str(row.targetUnit),
    color: (str(row.color, "indigo") as Habit["color"]) ?? "indigo",
    active: bool(row.active, true),
    archived: bool(row.archived, false),
    createdAt: num(row.createdAt, Date.now()),
    updatedAt: num(row.updatedAt, Date.now()),
  };
}

function validateCompletion(row: unknown): HabitCompletion | null {
  if (!isObj(row) || !str(row.id) || !str(row.habitId) || !isDateKey(row.date)) return null;
  const count = Math.max(0, num(row.count, 1));
  if (count === 0) return null; // zero rows are meaningless — treat as absent
  return {
    id: str(row.id),
    habitId: str(row.habitId),
    date: row.date,
    count,
    completedAt: num(row.completedAt, Date.now()),
  };
}

function validateTask(row: unknown): Task | null {
  if (!isObj(row) || !str(row.id) || !str(row.title)) return null;
  const priority = row.priority === "low" || row.priority === "high" ? row.priority : "medium";
  return {
    id: str(row.id),
    title: str(row.title, "Untitled task"),
    date: isDateKey(row.date) ? row.date : todayKeyFallback(),
    priority,
    dueTime: typeof row.dueTime === "string" ? row.dueTime : null,
    done: bool(row.done, false),
    completedAt: typeof row.completedAt === "number" ? row.completedAt : null,
    order: num(row.order, 0),
    createdAt: num(row.createdAt, Date.now()),
    updatedAt: num(row.updatedAt, Date.now()),
  };
}

function validateAchievement(row: unknown): AchievementRecord | null {
  if (!isObj(row) || !str(row.id)) return null;
  return {
    id: str(row.id) as AchievementRecord["id"],
    unlockedAt: typeof row.unlockedAt === "number" ? row.unlockedAt : null,
  };
}

function validateSettings(row: unknown): Settings {
  if (!isObj(row)) return { ...DEFAULT_SETTINGS };
  const accent = ["indigo", "emerald", "amber", "rose"].includes(str(row.accent))
    ? (row.accent as Settings["accent"])
    : DEFAULT_SETTINGS.accent;
  const dateFormat = ["iso", "dmy", "mdy", "long"].includes(str(row.dateFormat))
    ? (row.dateFormat as Settings["dateFormat"])
    : DEFAULT_SETTINGS.dateFormat;

  return {
    id: "settings",
    userName: str(row.userName, DEFAULT_SETTINGS.userName),
    dateFormat,
    timeFormat: row.timeFormat === "24h" ? "24h" : "12h",
    weekStart: row.weekStart === 0 ? 0 : 1,
    accent,
    defaultTarget: Math.max(1, num(row.defaultTarget, DEFAULT_SETTINGS.defaultTarget)),
    defaultReminderTime:
      typeof row.defaultReminderTime === "string" ? row.defaultReminderTime : null,
    defaultCategory: str(row.defaultCategory, DEFAULT_SETTINGS.defaultCategory),
    streakRule: row.streakRule === "forgiving" ? "forgiving" : "strict",
    notificationsEnabled: bool(row.notificationsEnabled, false),
    habitRemindersEnabled: bool(row.habitRemindersEnabled, true),
    taskRemindersEnabled: bool(row.taskRemindersEnabled, true),
    dailyReminderEnabled: bool(row.dailyReminderEnabled, false),
    dailyReminderTime: str(row.dailyReminderTime, DEFAULT_SETTINGS.dailyReminderTime),
    schemaVersion: num(row.schemaVersion, 1),
  };
}

/** Local-time YYYY-MM-DD. Duplicated from date.ts to avoid a circular import. */
function todayKeyFallback(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// ---------------------------------------------------------------------------
// Aggregate load / replace
// ---------------------------------------------------------------------------

/** Hydrate the entire app state. Never throws. */
export async function readState(): Promise<AppState> {
  try {
    await openDB();
  } catch {
    /* memory shim already engaged inside openDB */
  }

  let settings: Settings = { ...DEFAULT_SETTINGS };
  try {
    const raw = storageStatus.persistent
      ? await tx<unknown>(STORES.settings, "readonly", (s) => s.get("settings") as IDBRequest<unknown>)
      : memory.settings.get("settings");
    settings = validateSettings(raw);
  } catch (err) {
    storageStatus.error = err instanceof Error ? err.message : "Could not read settings";
  }

  const [habits, completions, tasks, achievements] = await Promise.all([
    safeGetAll(STORES.habits, validateHabit),
    safeGetAll(STORES.completions, validateCompletion),
    safeGetAll(STORES.tasks, validateTask),
    safeGetAll(STORES.achievements, validateAchievement),
  ]);

  return { settings, habits, completions, tasks, achievements };
}

/** Overwrite everything — used by Import and Restore. */
export async function replaceState(state: AppState): Promise<void> {
  await Promise.all([
    clearStore(STORES.habits),
    clearStore(STORES.completions),
    clearStore(STORES.tasks),
    clearStore(STORES.achievements),
  ]);
  await Promise.all([
    put(STORES.settings, state.settings),
    putMany(STORES.habits, state.habits),
    putMany(STORES.completions, state.completions),
    putMany(STORES.tasks, state.tasks),
    putMany(STORES.achievements, state.achievements),
  ]);
}

/** Wipe all data — Settings → Reset. */
export async function wipeAll(): Promise<void> {
  await Promise.all([
    clearStore(STORES.settings),
    clearStore(STORES.habits),
    clearStore(STORES.completions),
    clearStore(STORES.tasks),
    clearStore(STORES.achievements),
  ]);
}

/** Validate + normalise an imported backup file. Returns null when unusable. */
export function parseBackup(text: string): AppState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(parsed)) return null;

  // Accept both the wrapped backup shape and a bare data object.
  const data = isObj(parsed.data) ? parsed.data : parsed;

  const habits = Array.isArray(data.habits)
    ? data.habits.map(validateHabit).filter((h): h is Habit => h !== null)
    : [];
  const completions = Array.isArray(data.completions)
    ? data.completions.map(validateCompletion).filter((c): c is HabitCompletion => c !== null)
    : [];
  const tasks = Array.isArray(data.tasks)
    ? data.tasks.map(validateTask).filter((t): t is Task => t !== null)
    : [];
  const achievements = Array.isArray(data.achievements)
    ? data.achievements.map(validateAchievement).filter((a): a is AchievementRecord => a !== null)
    : [];

  // A file with no habits AND no tasks is almost certainly not a HabitOS backup.
  if (habits.length === 0 && tasks.length === 0) return null;

  // Drop completions pointing at habits that no longer exist.
  const habitIds = new Set(habits.map((h) => h.id));
  const cleanCompletions = completions.filter((c) => habitIds.has(c.habitId));

  return {
    settings: validateSettings(data.settings),
    habits,
    completions: cleanCompletions,
    tasks,
    achievements,
  };
}
