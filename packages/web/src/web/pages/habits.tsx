import { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Flame,
  Minus,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Target,
  Trash2,
  Pencil,
} from "lucide-react";
import { useStore } from "../lib/store";
import { habitDayRatio, habitStats, isHabitDone, isScheduled, type HabitStats } from "../lib/stats";
import { lastNDays, todayKey } from "../lib/date";
import { habitColor, resolveIcon } from "../lib/icons";
import type { Habit } from "../lib/types";
import {
  Badge,
  Btn,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  Menu,
  MenuItem,
  ProgressRing,
  Segmented,
} from "../components/ui/kit";
import { Sparkline } from "../components/charts";
import { PageHeader } from "../components/layout";
import { HabitForm } from "../components/habit-form";
import { cn } from "../lib/utils";

const STARTERS = [
  { name: "Drink water", icon: "Droplets", category: "Health", color: "sky" as const, target: 8, unit: "glasses" },
  { name: "Move for 30 minutes", icon: "Dumbbell", category: "Fitness", color: "emerald" as const, target: 1, unit: "session" },
  { name: "Read", icon: "BookOpen", category: "Learning", color: "amber" as const, target: 1, unit: "session" },
  { name: "Sleep by 11pm", icon: "Moon", category: "Health", color: "violet" as const, target: 1, unit: "times" },
];

export default function HabitsPage() {
  const store = useStore();
  const today = todayKey();

  const [view, setView] = useState<"active" | "archived">("active");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [form, setForm] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null });
  const [confirm, setConfirm] = useState<Habit | null>(null);

  const source = view === "active" ? store.activeHabits : store.archivedHabits;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return source.filter(
      (h) =>
        (category === "All" || h.category === category) &&
        (q === "" || h.name.toLowerCase().includes(q) || h.description.toLowerCase().includes(q)),
    );
  }, [source, query, category]);

  const categories = useMemo(
    () => ["All", ...new Set(source.map((h) => h.category))].filter(Boolean),
    [source],
  );

  const addStarters = async () => {
    for (const s of STARTERS) {
      await store.addHabit({
        name: s.name,
        description: "",
        icon: s.icon,
        category: s.category,
        frequency: { kind: "daily" },
        startDate: today,
        reminderTime: null,
        target: s.target,
        targetUnit: s.unit,
        color: s.color,
        active: true,
      });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Habits"
        subtitle={`${store.activeHabits.length} active · ${store.archivedHabits.length} archived`}
        action={
          <Btn variant="primary" size="sm" onClick={() => setForm({ open: true, habit: null })}>
            <Plus size={15} />
            New habit
          </Btn>
        }
      />

      <div className="rise flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="border-line focus-within:border-[var(--accent)] flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border px-2.5 transition-colors sm:max-w-xs">
            <Search size={14} className="text-faint shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search habits…"
              aria-label="Search habits"
              className="placeholder:text-faint min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            />
          </div>
          <Segmented
            label="View"
            value={view}
            onChange={(v) => {
              setView(v);
              setCategory("All");
            }}
            options={[
              { value: "active", label: "Active" },
              { value: "archived", label: "Archived" },
            ]}
          />
        </div>

        {categories.length > 2 ? (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {categories.map((c) => (
              <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                {c}
              </Chip>
            ))}
          </div>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        view === "archived" ? (
          <EmptyState icon={<Archive size={19} />} title="Nothing archived" body="Archived habits keep their history and can be restored any time." />
        ) : source.length === 0 ? (
          <EmptyState
            icon={<Target size={19} />}
            title="No habits yet"
            body="Build your system one habit at a time — or start from a few common ones."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Btn variant="primary" size="sm" onClick={() => setForm({ open: true, habit: null })}>
                  <Plus size={15} /> New habit
                </Btn>
                <Btn variant="outline" size="sm" onClick={() => void addStarters()}>
                  Add 4 starter habits
                </Btn>
              </div>
            }
          />
        ) : (
          <EmptyState icon={<Search size={19} />} title="No matches" body="Try a different search or category." />
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              stats={habitStats(habit, store.completionIndex, store.settings, today)}
              onEdit={() => setForm({ open: true, habit })}
              onDelete={() => setConfirm(habit)}
            />
          ))}
        </div>
      )}

      <HabitForm
        open={form.open}
        habit={form.habit}
        onClose={() => setForm({ open: false, habit: null })}
      />
      <ConfirmDialog
        open={confirm !== null}
        title={`Delete "${confirm?.name ?? ""}"?`}
        body="This removes the habit and all of its completion history. Archive it instead if you want to keep the record."
        confirmLabel="Delete habit"
        destructive
        onConfirm={() => {
          if (confirm) void store.deleteHabit(confirm.id);
        }}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

function HabitCard({
  habit,
  stats,
  onEdit,
  onDelete,
}: {
  habit: Habit;
  stats: HabitStats;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const store = useStore();
  const today = todayKey();
  const Icon = resolveIcon(habit.icon);
  const color = habitColor(habit.color);

  const done = isHabitDone(habit, store.completionIndex, today);
  const count = store.completionIndex.get(`${habit.id}:${today}`) ?? 0;
  const multi = habit.target > 1;
  const scheduled = isScheduled(habit, today, store.completionIndex, store.settings.weekStart);

  const spark = lastNDays(21, today).map((d) => habitDayRatio(habit, store.completionIndex, d));

  const frequencyLabel =
    habit.frequency.kind === "daily"
      ? "Every day"
      : habit.frequency.kind === "weekly"
        ? `${habit.frequency.timesPerWeek}× / week`
        : `${habit.frequency.weekdays.length} days / week`;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl"
          style={{ background: `color-mix(in oklab, ${color} 18%, transparent)` }}
        >
          <Icon size={18} style={{ color }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold">{habit.name}</p>
          <p className="text-faint mt-0.5 truncate text-[11.5px]">
            {habit.category} · {frequencyLabel}
          </p>
        </div>
        <Menu
          trigger={({ toggle }) => (
            <Btn variant="ghost" size="icon-sm" onClick={toggle} aria-label={`Actions for ${habit.name}`}>
              <MoreHorizontal size={16} />
            </Btn>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={<Pencil size={13} />} onClick={() => { close(); onEdit(); }}>
                Edit
              </MenuItem>
              {!habit.archived ? (
                <MenuItem
                  icon={habit.active ? <Pause size={13} /> : <Play size={13} />}
                  onClick={() => {
                    close();
                    void store.setHabitActive(habit.id, !habit.active);
                  }}
                >
                  {habit.active ? "Pause" : "Resume"}
                </MenuItem>
              ) : null}
              <MenuItem
                icon={habit.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                onClick={() => {
                  close();
                  void store.setHabitArchived(habit.id, !habit.archived);
                }}
              >
                {habit.archived ? "Restore" : "Archive"}
              </MenuItem>
              <MenuItem danger icon={<Trash2 size={13} />} onClick={() => { close(); onDelete(); }}>
                Delete
              </MenuItem>
            </>
          )}
        </Menu>
      </div>

      {habit.description ? (
        <p className="text-faint -mt-1 line-clamp-2 text-[12px] leading-relaxed">{habit.description}</p>
      ) : null}

      <div className="flex items-center gap-4">
        <ProgressRing value={stats.rate} size={52} stroke={4.5} color={color}>
          <span className="tnum font-display text-[12px] font-semibold">
            {Math.round(stats.rate * 100)}%
          </span>
        </ProgressRing>
        <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2">
          <Metric label="Streak" value={`${stats.current}${stats.unit === "week" ? "w" : "d"}`} />
          <Metric label="Best" value={`${stats.longest}${stats.unit === "week" ? "w" : "d"}`} />
          <Metric label="Done" value={stats.totalCompletions} />
          <Metric label="Missed" value={stats.missedDays} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Sparkline values={spark} width={100} height={24} color={color} />
        <div className="flex items-center gap-1.5">
          {!habit.active ? <Badge tone="warning">Paused</Badge> : null}
          {habit.archived ? <Badge tone="neutral">Archived</Badge> : null}
          {stats.current > 0 ? (
            <Badge tone="accent">
              <Flame size={10} /> {stats.current}
            </Badge>
          ) : null}
        </div>
      </div>

      {habit.archived ? null : (
        <div className="border-line flex items-center gap-2 border-t pt-3">
          {multi ? (
            <>
              <Btn
                variant="subtle"
                size="icon-sm"
                aria-label={`Remove one from ${habit.name}`}
                disabled={count === 0}
                onClick={() => void store.decrementHabit(habit.id)}
              >
                <Minus size={14} />
              </Btn>
              <span className="tnum text-faint min-w-0 flex-1 text-center text-[12px]">
                {count} / {habit.target} {habit.targetUnit}
              </span>
              <Btn
                variant="subtle"
                size="icon-sm"
                aria-label={`Add one to ${habit.name}`}
                onClick={() => void store.completeHabit(habit.id)}
              >
                <Plus size={14} />
              </Btn>
            </>
          ) : (
            <span className="text-faint flex-1 text-[12px]">
              {scheduled ? (done ? "Completed today" : "Due today") : "Not scheduled today"}
            </span>
          )}
          <Btn
            variant={done ? "outline" : "primary"}
            size="sm"
            onClick={() => void store.toggleHabit(habit.id)}
            className={cn(multi && "ml-1")}
          >
            {done ? "Undo" : <><Check size={14} /> Done</>}
          </Btn>
        </div>
      )}
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-faint text-[10px] font-semibold tracking-wide uppercase">{label}</p>
      <p className="tnum font-display mt-0.5 text-[14px] font-semibold">{value}</p>
    </div>
  );
}
