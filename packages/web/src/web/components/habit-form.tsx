import { useEffect, useMemo, useState } from "react";
import { useStore, type HabitDraft } from "../lib/store";
import { HABIT_CATEGORIES, HABIT_COLORS, type Habit, type HabitFrequency } from "../lib/types";
import { HABIT_ICON_NAMES, habitColor, resolveIcon } from "../lib/icons";
import { todayKey, WEEKDAY_MIN } from "../lib/date";
import { Btn, Chip, Field, Input, Modal, Select, Textarea, Toggle } from "./ui/kit";
import { cn } from "../lib/utils";

function draftFrom(habit: Habit | null, defaults: { target: number; category: string; reminder: string | null }): HabitDraft {
  if (habit) {
    return {
      name: habit.name,
      description: habit.description,
      icon: habit.icon,
      category: habit.category,
      frequency: habit.frequency,
      startDate: habit.startDate,
      reminderTime: habit.reminderTime,
      target: habit.target,
      targetUnit: habit.targetUnit,
      color: habit.color,
      active: habit.active,
    };
  }
  return {
    name: "",
    description: "",
    icon: "Target",
    category: defaults.category,
    frequency: { kind: "daily" },
    startDate: todayKey(),
    reminderTime: defaults.reminder,
    target: defaults.target,
    targetUnit: "times",
    color: "indigo",
    active: true,
  };
}

export function HabitForm({
  open,
  habit,
  onClose,
}: {
  open: boolean;
  habit: Habit | null;
  onClose: () => void;
}) {
  const { addHabit, updateHabit, settings } = useStore();
  const defaults = useMemo(
    () => ({
      target: settings.defaultTarget,
      category: settings.defaultCategory,
      reminder: settings.defaultReminderTime,
    }),
    [settings.defaultTarget, settings.defaultCategory, settings.defaultReminderTime],
  );

  const [draft, setDraft] = useState<HabitDraft>(() => draftFrom(habit, defaults));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(draftFrom(habit, defaults));
      setError(null);
    }
  }, [open, habit, defaults]);

  const set = <K extends keyof HabitDraft>(key: K, value: HabitDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const setFrequency = (kind: HabitFrequency["kind"]) => {
    if (kind === "daily") set("frequency", { kind: "daily" });
    else if (kind === "weekly") set("frequency", { kind: "weekly", timesPerWeek: 3 });
    else set("frequency", { kind: "custom", weekdays: [1, 3, 5] });
  };

  const toggleWeekday = (day: number) => {
    if (draft.frequency.kind !== "custom") return;
    const current = draft.frequency.weekdays;
    const next = current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort();
    set("frequency", { kind: "custom", weekdays: next });
  };

  const submit = async () => {
    const name = draft.name.trim();
    if (!name) {
      setError("Give the habit a name.");
      return;
    }
    if (draft.frequency.kind === "custom" && draft.frequency.weekdays.length === 0) {
      setError("Pick at least one day of the week.");
      return;
    }
    setBusy(true);
    try {
      const payload = { ...draft, name, target: Math.max(1, Math.round(draft.target)) };
      if (habit) await updateHabit(habit.id, payload);
      else await addHabit(payload);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const Preview = resolveIcon(draft.icon);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={habit ? "Edit habit" : "New habit"}
      description={habit ? "Changes apply to future days — history is kept." : "Define what you want to repeat."}
      footer={
        <>
          <Btn variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Btn>
          <Btn variant="primary" size="sm" onClick={submit} disabled={busy}>
            {habit ? "Save changes" : "Create habit"}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div
            className="grid size-12 shrink-0 place-items-center rounded-xl"
            style={{ background: `color-mix(in oklab, ${habitColor(draft.color)} 20%, transparent)` }}
          >
            <Preview size={22} style={{ color: habitColor(draft.color) }} />
          </div>
          <div className="min-w-0 flex-1">
            <Field label="Name">
              <Input
                value={draft.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="Read 20 pages"
                maxLength={60}
              />
            </Field>
          </div>
        </div>

        <Field label="Description" hint="Optional — why this matters.">
          <Textarea
            value={draft.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Ten minutes before bed, phone in the other room."
            maxLength={240}
            className="min-h-16"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <Select value={draft.category} onChange={(e) => set("category", e.target.value)}>
              {HABIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Start date">
            <Input
              type="date"
              value={draft.startDate}
              onChange={(e) => set("startDate", e.target.value || todayKey())}
            />
          </Field>
        </div>

        <div>
          <p className="text-muted-fg mb-2 text-[13px] font-medium">Frequency</p>
          <div className="flex flex-wrap gap-2">
            {(["daily", "weekly", "custom"] as const).map((kind) => (
              <Chip
                key={kind}
                active={draft.frequency.kind === kind}
                onClick={() => setFrequency(kind)}
              >
                {kind === "daily" ? "Every day" : kind === "weekly" ? "Times per week" : "Specific days"}
              </Chip>
            ))}
          </div>

          {draft.frequency.kind === "weekly" ? (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-faint text-[12px]">Target</span>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Chip
                  key={n}
                  active={draft.frequency.kind === "weekly" && draft.frequency.timesPerWeek === n}
                  onClick={() => set("frequency", { kind: "weekly", timesPerWeek: n })}
                  className="w-9 px-0 text-center"
                >
                  {n}
                </Chip>
              ))}
              <span className="text-faint text-[12px]">× / week</span>
            </div>
          ) : null}

          {draft.frequency.kind === "custom" ? (
            <div className="mt-3 flex gap-1.5">
              {WEEKDAY_MIN.map((label, day) => {
                const on = draft.frequency.kind === "custom" && draft.frequency.weekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleWeekday(day)}
                    aria-pressed={on}
                    aria-label={`Day ${day + 1}`}
                    className={cn(
                      "size-9 cursor-pointer rounded-md border text-[12px] font-semibold transition-colors",
                      on
                        ? "border-transparent bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "border-line text-faint hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Daily target" hint="How many times per day counts as done.">
            <Input
              type="number"
              min={1}
              max={99}
              value={draft.target}
              onChange={(e) => set("target", Number(e.target.value) || 1)}
            />
          </Field>
          <Field label="Unit">
            <Input
              value={draft.targetUnit}
              onChange={(e) => set("targetUnit", e.target.value)}
              placeholder="glasses, pages, minutes"
              maxLength={20}
            />
          </Field>
        </div>

        <Field label="Reminder time" hint="Optional. Fires while the app is open with notifications on.">
          <Input
            type="time"
            value={draft.reminderTime ?? ""}
            onChange={(e) => set("reminderTime", e.target.value || null)}
          />
        </Field>

        <div>
          <p className="text-muted-fg mb-2 text-[13px] font-medium">Colour</p>
          <div className="flex flex-wrap gap-2">
            {HABIT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set("color", c)}
                aria-label={c}
                aria-pressed={draft.color === c}
                className={cn(
                  "size-7 cursor-pointer rounded-full transition-transform",
                  draft.color === c && "ring-2 ring-offset-2 ring-offset-[var(--surface)]",
                )}
                style={{
                  background: habitColor(c),
                  ...(draft.color === c ? { boxShadow: "none" } : {}),
                }}
              />
            ))}
          </div>
        </div>

        <div>
          <p className="text-muted-fg mb-2 text-[13px] font-medium">Icon</p>
          <div className="border-line grid max-h-36 grid-cols-8 gap-1.5 overflow-y-auto rounded-md border p-2 sm:grid-cols-10">
            {HABIT_ICON_NAMES.map((name) => {
              const Icon = resolveIcon(name);
              const on = draft.icon === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => set("icon", name)}
                  aria-label={name}
                  aria-pressed={on}
                  className={cn(
                    "grid aspect-square cursor-pointer place-items-center rounded-md transition-colors",
                    on ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "text-faint hover:bg-surface-2",
                  )}
                >
                  <Icon size={16} />
                </button>
              );
            })}
          </div>
        </div>

        <Toggle
          checked={draft.active}
          onChange={(v) => set("active", v)}
          label="Active"
          description="Paused habits stop being scheduled but keep their history."
        />

        {error ? <p className="text-[12px] text-[var(--danger-hi)]">{error}</p> : null}
      </div>
    </Modal>
  );
}
