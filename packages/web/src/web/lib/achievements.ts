/**
 * Achievements. Unlock conditions are evaluated against real stored data on
 * every mutation — there is no way to unlock one by any means other than
 * actually doing the work. Once unlocked, the timestamp is persisted so an
 * achievement never re-locks if history is later edited.
 */

import { addDays, daysBetween, endOfMonth, rangeKeys, startOfMonth, todayKey } from "./date";
import {
  daySummary,
  habitStreak,
  overallStreak,
  type CompletionIndex,
} from "./stats";
import type {
  AchievementId,
  AchievementRecord,
  DateKey,
  Habit,
  HabitCompletion,
  Settings,
  Task,
} from "./types";

export interface AchievementDef {
  id: AchievementId;
  name: string;
  description: string;
  /** Lucide icon name. */
  icon: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "first-habit-completed",
    name: "First Step",
    description: "Complete a habit for the first time",
    icon: "Footprints",
  },
  {
    id: "streak-7",
    name: "7-Day Streak",
    description: "Keep a streak alive for 7 days",
    icon: "Flame",
  },
  {
    id: "streak-30",
    name: "30-Day Streak",
    description: "Keep a streak alive for 30 days",
    icon: "Zap",
  },
  {
    id: "completions-100",
    name: "Century",
    description: "Log 100 habit completions",
    icon: "Trophy",
  },
  {
    id: "perfect-week",
    name: "Perfect Week",
    description: "Complete every scheduled habit for 7 days straight",
    icon: "CalendarCheck",
  },
  {
    id: "perfect-month",
    name: "Perfect Month",
    description: "Finish a full calendar month with every scheduled habit done",
    icon: "Crown",
  },
];

export interface AchievementProgress {
  def: AchievementDef;
  unlocked: boolean;
  unlockedAt: number | null;
  /** 0–1 progress toward unlocking, for the locked state. */
  progress: number;
  /** Human-readable progress, e.g. "62 / 100". */
  progressLabel: string;
}

interface EvalInput {
  habits: Habit[];
  completions: HabitCompletion[];
  tasks: Task[];
  index: CompletionIndex;
  tasksByDate: Map<DateKey, Task[]>;
  settings: Settings;
  today?: DateKey;
}

/** The longest streak available anywhere — overall, or any single habit. */
function bestStreak(input: EvalInput, today: DateKey): number {
  const { habits, index, tasksByDate, settings } = input;
  const overall = overallStreak(habits, index, tasksByDate, settings, today);
  let best = overall.longest;

  for (const habit of habits) {
    // Weekly habits count in weeks, so they'd inflate a day-based threshold.
    if (habit.frequency.kind === "weekly") continue;
    const streak = habitStreak(habit, index, settings, today);
    best = Math.max(best, streak.longest);
  }

  return best;
}

/** Number of habit completions that actually met their target. */
function completionCount(input: EvalInput): number {
  const targets = new Map(input.habits.map((h) => [h.id, h.target]));
  return input.completions.filter((c) => c.count >= (targets.get(c.habitId) ?? 1)).length;
}

/** Longest run of consecutive fully-completed days across all history. */
function longestPerfectRun(input: EvalInput, today: DateKey): number {
  const { habits, completions, tasks, index, tasksByDate, settings } = input;
  const dates = [...new Set([...completions.map((c) => c.date), ...tasks.map((t) => t.date)])].sort();
  const first = dates[0];
  if (!first) return 0;

  let run = 0;
  let longest = 0;
  for (const day of rangeKeys(first, today)) {
    const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
    const perfect = summary.habitsDue > 0 && summary.habitsCompleted === summary.habitsDue;
    run = perfect ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/** True when some completed calendar month has every scheduled habit done. */
function hasPerfectMonth(input: EvalInput, today: DateKey): boolean {
  const { habits, completions, index, tasksByDate, settings } = input;
  if (completions.length === 0) return false;

  const months = new Set(completions.map((c) => c.date.slice(0, 7)));

  for (const month of months) {
    const monthKey = `${month}-01`;
    const last = endOfMonth(monthKey);
    // Only judge months that have finished.
    if (daysBetween(last, today) < 0) continue;

    const days = rangeKeys(startOfMonth(monthKey), last);
    let hadAnyDue = false;
    let allPerfect = true;

    for (const day of days) {
      const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
      if (summary.habitsDue === 0) continue; // nothing scheduled — doesn't spoil the month
      hadAnyDue = true;
      if (summary.habitsCompleted !== summary.habitsDue) {
        allPerfect = false;
        break;
      }
    }

    if (hadAnyDue && allPerfect) return true;
  }

  return false;
}

interface Condition {
  met: boolean;
  progress: number;
  progressLabel: string;
}

function evaluateAll(input: EvalInput): Record<AchievementId, Condition> {
  const today = input.today ?? todayKey();

  const completions = completionCount(input);
  const streak = bestStreak(input, today);
  const perfectRun = longestPerfectRun(input, today);
  const perfectMonth = hasPerfectMonth(input, today);

  const ratio = (value: number, target: number) => Math.max(0, Math.min(1, value / target));

  return {
    "first-habit-completed": {
      met: completions >= 1,
      progress: ratio(completions, 1),
      progressLabel: `${Math.min(completions, 1)} / 1`,
    },
    "streak-7": {
      met: streak >= 7,
      progress: ratio(streak, 7),
      progressLabel: `${Math.min(streak, 7)} / 7 days`,
    },
    "streak-30": {
      met: streak >= 30,
      progress: ratio(streak, 30),
      progressLabel: `${Math.min(streak, 30)} / 30 days`,
    },
    "completions-100": {
      met: completions >= 100,
      progress: ratio(completions, 100),
      progressLabel: `${Math.min(completions, 100)} / 100`,
    },
    "perfect-week": {
      met: perfectRun >= 7,
      progress: ratio(perfectRun, 7),
      progressLabel: `${Math.min(perfectRun, 7)} / 7 days`,
    },
    "perfect-month": {
      met: perfectMonth,
      progress: perfectMonth ? 1 : 0,
      progressLabel: perfectMonth ? "Complete" : "Not yet",
    },
  };
}

/**
 * Recompute achievement records, preserving existing unlock timestamps.
 * Returns the merged list plus any ids newly unlocked by this evaluation, so
 * the caller can announce them.
 */
export function reconcileAchievements(
  existing: AchievementRecord[],
  input: EvalInput,
): { records: AchievementRecord[]; newlyUnlocked: AchievementId[] } {
  const conditions = evaluateAll(input);
  const byId = new Map(existing.map((r) => [r.id, r]));
  const records: AchievementRecord[] = [];
  const newlyUnlocked: AchievementId[] = [];
  const now = Date.now();

  for (const def of ACHIEVEMENTS) {
    const prior = byId.get(def.id);
    const alreadyUnlocked = prior?.unlockedAt != null;
    const condition = conditions[def.id];

    if (alreadyUnlocked) {
      records.push({ id: def.id, unlockedAt: prior?.unlockedAt ?? now });
      continue;
    }

    if (condition?.met) {
      records.push({ id: def.id, unlockedAt: now });
      newlyUnlocked.push(def.id);
    } else {
      records.push({ id: def.id, unlockedAt: null });
    }
  }

  return { records, newlyUnlocked };
}

/** Achievement list with live progress, for the Progress page. */
export function achievementProgress(
  records: AchievementRecord[],
  input: EvalInput,
): AchievementProgress[] {
  const conditions = evaluateAll(input);
  const byId = new Map(records.map((r) => [r.id, r]));

  return ACHIEVEMENTS.map((def) => {
    const record = byId.get(def.id);
    const condition = conditions[def.id];
    const unlocked = record?.unlockedAt != null;

    return {
      def,
      unlocked,
      unlockedAt: record?.unlockedAt ?? null,
      progress: unlocked ? 1 : (condition?.progress ?? 0),
      progressLabel: unlocked ? "Unlocked" : (condition?.progressLabel ?? ""),
    };
  });
}

/** Yesterday-aware helper used by the daily reminder copy. */
export function streakAtRisk(input: EvalInput): boolean {
  const today = input.today ?? todayKey();
  const yesterday = addDays(today, -1);
  const summary = daySummary(
    yesterday,
    input.habits,
    input.index,
    input.tasksByDate,
    input.settings.weekStart,
  );
  const wasPerfect = summary.habitsDue > 0 && summary.habitsCompleted === summary.habitsDue;
  if (!wasPerfect) return false;

  const todaySummary = daySummary(
    today,
    input.habits,
    input.index,
    input.tasksByDate,
    input.settings.weekStart,
  );
  return todaySummary.habitsDue > 0 && todaySummary.habitsCompleted < todaySummary.habitsDue;
}
