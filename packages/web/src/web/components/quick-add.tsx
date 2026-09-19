import { useEffect, useState } from "react";
import { CheckCheck, ListPlus, Plus, Target, X } from "lucide-react";
import { useStore } from "../lib/store";
import { todayKey } from "../lib/date";
import { isScheduled, isHabitDone } from "../lib/stats";
import { habitColor, resolveIcon } from "../lib/icons";
import { Btn, Modal } from "./ui/kit";
import { HabitForm } from "./habit-form";
import { TaskForm } from "./task-form";
import { cn } from "../lib/utils";

/**
 * Global quick-action FAB: add a habit, add a task, or tick off any habit due
 * today without leaving the current screen. Also the landing point for the
 * PWA manifest shortcuts (?new=1 / ?newTask=1).
 */
export function QuickAdd() {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const [habitForm, setHabitForm] = useState(false);
  const [taskForm, setTaskForm] = useState(false);
  const [completeSheet, setCompleteSheet] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") setHabitForm(true);
    if (params.get("newTask") === "1") setTaskForm(true);
    if (params.has("new") || params.has("newTask")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const today = todayKey();
  const due = store.activeHabits.filter(
    (h) => isScheduled(h, today, store.completionIndex, store.settings.weekStart),
  );

  return (
    <>
      <div className="fixed right-4 bottom-20 z-[60] flex flex-col items-end gap-2 sm:right-6 lg:bottom-6">
        {open ? (
          <div className="animate-in fade-in-0 slide-in-from-bottom-2 flex flex-col items-end gap-2 duration-150">
            <QuickItem
              label="Complete a habit"
              icon={<CheckCheck size={16} />}
              onClick={() => {
                setOpen(false);
                setCompleteSheet(true);
              }}
            />
            <QuickItem
              label="Add task"
              icon={<ListPlus size={16} />}
              onClick={() => {
                setOpen(false);
                setTaskForm(true);
              }}
            />
            <QuickItem
              label="Add habit"
              icon={<Target size={16} />}
              onClick={() => {
                setOpen(false);
                setHabitForm(true);
              }}
            />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Close quick actions" : "Quick actions"}
          className={cn(
            "grid size-13 cursor-pointer place-items-center rounded-full transition-transform",
            "bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hi)]",
            open && "rotate-45",
          )}
          style={{ width: 52, height: 52, boxShadow: "0 12px 30px -10px color-mix(in oklab, var(--accent) 60%, transparent)" }}
        >
          {open ? <X size={22} /> : <Plus size={22} />}
        </button>
      </div>

      <HabitForm open={habitForm} habit={null} onClose={() => setHabitForm(false)} />
      <TaskForm open={taskForm} task={null} date={today} onClose={() => setTaskForm(false)} />

      <Modal
        open={completeSheet}
        onClose={() => setCompleteSheet(false)}
        title="Complete a habit"
        description="Everything scheduled for today."
        size="sm"
      >
        {due.length === 0 ? (
          <p className="text-faint py-6 text-center text-sm">Nothing is scheduled for today.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {due.map((habit) => {
              const Icon = resolveIcon(habit.icon);
              const done = isHabitDone(habit, store.completionIndex, today);
              return (
                <li key={habit.id}>
                  <button
                    type="button"
                    onClick={() => void store.toggleHabit(habit.id)}
                    className="hover:bg-surface-2 flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 text-left transition-colors"
                  >
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-lg"
                      style={{ background: `color-mix(in oklab, ${habitColor(habit.color)} 18%, transparent)` }}
                    >
                      <Icon size={15} style={{ color: habitColor(habit.color) }} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px]">{habit.name}</span>
                    <span
                      className={cn(
                        "text-[11px] font-semibold",
                        done ? "text-[var(--success)]" : "text-faint",
                      )}
                    >
                      {done ? "Done" : "Mark done"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
    </>
  );
}

function QuickItem({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Btn variant="subtle" size="sm" onClick={onClick} className="border-line h-10 border shadow-none">
      {icon}
      {label}
    </Btn>
  );
}
