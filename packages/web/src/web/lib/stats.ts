/**
 * Derived statistics.
 *
 * Nothing in here is persisted. Every streak, percentage, chart series and
 * insight is computed from the stored habits / completions / tasks, so the
 * numbers can never drift out of sync with the underlying records.
 */

import {
  addDays,
  daysBetween,
  endOfMonth,
  fromKey,
  lastNDays,
  rangeKeys,
  startOfMonth,
  startOfWeek,
  todayKey,
  weekday,
  WEEKDAY_LONG,
} from "./date";
import type {
  DateKey,
  Habit,
  HabitCompletion,
  Settings,
  Task,
  WeekStart,
} from "./types";

// ---------------------------------------------------------------------------
// Indexing
// ---------------------------------------------------------------------------

/** `${habitId}:${date}` → count, for O(1) lookups during heavy iteration. */
export type CompletionIndex = Map<string, number>;

export function indexCompletions(completions: HabitCompletion[]): CompletionIndex {
  const index: CompletionIndex = new Map();
  for (const c of completions) index.set(`${c.habitId}:${c.date}`, c.count);
  return index;
}

export function getCount(index: CompletionIndex, habitId: string, date: DateKey): number {
  return index.get(`${habitId}:${date}`) ?? 0;
}

/** date → tasks, so day summaries don't rescan the whole task list. */
export function indexTasks(tasks: Task[]): Map<DateKey, Task[]> {
  const index = new Map<DateKey, Task[]>();
  for (const task of tasks) {
    const list = index.get(task.date);
    if (list) list.push(task);
    else index.set(task.date, [task]);
  }
  return index;
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

/** Weekly habits count their quota against the user's week start. */
function weekCompletionCount(
  habit: Habit,
  index: CompletionIndex,
  date: DateKey,
  weekStart: WeekStart,
): number {
  const start = startOfWeek(date, weekStart);
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(start, i);
    if (getCount(index, habit.id, day) >= habit.target) total++;
  }
  return total;
}

/**
 * Is this habit expected on this day?
 *
 *  - daily  → every day from its start date
 *  - custom → only the selected weekdays
 *  - weekly → every day *until* the weekly quota is met, then it drops off the
 *             list for the rest of that week
 *
 * Archived/inactive habits are never scheduled, and nothing is scheduled
 * before the habit's start date.
 */
export function isScheduled(
  habit: Habit,
  date: DateKey,
  index: CompletionIndex,
  weekStart: WeekStart,
): boolean {
  if (habit.archived || !habit.active) return false;
  if (daysBetween(habit.startDate, date) < 0) return false;

  switch (habit.frequency.kind) {
    case "daily":
      return true;
    case "custom":
      return habit.frequency.weekdays.includes(weekday(date));
    case "weekly": {
      // Already done today → still "scheduled" so it shows as completed.
      if (getCount(index, habit.id, date) >= habit.target) return true;
      const done = weekCompletionCount(habit, index, date, weekStart);
      return done < habit.frequency.timesPerWeek;
    }
  }
}

/** Progress on a single day as a 0–1 ratio of the habit's target. */
export function habitDayRatio(habit: Habit, index: CompletionIndex, date: DateKey): number {
  const count = getCount(index, habit.id, date);
  if (habit.target <= 0) return count > 0 ? 1 : 0;
  return Math.min(1, count / habit.target);
}

export function isHabitDone(habit: Habit, index: CompletionIndex, date: DateKey): boolean {
  return getCount(index, habit.id, date) >= habit.target;
}

// ---------------------------------------------------------------------------
// Completion levels — the shared visual language
// ---------------------------------------------------------------------------

export type CompletionLevel = 0 | 1 | 2 | 3 | 4 | 5;

/** 0% · 1–24% · 25–49% · 50–74% · 75–99% · 100% */
export function completionLevel(ratio: number): CompletionLevel {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  if (ratio >= 1) return 5;
  const pct = Math.floor(ratio * 100);
  if (pct < 25) return 1;
  if (pct < 50) return 2;
  if (pct < 75) return 3;
  return 4;
}

export const LEVEL_LABELS: Record<CompletionLevel, string> = {
  0: "No completion",
  1: "Low completion",
  2: "Moderate completion",
  3: "Good completion",
  4: "Strong completion",
  5: "Complete",
};

// ---------------------------------------------------------------------------
// Day summary
// ---------------------------------------------------------------------------

export interface DaySummary {
  date: DateKey;
  habitsDue: number;
  habitsCompleted: number;
  /** Sum of partial ratios — lets a half-done habit still show progress. */
  habitProgress: number;
  tasksTotal: number;
  tasksCompleted: number;
  /** 0–1 across habits *and* tasks. */
  ratio: number;
  level: CompletionLevel;
  /** False when nothing was scheduled and no tasks existed — "no data". */
  hasData: boolean;
}

export function daySummary(
  date: DateKey,
  habits: Habit[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  weekStart: WeekStart,
): DaySummary {
  let habitsDue = 0;
  let habitsCompleted = 0;
  let habitProgress = 0;

  for (const habit of habits) {
    // A habit archived *after* the fact still counts on days it was completed.
    const count = getCount(index, habit.id, date);
    const scheduled = isScheduled(habit, date, index, weekStart);
    if (!scheduled && count === 0) continue;

    habitsDue++;
    habitProgress += habitDayRatio(habit, index, date);
    if (count >= habit.target) habitsCompleted++;
  }

  const tasks = tasksByDate.get(date) ?? [];
  const tasksTotal = tasks.length;
  const tasksCompleted = tasks.filter((t) => t.done).length;

  const denominator = habitsDue + tasksTotal;
  const numerator = habitProgress + tasksCompleted;
  const ratio = denominator === 0 ? 0 : Math.min(1, numerator / denominator);

  return {
    date,
    habitsDue,
    habitsCompleted,
    habitProgress,
    tasksTotal,
    tasksCompleted,
    ratio,
    level: denominator === 0 ? 0 : completionLevel(ratio),
    hasData: denominator > 0,
  };
}

// ---------------------------------------------------------------------------
// Streaks
// ---------------------------------------------------------------------------

export interface StreakResult {
  current: number;
  longest: number;
  /** Weekly habits streak in weeks; everything else in days. */
  unit: "day" | "week";
}

/**
 * All days a habit was expected, from its start date up to `end`.
 * For weekly habits this returns week-start keys instead (one entry per week).
 */
function scheduledDays(habit: Habit, end: DateKey, weekStart: WeekStart): DateKey[] {
  const from = habit.startDate;
  if (daysBetween(from, end) < 0) return [];

  if (habit.frequency.kind === "weekly") {
    const out: DateKey[] = [];
    let cursor = startOfWeek(from, weekStart);
    while (daysBetween(cursor, end) >= 0) {
      out.push(cursor);
      cursor = addDays(cursor, 7);
    }
    return out;
  }

  return rangeKeys(from, end).filter((day) =>
    habit.frequency.kind === "custom" ? habit.frequency.weekdays.includes(weekday(day)) : true,
  );
}

/** Did the habit satisfy the given period (day, or week for weekly habits)? */
function satisfiedPeriod(
  habit: Habit,
  period: DateKey,
  index: CompletionIndex,
  weekStart: WeekStart,
): boolean {
  if (habit.frequency.kind === "weekly") {
    return weekCompletionCount(habit, index, period, weekStart) >= habit.frequency.timesPerWeek;
  }
  return getCount(index, habit.id, period) >= habit.target;
}

/**
 * Current + longest streak for one habit.
 *
 * The in-progress period never breaks a streak: if today (or this week) isn't
 * done yet, the streak is measured up to the previous period instead.
 *
 * Streak rule "forgiving" tolerates a single missed period inside a run;
 * two consecutive misses always break it.
 */
export function habitStreak(
  habit: Habit,
  index: CompletionIndex,
  settings: Settings,
  today: DateKey = todayKey(),
): StreakResult {
  const weekStart = settings.weekStart;
  const unit: "day" | "week" = habit.frequency.kind === "weekly" ? "week" : "day";
  const periods = scheduledDays(habit, today, weekStart);
  if (periods.length === 0) return { current: 0, longest: 0, unit };

  const forgiving = settings.streakRule === "forgiving";
  const satisfied = periods.map((p) => satisfiedPeriod(habit, p, index, weekStart));

  // Longest run anywhere in history.
  let longest = 0;
  let run = 0;
  let misses = 0;
  for (const ok of satisfied) {
    if (ok) {
      run++;
      longest = Math.max(longest, run);
      misses = 0;
    } else if (forgiving && misses === 0 && run > 0) {
      misses = 1; // tolerated — run continues but this period adds nothing
    } else {
      run = 0;
      misses = 0;
    }
  }

  // Current run, walking backwards. The final period is in progress, so an
  // unfinished "today" is skipped rather than counted as a miss.
  let index2 = satisfied.length - 1;
  if (!satisfied[index2]) index2--;

  let current = 0;
  misses = 0;
  for (let i = index2; i >= 0; i--) {
    if (satisfied[i]) {
      current++;
      misses = 0;
    } else if (forgiving && misses === 0) {
      misses = 1;
    } else {
      break;
    }
  }

  return { current, longest: Math.max(longest, current), unit };
}

/**
 * Overall streak — consecutive days where every due habit was completed.
 * Today counts only once it's fully done, so the number never flickers down.
 */
export function overallStreak(
  habits: Habit[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): { current: number; longest: number } {
  const earliest = habits.reduce<DateKey | null>(
    (min, h) => (min === null || daysBetween(h.startDate, min) > 0 ? h.startDate : min),
    null,
  );
  if (!earliest) return { current: 0, longest: 0 };

  const days = rangeKeys(earliest, today);
  const perfect = days.map((day) => {
    const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
    return summary.habitsDue > 0 && summary.habitsCompleted === summary.habitsDue;
  });

  let longest = 0;
  let run = 0;
  for (const ok of perfect) {
    run = ok ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  let cursor = perfect.length - 1;
  if (!perfect[cursor]) cursor--; // today still in progress
  let current = 0;
  for (let i = cursor; i >= 0; i--) {
    if (!perfect[i]) break;
    current++;
  }

  return { current, longest: Math.max(longest, current) };
}

// ---------------------------------------------------------------------------
// Per-habit statistics
// ---------------------------------------------------------------------------

export interface HabitStats {
  habitId: string;
  current: number;
  longest: number;
  unit: "day" | "week";
  /** Completed ÷ scheduled over the habit's whole life, 0–1. */
  rate: number;
  totalCompletions: number;
  scheduledCount: number;
  missedDays: number;
  /** Ratio for today specifically. */
  todayRatio: number;
  doneToday: boolean;
  dueToday: boolean;
}

export function habitStats(
  habit: Habit,
  index: CompletionIndex,
  settings: Settings,
  today: DateKey = todayKey(),
): HabitStats {
  const streak = habitStreak(habit, index, settings, today);
  const periods = scheduledDays(habit, today, settings.weekStart);

  let satisfiedCount = 0;
  for (const period of periods) {
    if (satisfiedPeriod(habit, period, index, settings.weekStart)) satisfiedCount++;
  }

  // Total completions = every day with any recorded progress meeting target.
  let totalCompletions = 0;
  for (const [key, count] of index) {
    if (key.startsWith(`${habit.id}:`) && count >= habit.target) totalCompletions++;
  }

  // The in-progress period isn't a miss yet.
  const closedPeriods = Math.max(0, periods.length - 1);
  const missed = Math.max(
    0,
    closedPeriods -
      periods.slice(0, -1).filter((p) => satisfiedPeriod(habit, p, index, settings.weekStart)).length,
  );

  return {
    habitId: habit.id,
    current: streak.current,
    longest: streak.longest,
    unit: streak.unit,
    rate: periods.length === 0 ? 0 : satisfiedCount / periods.length,
    totalCompletions,
    scheduledCount: periods.length,
    missedDays: missed,
    todayRatio: habitDayRatio(habit, index, today),
    doneToday: isHabitDone(habit, index, today),
    dueToday: isScheduled(habit, today, index, settings.weekStart),
  };
}

// ---------------------------------------------------------------------------
// Aggregate / analytics
// ---------------------------------------------------------------------------

export interface OverviewStats {
  totalHabits: number;
  activeHabits: number;
  archivedHabits: number;
  currentStreak: number;
  longestStreak: number;
  /** Mean daily completion over the last 30 days with data, 0–1. */
  averageCompletion: number;
  totalCompletions: number;
  tasksCompleted: number;
  tasksTotal: number;
  /** Days at 100% habit completion. */
  productiveDays: number;
}

export function overviewStats(
  habits: Habit[],
  completions: HabitCompletion[],
  tasks: Task[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): OverviewStats {
  const streak = overallStreak(habits, index, tasksByDate, settings, today);

  const window = lastNDays(30, today);
  const summaries = window.map((day) =>
    daySummary(day, habits, index, tasksByDate, settings.weekStart),
  );
  const withData = summaries.filter((s) => s.hasData);
  const averageCompletion =
    withData.length === 0 ? 0 : withData.reduce((sum, s) => sum + s.ratio, 0) / withData.length;

  // Productive days across all history, not just the 30-day window.
  const allDates = new Set<DateKey>([...completions.map((c) => c.date), ...tasks.map((t) => t.date)]);
  let productiveDays = 0;
  for (const day of allDates) {
    const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
    if (summary.habitsDue > 0 && summary.habitsCompleted === summary.habitsDue) productiveDays++;
  }

  // A completion row counts once it meets its habit's target.
  const targets = new Map(habits.map((h) => [h.id, h.target]));
  const totalCompletions = completions.filter((c) => c.count >= (targets.get(c.habitId) ?? 1)).length;

  return {
    totalHabits: habits.filter((h) => !h.archived).length,
    activeHabits: habits.filter((h) => h.active && !h.archived).length,
    archivedHabits: habits.filter((h) => h.archived).length,
    currentStreak: streak.current,
    longestStreak: streak.longest,
    averageCompletion,
    totalCompletions,
    tasksCompleted: tasks.filter((t) => t.done).length,
    tasksTotal: tasks.length,
    productiveDays,
  };
}

export interface SeriesPoint {
  label: string;
  /** 0–1 */
  value: number;
  /** Present for day-based series so charts can link back to a date. */
  date?: DateKey;
  hasData?: boolean;
}

/** Daily completion for the last `days` days. */
export function completionSeries(
  days: number,
  habits: Habit[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): SeriesPoint[] {
  return lastNDays(days, today).map((day) => {
    const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
    const date = fromKey(day);
    return {
      label: days <= 7 ? (WEEKDAY_LONG[date.getDay()] ?? "").slice(0, 3) : `${date.getDate()}`,
      value: summary.ratio,
      date: day,
      hasData: summary.hasData,
    };
  });
}

/** Per-habit completion rate, best first — the "habit performance" chart. */
export function habitPerformance(
  habits: Habit[],
  index: CompletionIndex,
  settings: Settings,
  today: DateKey = todayKey(),
): { habit: Habit; rate: number }[] {
  return habits
    .filter((h) => !h.archived)
    .map((habit) => ({ habit, rate: habitStats(habit, index, settings, today).rate }))
    .sort((a, b) => b.rate - a.rate);
}

/** How many of the last `days` days fell into each completion level. */
export function levelDistribution(
  days: number,
  habits: Habit[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): { level: CompletionLevel; count: number }[] {
  const counts = new Map<CompletionLevel, number>([
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 0],
  ]);

  for (const day of lastNDays(days, today)) {
    const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
    const level = summary.hasData ? summary.level : 0;
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }

  return [...counts.entries()].map(([level, count]) => ({ level, count }));
}

/** Overall streak length as it stood on each of the last `days` days. */
export function streakProgression(
  days: number,
  habits: Habit[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): { label: string; value: number; date: DateKey }[] {
  const window = lastNDays(days, today);
  const out: { label: string; value: number; date: DateKey }[] = [];
  let run = 0;

  for (const day of window) {
    const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
    const perfect = summary.habitsDue > 0 && summary.habitsCompleted === summary.habitsDue;
    run = perfect ? run + 1 : 0;
    out.push({ label: `${fromKey(day).getDate()}`, value: run, date: day });
  }

  return out;
}

/** Month-by-month average completion for the last `months` months. */
export function monthlySeries(
  months: number,
  habits: Habit[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): SeriesPoint[] {
  const out: SeriesPoint[] = [];

  for (let i = months - 1; i >= 0; i--) {
    const anchor = fromKey(today);
    anchor.setDate(1);
    anchor.setMonth(anchor.getMonth() - i);
    const monthKey = `${anchor.getFullYear()}-${`${anchor.getMonth() + 1}`.padStart(2, "0")}-01`;

    const from = startOfMonth(monthKey);
    const to = daysBetween(endOfMonth(monthKey), today) < 0 ? today : endOfMonth(monthKey);
    const summaries = rangeKeys(from, to)
      .filter((day) => daysBetween(day, today) >= 0)
      .map((day) => daySummary(day, habits, index, tasksByDate, settings.weekStart))
      .filter((s) => s.hasData);

    out.push({
      label: (WEEKDAY_LONG[0] && anchor.toLocaleString("en-US", { month: "short" })) || "",
      value: summaries.length === 0 ? 0 : summaries.reduce((sum, s) => sum + s.ratio, 0) / summaries.length,
      hasData: summaries.length > 0,
    });
  }

  return out;
}

/** Per-weekday average completion — powers the "most consistent day" insight. */
export function weekdayAverages(
  habits: Habit[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): { weekday: number; label: string; value: number; samples: number }[] {
  const totals = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }));

  for (const day of lastNDays(56, today)) {
    const summary = daySummary(day, habits, index, tasksByDate, settings.weekStart);
    if (!summary.hasData) continue;
    const bucket = totals[weekday(day)];
    if (bucket) {
      bucket.sum += summary.ratio;
      bucket.count++;
    }
  }

  return totals.map((bucket, i) => ({
    weekday: i,
    label: WEEKDAY_LONG[i] ?? "",
    value: bucket.count === 0 ? 0 : bucket.sum / bucket.count,
    samples: bucket.count,
  }));
}

// ---------------------------------------------------------------------------
// Insights — generated from the data, never hard-coded
// ---------------------------------------------------------------------------

export interface Insight {
  id: string;
  /** Drives the icon + accent treatment in the UI. */
  tone: "positive" | "negative" | "neutral";
  title: string;
  detail: string;
}

const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;

export function buildInsights(
  habits: Habit[],
  completions: HabitCompletion[],
  tasks: Task[],
  index: CompletionIndex,
  tasksByDate: Map<DateKey, Task[]>,
  settings: Settings,
  today: DateKey = todayKey(),
): Insight[] {
  const insights: Insight[] = [];
  const live = habits.filter((h) => !h.archived);

  if (live.length === 0) {
    return [
      {
        id: "empty",
        tone: "neutral",
        title: "No habits yet",
        detail: "Add your first habit and insights will start appearing here as you build history.",
      },
    ];
  }

  const performance = habitPerformance(live, index, settings, today);
  // Only judge habits with enough history to be meaningful.
  const rated = performance.filter(
    (p) => habitStats(p.habit, index, settings, today).scheduledCount >= 3,
  );

  if (rated.length > 0) {
    const best = rated[0];
    if (best && best.rate > 0) {
      insights.push({
        id: "strongest",
        tone: "positive",
        title: `${best.habit.name} is your strongest habit`,
        detail: `You're completing it ${pct(best.rate)} of the time it's scheduled.`,
      });
    }

    const worst = rated[rated.length - 1];
    if (worst && rated.length > 1 && worst.rate < 0.6) {
      insights.push({
        id: "weakest",
        tone: "negative",
        title: `${worst.habit.name} needs attention`,
        detail: `Only ${pct(worst.rate)} completion. Try shrinking the target or moving its reminder earlier.`,
      });
    }
  }

  // Week-over-week movement.
  const thisWeek = lastNDays(7, today)
    .map((d) => daySummary(d, live, index, tasksByDate, settings.weekStart))
    .filter((s) => s.hasData);
  const lastWeek = lastNDays(7, addDays(today, -7))
    .map((d) => daySummary(d, live, index, tasksByDate, settings.weekStart))
    .filter((s) => s.hasData);

  if (thisWeek.length > 0 && lastWeek.length > 0) {
    const avg = (list: DaySummary[]) => list.reduce((sum, s) => sum + s.ratio, 0) / list.length;
    const now = avg(thisWeek);
    const before = avg(lastWeek);
    const delta = now - before;

    if (Math.abs(delta) >= 0.05) {
      insights.push({
        id: "weekly-trend",
        tone: delta > 0 ? "positive" : "negative",
        title:
          delta > 0
            ? `You're up ${pct(Math.abs(delta))} vs last week`
            : `You're down ${pct(Math.abs(delta))} vs last week`,
        detail: `This week averages ${pct(now)} completion against ${pct(before)} the week before.`,
      });
    } else {
      insights.push({
        id: "weekly-trend",
        tone: "neutral",
        title: "Holding steady week over week",
        detail: `Both weeks average around ${pct(now)} completion.`,
      });
    }
  }

  // Most / least consistent weekday.
  const weekdays = weekdayAverages(live, index, tasksByDate, settings, today).filter(
    (d) => d.samples >= 2,
  );
  if (weekdays.length >= 3) {
    const sorted = [...weekdays].sort((a, b) => b.value - a.value);
    const top = sorted[0];
    const bottom = sorted[sorted.length - 1];
    if (top && bottom && top.value - bottom.value >= 0.1) {
      insights.push({
        id: "consistent-day",
        tone: "neutral",
        title: `${top.label}s are your most consistent day`,
        detail: `${top.label} averages ${pct(top.value)} while ${bottom.label} sits at ${pct(bottom.value)}.`,
      });
    }
  }

  // Frequently missed habit in the recent window.
  const recent = lastNDays(14, today);
  const missCounts = live
    .map((habit) => {
      let missed = 0;
      for (const day of recent) {
        if (day === today) continue;
        if (isScheduled(habit, day, index, settings.weekStart) && !isHabitDone(habit, index, day)) {
          missed++;
        }
      }
      return { habit, missed };
    })
    .filter((m) => m.missed >= 3)
    .sort((a, b) => b.missed - a.missed);

  const mostMissed = missCounts[0];
  if (mostMissed) {
    insights.push({
      id: "missed",
      tone: "negative",
      title: `${mostMissed.habit.name} missed ${mostMissed.missed} times recently`,
      detail: "That's the habit slipping most in the last two weeks.",
    });
  }

  // Task throughput.
  const recentTasks = tasks.filter((t) => daysBetween(addDays(today, -6), t.date) >= 0);
  if (recentTasks.length >= 3) {
    const done = recentTasks.filter((t) => t.done).length;
    insights.push({
      id: "tasks",
      tone: done / recentTasks.length >= 0.7 ? "positive" : "neutral",
      title: `${done} of ${recentTasks.length} tasks cleared this week`,
      detail: `That's a ${pct(done / recentTasks.length)} task completion rate over the last 7 days.`,
    });
  }

  // Streak state.
  const streak = overallStreak(live, index, tasksByDate, settings, today);
  if (streak.current >= 2) {
    insights.push({
      id: "streak",
      tone: "positive",
      title: `${streak.current}-day perfect streak running`,
      detail:
        streak.current >= streak.longest
          ? "This is your longest streak so far — keep it alive."
          : `Your record is ${streak.longest} days.`,
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "early",
      tone: "neutral",
      title: "Building your baseline",
      detail: "Keep logging for a few more days and HabitOS will surface trends and weak spots here.",
    });
  }

  return insights;
}
