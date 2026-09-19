import { useMemo, useState } from "react";
import { BarChart3, Lock, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useStore } from "../lib/store";
import {
  buildInsights,
  completionSeries,
  habitDayRatio,
  habitPerformance,
  habitStats,
  levelDistribution,
  monthlySeries,
  overviewStats,
  streakProgression,
  weekdayAverages,
} from "../lib/stats";
import { achievementProgress } from "../lib/achievements";
import { lastNDays, todayKey } from "../lib/date";
import { habitColor, resolveIcon } from "../lib/icons";
import { HABIT_ICONS } from "../lib/icons";
import {
  Badge,
  Card,
  EmptyState,
  ProgressBar,
  ProgressRing,
  SectionTitle,
  Segmented,
  Select,
  Stat,
} from "../components/ui/kit";
import {
  BarChart,
  DistributionChart,
  HBarChart,
  LineChart,
  RadialChart,
} from "../components/charts";
import { PageHeader } from "../components/layout";
import { cn } from "../lib/utils";

const RANGES = [
  { value: "7", label: "7d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
] as const;

export default function ProgressPage() {
  const store = useStore();
  const today = todayKey();
  const [range, setRange] = useState<"7" | "30" | "90">("30");
  const [habitId, setHabitId] = useState<string>("");

  const days = Number(range);

  const overview = useMemo(
    () =>
      overviewStats(
        store.habits,
        store.completions,
        store.tasks,
        store.completionIndex,
        store.tasksByDate,
        store.settings,
        today,
      ),
    [store.habits, store.completions, store.tasks, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const trend = useMemo(
    () => completionSeries(days, store.habits, store.completionIndex, store.tasksByDate, store.settings, today),
    [days, store.habits, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const streaks = useMemo(
    () => streakProgression(days, store.habits, store.completionIndex, store.tasksByDate, store.settings, today),
    [days, store.habits, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const performance = useMemo(
    () => habitPerformance(store.habits, store.completionIndex, store.settings, today),
    [store.habits, store.completionIndex, store.settings, today],
  );

  const distribution = useMemo(
    () => levelDistribution(days, store.habits, store.completionIndex, store.tasksByDate, store.settings, today),
    [days, store.habits, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const monthly = useMemo(
    () => monthlySeries(6, store.habits, store.completionIndex, store.tasksByDate, store.settings, today),
    [store.habits, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const weekdays = useMemo(
    () => weekdayAverages(store.habits, store.completionIndex, store.tasksByDate, store.settings, today),
    [store.habits, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const insights = useMemo(
    () =>
      buildInsights(
        store.habits,
        store.completions,
        store.tasks,
        store.completionIndex,
        store.tasksByDate,
        store.settings,
        today,
      ),
    [store.habits, store.completions, store.tasks, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const achievements = useMemo(
    () =>
      achievementProgress(store.achievements, {
        habits: store.habits,
        completions: store.completions,
        tasks: store.tasks,
        index: store.completionIndex,
        tasksByDate: store.tasksByDate,
        settings: store.settings,
        today,
      }),
    [store.achievements, store.habits, store.completions, store.tasks, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const selected = store.activeHabits.find((h) => h.id === habitId) ?? store.activeHabits[0] ?? null;
  const selectedStats = selected ? habitStats(selected, store.completionIndex, store.settings, today) : null;
  const selectedSeries = selected
    ? lastNDays(days, today).map((d) => ({
        label: d.slice(8),
        value: habitDayRatio(selected, store.completionIndex, d),
      }))
    : [];

  const hasData = store.habits.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Progress"
        subtitle="Everything below is computed from your own records."
        action={<Segmented label="Range" value={range} onChange={setRange} options={[...RANGES]} />}
      />

      {!hasData ? (
        <EmptyState
          icon={<BarChart3 size={19} />}
          title="No analytics yet"
          body="Create a habit and complete it a few times — the charts, streaks and insights here build themselves from that history."
        />
      ) : (
        <>
          {/* 8 stat tiles */}
          <div className="rise grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Current streak" value={overview.currentStreak} sub={`best ${overview.longestStreak} days`} />
            <Stat label="Avg completion" value={`${Math.round(overview.averageCompletion * 100)}%`} sub="last 30 days" />
            <Stat label="Completions" value={overview.totalCompletions} sub="all time" />
            <Stat label="Perfect days" value={overview.productiveDays} sub="every habit done" />
            <Stat label="Active habits" value={overview.activeHabits} sub={`${overview.archivedHabits} archived`} />
            <Stat label="Longest streak" value={overview.longestStreak} sub="days" />
            <Stat
              label="Tasks done"
              value={overview.tasksCompleted}
              sub={`of ${overview.tasksTotal} created`}
            />
            <Stat
              label="Task rate"
              value={`${overview.tasksTotal === 0 ? 0 : Math.round((overview.tasksCompleted / overview.tasksTotal) * 100)}%`}
              sub="all time"
            />
          </div>

          {/* Charts */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Card className="rise">
              <SectionTitle title="Completion trend" hint={`Daily completion, last ${days} days`} />
              <LineChart data={trend} height={170} />
            </Card>

            <Card className="rise">
              <SectionTitle title="Streak progression" hint="Overall streak length over time" />
              <LineChart
                data={streaks}
                height={170}
                max={Math.max(1, ...streaks.map((s) => s.value))}
                format={(v) => `${Math.round(v)} days`}
              />
            </Card>

            <Card className="rise">
              <SectionTitle title="Habit performance" hint="Completion rate per habit" />
              {performance.length === 0 ? (
                <p className="text-faint py-6 text-center text-sm">No active habits.</p>
              ) : (
                <HBarChart
                  data={performance.map((p) => ({
                    label: p.habit.name,
                    value: p.rate,
                    color: habitColor(p.habit.color),
                  }))}
                />
              )}
            </Card>

            <Card className="rise">
              <SectionTitle title="Day distribution" hint="How your days land across the completion scale" />
              <DistributionChart data={distribution} />
            </Card>

            <Card className="rise">
              <SectionTitle title="Monthly average" hint="Last 6 months" />
              <BarChart data={monthly} height={150} />
            </Card>

            <Card className="rise">
              <SectionTitle title="By weekday" hint="Where your consistency sits, last 8 weeks" />
              <div className="flex items-center gap-4">
                <RadialChart data={weekdays.map((w) => ({ label: w.label, value: w.value }))} size={168} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  {weekdays.map((w) => (
                    <div key={w.weekday} className="flex items-center gap-2">
                      <span className="text-faint w-8 shrink-0 text-[11px]">{w.label.slice(0, 3)}</span>
                      <ProgressBar value={w.value} height={5} className="flex-1" />
                      <span className="tnum text-faint w-8 shrink-0 text-right text-[11px]">
                        {Math.round(w.value * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          {/* Per-habit drilldown */}
          <Card className="rise">
            <SectionTitle
              title="Habit detail"
              hint="Drill into a single habit"
              action={
                <Select
                  value={selected?.id ?? ""}
                  onChange={(e) => setHabitId(e.target.value)}
                  className="h-8 w-40 text-[12.5px]"
                  aria-label="Choose habit"
                >
                  {store.activeHabits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </Select>
              }
            />

            {!selected || !selectedStats ? (
              <p className="text-faint py-6 text-center text-sm">No active habits to inspect.</p>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <ProgressRing value={selectedStats.rate} size={62} stroke={5} color={habitColor(selected.color)}>
                    <span className="tnum font-display text-[13px] font-semibold">
                      {Math.round(selectedStats.rate * 100)}%
                    </span>
                  </ProgressRing>
                  <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
                    <Mini label="Streak" value={`${selectedStats.current} ${selectedStats.unit === "week" ? "wk" : "d"}`} />
                    <Mini label="Best" value={`${selectedStats.longest} ${selectedStats.unit === "week" ? "wk" : "d"}`} />
                    <Mini label="Completions" value={selectedStats.totalCompletions} />
                    <Mini label="Missed" value={selectedStats.missedDays} />
                  </div>
                </div>
                <LineChart data={selectedSeries} height={140} area />
              </div>
            )}
          </Card>

          {/* Insights */}
          <section className="rise">
            <SectionTitle title="Insights" hint="Generated from your data, refreshed on every change" />
            <div className="grid gap-3 sm:grid-cols-2">
              {insights.map((insight) => {
                const Icon =
                  insight.tone === "positive" ? TrendingUp : insight.tone === "negative" ? TrendingDown : Sparkles;
                const color =
                  insight.tone === "positive"
                    ? "var(--success)"
                    : insight.tone === "negative"
                      ? "var(--danger-hi)"
                      : "var(--accent-hi)";
                return (
                  <Card key={insight.id} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full"
                      style={{ background: `color-mix(in oklab, ${color} 16%, transparent)` }}
                    >
                      <Icon size={13} style={{ color }} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium">{insight.title}</p>
                      <p className="text-faint mt-1 text-[12px] leading-relaxed">{insight.detail}</p>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Achievements */}
          <section className="rise">
            <SectionTitle
              title="Achievements"
              hint={`${achievements.filter((a) => a.unlocked).length} of ${achievements.length} unlocked`}
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {achievements.map((a) => {
                const Icon = HABIT_ICONS[a.def.icon] ?? resolveIcon(a.def.icon);
                return (
                  <Card
                    key={a.def.id}
                    className={cn("flex items-start gap-3", !a.unlocked && "opacity-75")}
                  >
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl",
                        a.unlocked
                          ? "bg-[color-mix(in_oklab,var(--accent)_20%,transparent)]"
                          : "bg-surface-2",
                      )}
                    >
                      {a.unlocked ? (
                        <Icon size={17} className="text-[var(--accent-hi)]" />
                      ) : (
                        <Lock size={15} className="text-faint" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[13.5px] font-semibold">{a.def.name}</p>
                        {a.unlocked ? <Badge tone="accent">Unlocked</Badge> : null}
                      </div>
                      <p className="text-faint mt-0.5 text-[11.5px] leading-snug">{a.def.description}</p>
                      {!a.unlocked ? (
                        <div className="mt-2 flex items-center gap-2">
                          <ProgressBar value={a.progress} height={4} className="flex-1" />
                          <span className="tnum text-faint shrink-0 text-[10.5px]">{a.progressLabel}</span>
                        </div>
                      ) : null}
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-faint text-[10px] font-semibold tracking-wide uppercase">{label}</p>
      <p className="tnum font-display mt-0.5 text-[15px] font-semibold">{value}</p>
    </div>
  );
}
