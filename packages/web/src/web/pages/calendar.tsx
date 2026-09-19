import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useStore } from "../lib/store";
import {
  completionLevel,
  daySummary,
  habitDayRatio,
  isHabitDone,
  isScheduled,
} from "../lib/stats";
import {
  addMonths,
  daysBetween,
  formatMonthTitle,
  isToday,
  makeFormatters,
  monthGrid,
  startOfMonth,
  todayKey,
  weekdayHeaders,
} from "../lib/date";
import { habitColor, resolveIcon } from "../lib/icons";
import {
  Badge,
  Btn,
  Card,
  Checkbox,
  EmptyState,
  LevelLegend,
  ProgressRing,
  SectionTitle,
  levelBackground,
} from "../components/ui/kit";
import { PageHeader } from "../components/layout";
import { TaskForm } from "../components/task-form";
import { cn } from "../lib/utils";

export default function CalendarPage() {
  const store = useStore();
  const today = todayKey();
  const fmt = useMemo(() => makeFormatters(store.settings), [store.settings]);

  const [month, setMonth] = useState(() => startOfMonth(today));
  const [selected, setSelected] = useState(today);
  const [taskForm, setTaskForm] = useState(false);

  const cells = useMemo(() => monthGrid(month, store.settings.weekStart), [month, store.settings.weekStart]);
  const headers = useMemo(() => weekdayHeaders(store.settings.weekStart), [store.settings.weekStart]);

  const summaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof daySummary>>();
    for (const cell of cells) {
      map.set(
        cell.key,
        daySummary(cell.key, store.habits, store.completionIndex, store.tasksByDate, store.settings.weekStart),
      );
    }
    return map;
  }, [cells, store.habits, store.completionIndex, store.tasksByDate, store.settings.weekStart]);

  const monthStats = useMemo(() => {
    const inMonth = cells.filter((c) => c.inMonth && daysBetween(c.key, today) >= 0);
    const withData = inMonth.map((c) => summaries.get(c.key)!).filter((s) => s?.hasData);
    const perfect = withData.filter((s) => s.habitsDue > 0 && s.habitsCompleted === s.habitsDue).length;
    const avg = withData.length === 0 ? 0 : withData.reduce((sum, s) => sum + s.ratio, 0) / withData.length;
    return { tracked: withData.length, perfect, avg };
  }, [cells, summaries, today]);

  const detail = summaries.get(selected);
  const selectedHabits = store.activeHabits.filter(
    (h) =>
      isScheduled(h, selected, store.completionIndex, store.settings.weekStart) ||
      (store.completionIndex.get(`${h.id}:${selected}`) ?? 0) > 0,
  );
  const selectedTasks = store.tasksByDate.get(selected) ?? [];
  const isFutureDay = daysBetween(selected, today) < 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Calendar" subtitle="A month at a glance — tap any day for the detail." />

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="rise lg:col-span-3">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-[16px] font-semibold">{formatMonthTitle(month)}</h2>
            <div className="flex items-center gap-1">
              <Btn variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
                <ChevronLeft size={16} />
              </Btn>
              <Btn
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMonth(startOfMonth(today));
                  setSelected(today);
                }}
              >
                Today
              </Btn>
              <Btn variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
                <ChevronRight size={16} />
              </Btn>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {headers.map((h, i) => (
              <span key={`${h}-${i}`} className="text-faint pb-1 text-center text-[10px] font-semibold uppercase">
                {h}
              </span>
            ))}

            {cells.map((cell) => {
              const s = summaries.get(cell.key);
              const future = daysBetween(cell.key, today) < 0;
              const level = s?.hasData ? completionLevel(s.ratio) : 0;
              const active = selected === cell.key;

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelected(cell.key)}
                  aria-label={`${fmt.date(cell.key)} — ${s?.hasData ? `${Math.round(s.ratio * 100)}% complete` : "no data"}`}
                  aria-current={isToday(cell.key) ? "date" : undefined}
                  className={cn(
                    "relative flex aspect-square cursor-pointer flex-col items-center justify-center rounded-[7px] text-[12px] font-medium transition-all",
                    !cell.inMonth && "opacity-30",
                    future && "opacity-45",
                    active && "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]",
                  )}
                  style={{ background: levelBackground(level) }}
                >
                  <span className={cn("tnum", level >= 4 ? "text-[var(--accent-contrast)]" : "text-muted-fg")}>
                    {Number(cell.key.slice(8))}
                  </span>
                  {isToday(cell.key) ? (
                    <span className="absolute bottom-1 size-1 rounded-full bg-[var(--accent-hi)]" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="border-line mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <LevelLegend />
            <div className="text-faint flex gap-4 text-[11.5px]">
              <span className="tnum">{Math.round(monthStats.avg * 100)}% avg</span>
              <span className="tnum">{monthStats.perfect} perfect</span>
              <span className="tnum">{monthStats.tracked} tracked</span>
            </div>
          </div>
        </Card>

        {/* Day detail */}
        <div className="rise lg:col-span-2">
          <SectionTitle
            title={fmt.relativeDay(selected)}
            hint={fmt.date(selected)}
            action={
              <Btn variant="ghost" size="icon-sm" aria-label="Add task to this day" onClick={() => setTaskForm(true)}>
                <Plus size={16} />
              </Btn>
            }
          />

          <Card className="flex items-center gap-4">
            <ProgressRing value={detail?.ratio ?? 0} size={58} stroke={5}>
              <span className="tnum font-display text-[13px] font-semibold">
                {Math.round((detail?.ratio ?? 0) * 100)}%
              </span>
            </ProgressRing>
            <div className="min-w-0 text-[12.5px]">
              <p className="font-medium">
                {detail?.habitsCompleted ?? 0}/{detail?.habitsDue ?? 0} habits ·{" "}
                {detail?.tasksCompleted ?? 0}/{detail?.tasksTotal ?? 0} tasks
              </p>
              <p className="text-faint mt-1 text-[11.5px]">
                {isFutureDay
                  ? "Upcoming day."
                  : detail?.hasData
                    ? detail.ratio >= 1
                      ? "Full completion."
                      : "Partially complete."
                    : "Nothing tracked on this day."}
              </p>
            </div>
          </Card>

          <div className="mt-3 flex flex-col gap-3">
            <Card className="p-3 sm:p-3">
              <p className="micro mb-2 px-1">Habits</p>
              {selectedHabits.length === 0 ? (
                <p className="text-faint px-1 py-4 text-center text-[12.5px]">No habits scheduled.</p>
              ) : (
                <ul className="flex flex-col">
                  {selectedHabits.map((habit) => {
                    const Icon = resolveIcon(habit.icon);
                    const color = habitColor(habit.color);
                    const done = isHabitDone(habit, store.completionIndex, selected);
                    const ratio = habitDayRatio(habit, store.completionIndex, selected);
                    return (
                      <li key={habit.id} className="flex items-center gap-2.5 px-1 py-2">
                        <span
                          className="grid size-7 shrink-0 place-items-center rounded-lg"
                          style={{ background: `color-mix(in oklab, ${color} 18%, transparent)` }}
                        >
                          <Icon size={13} style={{ color }} />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13px]">{habit.name}</span>
                        {habit.target > 1 ? (
                          <span className="tnum text-faint text-[11px]">
                            {Math.round(ratio * habit.target)}/{habit.target}
                          </span>
                        ) : null}
                        <Checkbox
                          checked={done}
                          onChange={() => void store.toggleHabit(habit.id, selected)}
                          label={`${done ? "Undo" : "Complete"} ${habit.name} on ${fmt.date(selected)}`}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card className="p-3 sm:p-3">
              <p className="micro mb-2 px-1">Tasks</p>
              {selectedTasks.length === 0 ? (
                <p className="text-faint px-1 py-4 text-center text-[12.5px]">No tasks on this day.</p>
              ) : (
                <ul className="flex flex-col">
                  {selectedTasks.map((task) => (
                    <li key={task.id} className="flex items-center gap-2.5 px-1 py-2">
                      <Checkbox
                        checked={task.done}
                        onChange={() => void store.toggleTask(task.id)}
                        label={`${task.done ? "Uncheck" : "Check"} ${task.title}`}
                      />
                      <span className={cn("min-w-0 flex-1 truncate text-[13px]", task.done && "text-faint line-through")}>
                        {task.title}
                      </span>
                      {task.dueTime ? <Badge>{fmt.time(task.dueTime)}</Badge> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {store.habits.length === 0 ? (
            <EmptyState
              className="mt-3"
              icon={<CalendarDays size={18} />}
              title="Your calendar fills in as you go"
              body="Each day is shaded by how much of it you completed."
            />
          ) : null}
        </div>
      </div>

      <TaskForm open={taskForm} task={null} date={selected} onClose={() => setTaskForm(false)} />
    </div>
  );
}
