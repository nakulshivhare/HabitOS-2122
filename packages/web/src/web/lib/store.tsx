/**
 * The single source of truth for the whole app.
 *
 * State is hydrated from IndexedDB on boot and every mutation writes straight
 * back to it, so a refresh, a browser restart or a cold PWA launch all resume
 * exactly where the user left off. Because every screen reads from this one
 * store, completing a habit updates the dashboard, calendar, analytics,
 * streaks, insights and achievements in the same render.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  parseBackup,
  put,
  readState,
  remove,
  removeMany,
  replaceState,
  storageStatus,
  STORES,
  requestPersistentStorage,
  wipeAll,
  type AppState,
} from "./db";
import { todayKey } from "./date";
import { reconcileAchievements } from "./achievements";
import { indexCompletions, indexTasks, type CompletionIndex } from "./stats";
import {
  DEFAULT_SETTINGS,
  type AchievementId,
  type BackupFile,
  type DateKey,
  type Habit,
  type HabitCompletion,
  type Settings,
  type Task,
  type TaskPriority,
} from "./types";

const uid = (): string => {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone: "default" | "success" | "danger";
  /** Undo handler, rendered as an action button. */
  onUndo?: () => void;
}

export interface HabitDraft {
  name: string;
  description: string;
  icon: string;
  category: string;
  frequency: Habit["frequency"];
  startDate: DateKey;
  reminderTime: string | null;
  target: number;
  targetUnit: string;
  color: Habit["color"];
  active: boolean;
}

export interface TaskDraft {
  title: string;
  date: DateKey;
  priority: TaskPriority;
  dueTime: string | null;
}

interface StoreValue {
  ready: boolean;
  /** True when IndexedDB is unavailable and data lives only in memory. */
  degraded: boolean;
  storageError: string | null;

  settings: Settings;
  habits: Habit[];
  completions: HabitCompletion[];
  tasks: Task[];
  achievements: AppState["achievements"];

  /** Prebuilt indexes so screens never rescan raw arrays. */
  completionIndex: CompletionIndex;
  tasksByDate: Map<DateKey, Task[]>;

  /** Habits visible in the main list (not archived), newest ordering preserved. */
  activeHabits: Habit[];
  archivedHabits: Habit[];

  toasts: Toast[];
  dismissToast: (id: string) => void;
  /** Text pushed to the aria-live region on completion/unlock. */
  announcement: string;

  addHabit: (draft: HabitDraft) => Promise<Habit>;
  updateHabit: (id: string, patch: Partial<HabitDraft>) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  setHabitArchived: (id: string, archived: boolean) => Promise<void>;
  setHabitActive: (id: string, active: boolean) => Promise<void>;

  /** Add one unit of progress (or complete outright for single-target habits). */
  completeHabit: (habitId: string, date?: DateKey) => Promise<void>;
  /** Remove one unit of progress. */
  decrementHabit: (habitId: string, date?: DateKey) => Promise<void>;
  /** Clear the day entirely. */
  undoHabit: (habitId: string, date?: DateKey) => Promise<void>;
  /** Complete ⇄ clear in one tap, used by cards and quick actions. */
  toggleHabit: (habitId: string, date?: DateKey) => Promise<void>;

  addTask: (draft: TaskDraft) => Promise<Task>;
  updateTask: (id: string, patch: Partial<TaskDraft>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<Settings>) => Promise<void>;

  exportData: () => BackupFile;
  importData: (text: string) => Promise<{ ok: boolean; error?: string }>;
  resetAll: () => Promise<void>;
}

const StoreContext = createContext<StoreValue | null>(null);

const EMPTY_STATE: AppState = {
  settings: { ...DEFAULT_SETTINGS },
  habits: [],
  completions: [],
  tasks: [],
  achievements: [],
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [ready, setReady] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [storageError, setStorageError] = useState<string | null>(null);

  // Keep a ref in sync so async mutations always read the latest state without
  // being recreated on every change.
  const stateRef = useRef(state);
  stateRef.current = state;

  // ---- boot ------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const loaded = await readState();
      if (cancelled) return;

      // Seed the achievement rows on first run so the Progress page has shape.
      const { records } = reconcileAchievements(loaded.achievements, {
        habits: loaded.habits,
        completions: loaded.completions,
        tasks: loaded.tasks,
        index: indexCompletions(loaded.completions),
        tasksByDate: indexTasks(loaded.tasks),
        settings: loaded.settings,
      });

      setState({ ...loaded, achievements: records });
      setStorageError(storageStatus.error);
      setReady(true);
      void requestPersistentStorage();

      // Hide the pre-React boot splash.
      const boot = document.getElementById("boot");
      if (boot) {
        boot.dataset.hidden = "true";
        window.setTimeout(() => boot.remove(), 260);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // ---- accent -> <html data-accent> ------------------------------------
  useEffect(() => {
    document.documentElement.dataset.accent = state.settings.accent;
  }, [state.settings.accent]);

  // ---- toasts ----------------------------------------------------------
  const pushToast = useCallback((toast: Omit<Toast, "id">) => {
    const id = uid();
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, toast.onUndo ? 6000 : 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /**
   * Apply a state change, persist it, then re-check achievements. Every
   * mutation funnels through here so nothing can skip persistence.
   */
  const commit = useCallback(
    async (next: AppState, persist: () => Promise<void>) => {
      const { records, newlyUnlocked } = reconcileAchievements(next.achievements, {
        habits: next.habits,
        completions: next.completions,
        tasks: next.tasks,
        index: indexCompletions(next.completions),
        tasksByDate: indexTasks(next.tasks),
        settings: next.settings,
      });

      const withAchievements: AppState = { ...next, achievements: records };
      setState(withAchievements);

      await persist();
      if (newlyUnlocked.length > 0) {
        await put(STORES.achievements, records.find((r) => r.id === newlyUnlocked[0])!);
        // Persist the whole set — cheap, and keeps the store consistent.
        await Promise.all(records.map((record) => put(STORES.achievements, record)));
      }
      setStorageError(storageStatus.error);

      for (const id of newlyUnlocked) {
        const names: Record<AchievementId, string> = {
          "first-habit-completed": "First Step",
          "streak-7": "7-Day Streak",
          "streak-30": "30-Day Streak",
          "completions-100": "Century",
          "perfect-week": "Perfect Week",
          "perfect-month": "Perfect Month",
        };
        pushToast({
          title: "Achievement unlocked",
          description: names[id],
          tone: "success",
        });
        setAnnouncement(`Achievement unlocked: ${names[id]}`);
      }
    },
    [pushToast],
  );

  // ---- habits ----------------------------------------------------------

  const addHabit = useCallback(
    async (draft: HabitDraft) => {
      const now = Date.now();
      const habit: Habit = {
        id: uid(),
        name: draft.name.trim() || "Untitled habit",
        description: draft.description.trim(),
        icon: draft.icon,
        category: draft.category,
        frequency: draft.frequency,
        startDate: draft.startDate,
        reminderTime: draft.reminderTime,
        target: Math.max(1, Math.round(draft.target)),
        targetUnit: draft.targetUnit.trim(),
        color: draft.color,
        active: draft.active,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      const next = { ...stateRef.current, habits: [...stateRef.current.habits, habit] };
      await commit(next, () => put(STORES.habits, habit));
      pushToast({ title: "Habit created", description: habit.name, tone: "success" });
      return habit;
    },
    [commit, pushToast],
  );

  const updateHabit = useCallback(
    async (id: string, patch: Partial<HabitDraft>) => {
      const existing = stateRef.current.habits.find((h) => h.id === id);
      if (!existing) return;

      const updated: Habit = {
        ...existing,
        ...patch,
        name: (patch.name ?? existing.name).trim() || existing.name,
        target: Math.max(1, Math.round(patch.target ?? existing.target)),
        updatedAt: Date.now(),
      };

      const next = {
        ...stateRef.current,
        habits: stateRef.current.habits.map((h) => (h.id === id ? updated : h)),
      };
      await commit(next, () => put(STORES.habits, updated));
      pushToast({ title: "Habit updated", description: updated.name, tone: "default" });
    },
    [commit, pushToast],
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      const current = stateRef.current;
      const habit = current.habits.find((h) => h.id === id);
      if (!habit) return;

      const doomed = current.completions.filter((c) => c.habitId === id);
      const next: AppState = {
        ...current,
        habits: current.habits.filter((h) => h.id !== id),
        completions: current.completions.filter((c) => c.habitId !== id),
      };

      await commit(next, async () => {
        await remove(STORES.habits, id);
        await removeMany(
          STORES.completions,
          doomed.map((c) => c.id),
        );
      });

      pushToast({
        title: "Habit deleted",
        description: `${habit.name} and its ${doomed.length} completion${doomed.length === 1 ? "" : "s"}`,
        tone: "danger",
      });
    },
    [commit, pushToast],
  );

  const setHabitArchived = useCallback(
    async (id: string, archived: boolean) => {
      const existing = stateRef.current.habits.find((h) => h.id === id);
      if (!existing) return;
      const updated = { ...existing, archived, updatedAt: Date.now() };
      const next = {
        ...stateRef.current,
        habits: stateRef.current.habits.map((h) => (h.id === id ? updated : h)),
      };
      await commit(next, () => put(STORES.habits, updated));
      pushToast({
        title: archived ? "Habit archived" : "Habit restored",
        description: existing.name,
        tone: "default",
      });
    },
    [commit, pushToast],
  );

  const setHabitActive = useCallback(
    async (id: string, active: boolean) => {
      const existing = stateRef.current.habits.find((h) => h.id === id);
      if (!existing) return;
      const updated = { ...existing, active, updatedAt: Date.now() };
      const next = {
        ...stateRef.current,
        habits: stateRef.current.habits.map((h) => (h.id === id ? updated : h)),
      };
      await commit(next, () => put(STORES.habits, updated));
      pushToast({
        title: active ? "Habit resumed" : "Habit paused",
        description: existing.name,
        tone: "default",
      });
    },
    [commit, pushToast],
  );

  /** Write a specific count for a habit/day, removing the row when it hits 0. */
  const setCount = useCallback(
    async (habitId: string, date: DateKey, count: number, announce = false) => {
      const current = stateRef.current;
      const habit = current.habits.find((h) => h.id === habitId);
      if (!habit) return;

      const id = `${habitId}:${date}`;
      const clamped = Math.max(0, Math.round(count));

      if (clamped === 0) {
        const next: AppState = {
          ...current,
          completions: current.completions.filter((c) => c.id !== id),
        };
        await commit(next, () => remove(STORES.completions, id));
        if (announce) setAnnouncement(`${habit.name} marked as not done`);
        return;
      }

      const record: HabitCompletion = {
        id,
        habitId,
        date,
        count: clamped,
        completedAt: Date.now(),
      };

      const exists = current.completions.some((c) => c.id === id);
      const next: AppState = {
        ...current,
        completions: exists
          ? current.completions.map((c) => (c.id === id ? record : c))
          : [...current.completions, record],
      };

      await commit(next, () => put(STORES.completions, record));

      if (announce) {
        const done = clamped >= habit.target;
        setAnnouncement(
          done
            ? `${habit.name} completed`
            : `${habit.name} progress ${clamped} of ${habit.target}`,
        );
      }
    },
    [commit],
  );

  const completeHabit = useCallback(
    async (habitId: string, date: DateKey = todayKey()) => {
      const current = stateRef.current;
      const habit = current.habits.find((h) => h.id === habitId);
      if (!habit) return;
      const existing = current.completions.find((c) => c.id === `${habitId}:${date}`);
      const nextCount = Math.min(habit.target, (existing?.count ?? 0) + 1);
      await setCount(habitId, date, nextCount, true);
    },
    [setCount],
  );

  const decrementHabit = useCallback(
    async (habitId: string, date: DateKey = todayKey()) => {
      const existing = stateRef.current.completions.find((c) => c.id === `${habitId}:${date}`);
      await setCount(habitId, date, Math.max(0, (existing?.count ?? 0) - 1), true);
    },
    [setCount],
  );

  const undoHabit = useCallback(
    async (habitId: string, date: DateKey = todayKey()) => {
      await setCount(habitId, date, 0, true);
    },
    [setCount],
  );

  const toggleHabit = useCallback(
    async (habitId: string, date: DateKey = todayKey()) => {
      const current = stateRef.current;
      const habit = current.habits.find((h) => h.id === habitId);
      if (!habit) return;
      const existing = current.completions.find((c) => c.id === `${habitId}:${date}`);
      const done = (existing?.count ?? 0) >= habit.target;
      await setCount(habitId, date, done ? 0 : habit.target, true);
    },
    [setCount],
  );

  // ---- tasks -----------------------------------------------------------

  const addTask = useCallback(
    async (draft: TaskDraft) => {
      const now = Date.now();
      const sameDay = stateRef.current.tasks.filter((t) => t.date === draft.date);
      const task: Task = {
        id: uid(),
        title: draft.title.trim() || "Untitled task",
        date: draft.date,
        priority: draft.priority,
        dueTime: draft.dueTime,
        done: false,
        completedAt: null,
        order: sameDay.length,
        createdAt: now,
        updatedAt: now,
      };

      const next = { ...stateRef.current, tasks: [...stateRef.current.tasks, task] };
      await commit(next, () => put(STORES.tasks, task));
      return task;
    },
    [commit],
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<TaskDraft>) => {
      const existing = stateRef.current.tasks.find((t) => t.id === id);
      if (!existing) return;

      const updated: Task = {
        ...existing,
        ...patch,
        title: (patch.title ?? existing.title).trim() || existing.title,
        updatedAt: Date.now(),
      };

      const next = {
        ...stateRef.current,
        tasks: stateRef.current.tasks.map((t) => (t.id === id ? updated : t)),
      };
      await commit(next, () => put(STORES.tasks, updated));
    },
    [commit],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const current = stateRef.current;
      const task = current.tasks.find((t) => t.id === id);
      if (!task) return;

      const next: AppState = { ...current, tasks: current.tasks.filter((t) => t.id !== id) };
      await commit(next, () => remove(STORES.tasks, id));

      // Deleting a task is easy to fat-finger, so offer a real undo.
      pushToast({
        title: "Task deleted",
        description: task.title,
        tone: "danger",
        onUndo: () => {
          void (async () => {
            const restored = { ...task, updatedAt: Date.now() };
            const after = {
              ...stateRef.current,
              tasks: [...stateRef.current.tasks, restored],
            };
            await commit(after, () => put(STORES.tasks, restored));
          })();
        },
      });
    },
    [commit, pushToast],
  );

  const toggleTask = useCallback(
    async (id: string) => {
      const current = stateRef.current;
      const task = current.tasks.find((t) => t.id === id);
      if (!task) return;

      const updated: Task = {
        ...task,
        done: !task.done,
        completedAt: task.done ? null : Date.now(),
        updatedAt: Date.now(),
      };

      const next = {
        ...current,
        tasks: current.tasks.map((t) => (t.id === id ? updated : t)),
      };
      await commit(next, () => put(STORES.tasks, updated));
      setAnnouncement(updated.done ? `Task completed: ${task.title}` : `Task reopened: ${task.title}`);
    },
    [commit],
  );

  // ---- settings --------------------------------------------------------

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const updated: Settings = { ...stateRef.current.settings, ...patch, id: "settings" };
      const next = { ...stateRef.current, settings: updated };
      await commit(next, () => put(STORES.settings, updated));
    },
    [commit],
  );

  // ---- data ------------------------------------------------------------

  const exportData = useCallback((): BackupFile => {
    const current = stateRef.current;
    return {
      app: "HabitOS",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        settings: current.settings,
        habits: current.habits,
        completions: current.completions,
        tasks: current.tasks,
        achievements: current.achievements,
      },
    };
  }, []);

  const importData = useCallback(
    async (text: string) => {
      const parsed = parseBackup(text);
      if (!parsed) {
        return { ok: false, error: "That file isn't a valid HabitOS backup." };
      }

      await replaceState(parsed);
      const { records } = reconcileAchievements(parsed.achievements, {
        habits: parsed.habits,
        completions: parsed.completions,
        tasks: parsed.tasks,
        index: indexCompletions(parsed.completions),
        tasksByDate: indexTasks(parsed.tasks),
        settings: parsed.settings,
      });

      setState({ ...parsed, achievements: records });
      setStorageError(storageStatus.error);
      pushToast({
        title: "Backup restored",
        description: `${parsed.habits.length} habits, ${parsed.tasks.length} tasks`,
        tone: "success",
      });
      return { ok: true };
    },
    [pushToast],
  );

  const resetAll = useCallback(async () => {
    await wipeAll();
    const fresh: AppState = {
      settings: { ...DEFAULT_SETTINGS },
      habits: [],
      completions: [],
      tasks: [],
      achievements: [],
    };
    const { records } = reconcileAchievements([], {
      habits: [],
      completions: [],
      tasks: [],
      index: indexCompletions([]),
      tasksByDate: indexTasks([]),
      settings: fresh.settings,
    });
    setState({ ...fresh, achievements: records });
    await put(STORES.settings, fresh.settings);
    pushToast({ title: "All data reset", tone: "danger" });
  }, [pushToast]);

  // ---- derived ---------------------------------------------------------

  const completionIndex = useMemo(() => indexCompletions(state.completions), [state.completions]);
  const tasksByDate = useMemo(() => indexTasks(state.tasks), [state.tasks]);

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived).sort((a, b) => a.createdAt - b.createdAt),
    [state.habits],
  );
  const archivedHabits = useMemo(
    () => state.habits.filter((h) => h.archived).sort((a, b) => b.updatedAt - a.updatedAt),
    [state.habits],
  );

  const value = useMemo<StoreValue>(
    () => ({
      ready,
      degraded: !storageStatus.persistent,
      storageError,
      settings: state.settings,
      habits: state.habits,
      completions: state.completions,
      tasks: state.tasks,
      achievements: state.achievements,
      completionIndex,
      tasksByDate,
      activeHabits,
      archivedHabits,
      toasts,
      dismissToast,
      announcement,
      addHabit,
      updateHabit,
      deleteHabit,
      setHabitArchived,
      setHabitActive,
      completeHabit,
      decrementHabit,
      undoHabit,
      toggleHabit,
      addTask,
      updateTask,
      deleteTask,
      toggleTask,
      updateSettings,
      exportData,
      importData,
      resetAll,
    }),
    [
      ready,
      storageError,
      state,
      completionIndex,
      tasksByDate,
      activeHabits,
      archivedHabits,
      toasts,
      dismissToast,
      announcement,
      addHabit,
      updateHabit,
      deleteHabit,
      setHabitArchived,
      setHabitActive,
      completeHabit,
      decrementHabit,
      undoHabit,
      toggleHabit,
      addTask,
      updateTask,
      deleteTask,
      toggleTask,
      updateSettings,
      exportData,
      importData,
      resetAll,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside <StoreProvider>");
  return context;
}
