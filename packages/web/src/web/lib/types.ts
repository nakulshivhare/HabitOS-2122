/**
 * HabitOS data model.
 *
 * Design rule: this file describes *stored* records only. Every statistic —
 * streaks, percentages, calendar summaries, chart series, insights — is derived
 * at read time from habits + completions + tasks (see lib/stats.ts). Nothing
 * derived is ever persisted, so stored data can never disagree with the UI.
 */

/** A calendar day key in local time, `YYYY-MM-DD`. The join key for everything. */
export type DateKey = string;

export type HabitFrequency =
  | { kind: "daily" }
  /** N times per calendar week (week start honours the user's setting). */
  | { kind: "weekly"; timesPerWeek: number }
  /** Specific weekdays, 0 = Sunday … 6 = Saturday. */
  | { kind: "custom"; weekdays: number[] };

export type AccentName = "indigo" | "emerald" | "amber" | "rose";

export type HabitColor = "indigo" | "emerald" | "amber" | "rose" | "sky" | "violet" | "lime" | "cyan";

export interface Habit {
  id: string;
  name: string;
  description: string;
  /** Lucide icon name, resolved through lib/icons.ts. */
  icon: string;
  category: string;
  frequency: HabitFrequency;
  /** `YYYY-MM-DD`. Days before this are not counted as missed. */
  startDate: DateKey;
  /** `HH:MM` local, or null for no reminder. */
  reminderTime: string | null;
  /** How many units count as "done" for one day. 1 = a simple check. */
  target: number;
  /** Unit label shown next to the target, e.g. "glasses", "pages", "min". */
  targetUnit: string;
  color: HabitColor;
  /** false = paused: not counted in today's totals, history retained. */
  active: boolean;
  /** Archived habits are hidden from the main list but keep all history. */
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * One record per habit per day that has any progress. Absence of a record
 * means "not done" — we never write zero rows, which keeps the store small
 * and makes "missed day" a pure calculation.
 */
export interface HabitCompletion {
  /** `${habitId}:${date}` — makes completion writes idempotent. */
  id: string;
  habitId: string;
  date: DateKey;
  /** Units completed. Compared against the habit's target for that day. */
  count: number;
  completedAt: number;
}

export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  title: string;
  /** The day this task belongs to. Tasks are day-scoped, like the checklist. */
  date: DateKey;
  priority: TaskPriority;
  /** `HH:MM` local, or null for no specific time. */
  dueTime: string | null;
  done: boolean;
  /** Timestamp of completion, or null while pending. */
  completedAt: number | null;
  /** Manual ordering within a day. */
  order: number;
  createdAt: number;
  updatedAt: number;
}

export type AchievementId =
  | "first-habit-completed"
  | "streak-7"
  | "streak-30"
  | "completions-100"
  | "perfect-week"
  | "perfect-month";

export interface AchievementRecord {
  id: AchievementId;
  /** Epoch ms when the condition was first met, or null while locked. */
  unlockedAt: number | null;
}

export type DateFormat = "iso" | "dmy" | "mdy" | "long";
export type TimeFormat = "12h" | "24h";
/** 0 = Sunday, 1 = Monday. */
export type WeekStart = 0 | 1;

export interface Settings {
  /** Single-row store; always "settings". */
  id: "settings";
  userName: string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  weekStart: WeekStart;
  accent: AccentName;

  // Habit defaults — prefilled into the new-habit form.
  defaultTarget: number;
  defaultReminderTime: string | null;
  defaultCategory: string;
  /**
   * Streak rule. "strict" breaks a streak on any missed scheduled day;
   * "forgiving" allows one missed day without breaking it.
   */
  streakRule: "strict" | "forgiving";

  // Reminders
  notificationsEnabled: boolean;
  habitRemindersEnabled: boolean;
  taskRemindersEnabled: boolean;
  dailyReminderEnabled: boolean;
  /** `HH:MM` for the daily nudge. */
  dailyReminderTime: string;

  /** Bumped when the shape changes so migrations can run. */
  schemaVersion: number;
}

/** The full portable backup written by Settings → Export. */
export interface BackupFile {
  app: "HabitOS";
  version: number;
  exportedAt: string;
  data: {
    settings: Settings;
    habits: Habit[];
    completions: HabitCompletion[];
    tasks: Task[];
    achievements: AchievementRecord[];
  };
}

export const DEFAULT_SETTINGS: Settings = {
  id: "settings",
  userName: "",
  dateFormat: "long",
  timeFormat: "12h",
  weekStart: 1,
  accent: "indigo",
  defaultTarget: 1,
  defaultReminderTime: null,
  defaultCategory: "General",
  streakRule: "strict",
  notificationsEnabled: false,
  habitRemindersEnabled: true,
  taskRemindersEnabled: true,
  dailyReminderEnabled: false,
  dailyReminderTime: "20:00",
  schemaVersion: 1,
};

export const HABIT_CATEGORIES = [
  "General",
  "Health",
  "Fitness",
  "Mind",
  "Learning",
  "Work",
  "Finance",
  "Social",
  "Creative",
] as const;

export const HABIT_COLORS: HabitColor[] = [
  "indigo",
  "violet",
  "sky",
  "cyan",
  "emerald",
  "lime",
  "amber",
  "rose",
];
