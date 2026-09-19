import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  Check,
  Flame,
  ListChecks,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { useStore } from "../lib/store";
import {
  completionSeries,
  daySummary,
  habitDayRatio,
  isHabitDone,
  isScheduled,
  overallStreak,
  buildInsights,
} from "../lib/stats";
import { makeFormatters, greeting, lastNDays, todayKey } from "../lib/date";
import { habitColor, resolveIcon } from "../lib/icons";
import type { Habit, Task } from "../lib/types";
import {
  Badge,
  Btn,
  Card,
  Checkbox,
  EmptyState,
  Menu,
  MenuItem,
  ProgressRing,
  SectionTitle,
} from "../components/ui/kit";
import { Sparkline } from "../components/charts";
import { PageHeader } from "../components/layout";
import { HabitForm } from "../components/habit-form";
import { TaskForm } from "../components/task-form";
import { cn } from "../lib/utils";

export default function Dashboard() {
  const store = useStore();
  const today = todayKey();
  const fmt = useMemo(() => makeFormatters(store.settings), [store.settings]);

  const [habitForm, setHabitForm] = useState(false);
  const [taskForm, setTaskForm] = useState<{ open: boolean; task: Task | null }>({
    open: false,
    task: null,
  });

  const summary = useMemo(
    () =>
      daySummary(today, store.habits, store.completionIndex, store.tasksByDate, store.settings.weekStart),
    [today, store.habits, store.completionIndex, store.tasksByDate, store.settings.weekStart],
  );

  const streak = useMemo(
    () => overallStreak(store.habits, store.completionIndex, store.tasksByDate, store.settings, today),
    [store.habits, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const dueHabits = useMemo(
    () =>
      store.activeHabits.filter((h) =>
        isScheduled(h, today, store.completionIndex, store.settings.weekStart),
      ),
    [store.activeHabits, store.completionIndex, store.settings.weekStart, today],
  );

  const tasks = store.tasksByDate.get(today) ?? [];
  const openTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);

  const week = useMemo(
    () =>
      lastNDays(7, today).map((day) => ({
        day,
        summary: daySummary(
          day,
          store.habits,
          store.completionIndex,
          store.tasksByDate,
          store.settings.weekStart,
        ),
      })),
    [today, store.habits, store.completionIndex, store.tasksByDate, store.settings.weekStart],
  );

  const trend = useMemo(
    () =>
      completionSeries(14, store.habits, store.completionIndex, store.tasksByDate, store.settings, today),
    [store.habits, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const insight = useMemo(
    () =>
      buildInsights(
        store.habits,
        store.completions,
        store.tasks,
        store.completionIndex,
        store.tasksByDate,
        store.settings,
        today,
      )[0],
    [store.habits, store.completions, store.tasks, store.completionIndex, store.tasksByDate, store.settings, today],
  );

  const name = store.settings.userName.trim();
  const hasHabits = store.activeHabits.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={name ? `${greeting(name)}` : greeting("")}
        subtitle={fmt.date(today)}
        action={
          <Btn variant="outline" size="sm" onClick={() => setHabitForm(true)} className="hidden sm:inline-flex">
            <Plus size={15} />
            New habit
          </Btn>
        }
      />

      {/* Today overview — ring + compact figures, no heavy analytics here */}
      <div className="rise grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex items-center gap-4 sm:col-span-2">
          <ProgressRing value={summary.ratio} size={72} stroke={6}>
            <span className="tnum font-display text-[17px] font-semibold">
              {Math.round(summary.ratio * 100)}%
            </span>
          </ProgressRing>
          <div className="min-w-0">
            <p className="micro">Today</p>
            <p className="mt-1.5 text-[14px] font-medium">
              {summary.habitsCompleted}/{summary.habitsDue} habits
              <span className="text-faint"> · </span>
              {summary.tasksCompleted}/{summary.tasksTotal} tasks
            </p>
            <p className="text-faint mt-1 text-[12px]">
              {summary.habitsDue === 0 && summary.tasksTotal === 0
                ? "Nothing scheduled yet."
                : summary.ratio >= 1
                  ? "Everything done. Clean sheet."
                  : `${summary.habitsDue - summary.habitsCompleted + openTasks.length} left to close out the day.`}
            </p>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-3">
          <span className="micro flex items-center gap-1.5">
            <Flame size={12} /> Streak
          </span>
          <div>
            <div className="stat-value">{streak.current}</div>
            <p className="text-faint mt-1 text-[12px]">
              day{streak.current === 1 ? "" : "s"} · best {streak.longest}
            </p>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-3">
          <span className="micro">14-day trend</span>
          <div>
            <Sparkline values={trend.map((t) => t.value)} width={120} height={30} className="w-full" />
            <p className="text-faint mt-1.5 text-[12px]">
              {Math.round(
                (trend.reduce((s, t) => s + t.value, 0) / Math.max(1, trend.length)) * 100,
              )}
              % average
            </p>
          </div>
        </Card>
      </div>

      {/* Week strip */}
      <Card className="rise">
        <SectionTitle
          title="Last 7 days"
          action={
            <Link href="/calendar" className="text-faint hover:text-foreground text-[12px]">
              Calendar <ArrowRight size={11} className="inline" />
            </Link>
          }
        />
        <div className="flex gap-1.5">
          {week.map(({ day, summary: s }) => (
            <div key={day} className="flex flex-1 flex-col items-center gap-1.5">
              <div
                className="h-9 w-full rounded-[6px]"
                title={`${fmt.short(day)} · ${Math.round(s.ratio * 100)}%`}
                style={{
                  background:
                    s.level === 0
                      ? "var(--surface-2)"
                      : `color-mix(in oklab, var(--accent) ${[0, 16, 34, 54, 76, 100][s.level]}%, var(--surface-2))`,
                  outline: day === today ? "1px solid var(--accent)" : undefined,
                  outlineOffset: 1,
                }}
              />
              <span className="text-faint text-[10px]">{fmt.weekdayShort(day).slice(0, 1)}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Habits due today */}
        <section className="rise lg:col-span-3">
          <SectionTitle
            title="Today's habits"
            hint={hasHabits ? `${dueHabits.length} scheduled` : undefined}
            action={
              <Link href="/habits" className="text-faint hover:text-foreground text-[12px]">
                All habits <ArrowRight size={11} className="inline" />
              </Link>
            }
          />

          {!hasHabits ? (
            <EmptyState
              icon={<Target size={19} />}
              title="No habits yet"
              body="Create your first habit and today's list will build itself from your schedule."
              action={
                <Btn variant="primary" size="sm" onClick={() => setHabitForm(true)}>
                  <Plus size={15} /> New habit
                </Btn>
              }
            />
          ) : dueHabits.length === 0 ? (
            <EmptyState
              icon={<Check size={19} />}
              title="Nothing due today"
              body="None of your habits are scheduled for today. Enjoy the gap."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {dueHabits.map((habit) => (
                <HabitRow key={habit.id} habit={habit} date={today} />
              ))}
            </ul>
          )}
        </section>

        {/* Integrated to-do checklist — lives on the dashboard, not its own tab */}
        <section className="rise lg:col-span-2">
          <SectionTitle
            title="To-do today"
            hint={tasks.length > 0 ? `${doneTasks.length}/${tasks.length} done` : undefined}
            action={
              <Btn variant="ghost" size="icon-sm" aria-label="Add task" onClick={() => setTaskForm({ open: true, task: null })}>
                <Plus size={16} />
              </Btn>
            }
          />

          <Card className="p-3 sm:p-3">
            <QuickTaskInput date={today} />

            {tasks.length === 0 ? (
              <p className="text-faint px-1 py-6 text-center text-[13px]">
                No tasks today. Add one above.
              </p>
            ) : (
              <ul className="mt-2 flex flex-col">
                {[...openTasks, ...doneTasks].map((task) => (
                  <TaskRow key={task.id} task={task} onEdit={() => setTaskForm({ open: true, task })} />
                ))}
              </ul>
            )}
          </Card>

          {insight ? (
            <Card className="mt-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--accent)_16%,transparent)]">
                  <Sparkles size={13} className="text-[var(--accent-hi)]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium">{insight.title}</p>
                  <p className="text-faint mt-1 text-[12px] leading-relaxed">{insight.detail}</p>
                </div>
              </div>
            </Card>
          ) : null}
        </section>
      </div>

      <HabitForm open={habitForm} habit={null} onClose={() => setHabitForm(false)} />
      <TaskForm
        open={taskForm.open}
        task={taskForm.task}
        date={today}
        onClose={() => setTaskForm({ open: false, task: null })}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------

export function HabitRow({ habit, date }: { habit: Habit; date: string }) {
  const store = useStore();
  const Icon = resolveIcon(habit.icon);
  const color = habitColor(habit.color);
  const ratio = habitDayRatio(habit, store.completionIndex, date);
  const done = isHabitDone(habit, store.completionIndex, date);
  const count = store.completionIndex.get(`${habit.id}:${date}`) ?? 0;
  const multi = habit.target > 1;

  return (
    <li
      className={cn(
        "card flex items-center gap-3 p-3 transition-colors",
        done && "border-[color-mix(in_oklab,var(--accent)_35%,var(--line))]",
      )}
    >
      <span
        className="grid size-9 shrink-0 place-items-center rounded-lg"
        style={{ background: `color-mix(in oklab, ${color} 18%, transparent)` }}
      >
        <Icon size={16} style={{ color }} />
      </span>

      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-[14px] font-medium", done && "text-muted-fg line-through")}>
          {habit.name}
        </p>
        <div className="text-faint mt-0.5 flex items-center gap-2 text-[11.5px]">
          <span>{habit.category}</span>
          {multi ? (
            <>
              <span>·</span>
              <span className="tnum">
                {count}/{habit.target} {habit.targetUnit}
              </span>
            </>
          ) : null}
          {habit.reminderTime ? (
            <>
              <span>·</span>
              <span>{habit.reminderTime}</span>
            </>
          ) : null}
        </div>
        {multi ? (
          <div className="bg-surface-2 mt-2 h-1 w-full overflow-hidden rounded-full">
            <div
              className="h-full rounded-full"
              style={{ width: `${ratio * 100}%`, background: color, transition: "width 320ms" }}
            />
          </div>
        ) : null}
      </div>

      {multi && !done ? (
        <Btn
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove one from ${habit.name}`}
          disabled={count === 0}
          onClick={() => void store.decrementHabit(habit.id, date)}
        >
          <Minus size={15} />
        </Btn>
      ) : null}

      <button
        type="button"
        aria-label={done ? `Undo ${habit.name}` : `Complete ${habit.name}`}
        aria-pressed={done}
        onClick={() =>
          multi && !done ? void store.completeHabit(habit.id, date) : void store.toggleHabit(habit.id, date)
        }
        className={cn(
          "grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors",
          done
            ? "border-transparent bg-[var(--accent)] text-[var(--accent-contrast)]"
            : "border-line-strong text-faint hover:border-[var(--accent)] hover:text-[var(--accent-hi)]",
        )}
      >
        {done ? <Check size={17} strokeWidth={3} /> : multi ? <Plus size={16} /> : <Check size={16} />}
      </button>
    </li>
  );
}

function QuickTaskInput({ date }: { date: string }) {
  const { addTask } = useStore();
  const [value, setValue] = useState("");

  const submit = () => {
    const title = value.trim();
    if (!title) return;
    void addTask({ title, date, priority: "medium", dueTime: null });
    setValue("");
  };

  return (
    <div className="border-line focus-within:border-[var(--accent)] flex items-center gap-2 rounded-md border px-2.5 transition-colors">
      <ListChecks size={15} className="text-faint shrink-0" />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
        }}
        placeholder="Add a task…"
        aria-label="Add a task"
        maxLength={120}
        className="placeholder:text-faint h-9 min-w-0 flex-1 bg-transparent text-[13.5px] outline-none"
      />
      {value.trim() ? (
        <Btn variant="ghost" size="icon-sm" onClick={submit} aria-label="Add">
          <Plus size={15} />
        </Btn>
      ) : null}
    </div>
  );
}

export function TaskRow({ task, onEdit }: { task: Task; onEdit: () => void }) {
  const store = useStore();
  const prio =
    task.priority === "high"
      ? "var(--prio-high)"
      : task.priority === "medium"
        ? "var(--prio-medium)"
        : "var(--prio-low)";

  return (
    <li className="group hover:bg-surface-2/60 flex items-center gap-2.5 rounded-md px-1.5 py-2 transition-colors">
      <Checkbox
        checked={task.done}
        onChange={() => void store.toggleTask(task.id)}
        label={`${task.done ? "Uncheck" : "Check"} ${task.title}`}
      />
      <span className="h-4 w-0.5 shrink-0 rounded-full" style={{ background: prio }} aria-hidden="true" />
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[13.5px]",
          task.done && "text-faint line-through",
        )}
      >
        {task.title}
      </span>
      {task.dueTime ? <Badge tone="neutral">{task.dueTime}</Badge> : null}
      <Menu
        trigger={({ toggle }) => (
          <Btn variant="ghost" size="icon-sm" onClick={toggle} aria-label={`Actions for ${task.title}`}>
            <Pencil size={13} />
          </Btn>
        )}
      >
        {(close) => (
          <>
            <MenuItem
              icon={<Pencil size={13} />}
              onClick={() => {
                close();
                onEdit();
              }}
            >
              Edit
            </MenuItem>
            <MenuItem
              danger
              icon={<Trash2 size={13} />}
              onClick={() => {
                close();
                void store.deleteTask(task.id);
              }}
            >
              Delete
            </MenuItem>
          </>
        )}
      </Menu>
    </li>
  );
}
