import { useEffect, useState } from "react";
import { useStore, type TaskDraft } from "../lib/store";
import type { Task, TaskPriority } from "../lib/types";
import { todayKey } from "../lib/date";
import { Btn, Chip, Field, Input, Modal } from "./ui/kit";

const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export function TaskForm({
  open,
  task,
  date,
  onClose,
}: {
  open: boolean;
  task: Task | null;
  date: string;
  onClose: () => void;
}) {
  const { addTask, updateTask } = useStore();
  const [draft, setDraft] = useState<TaskDraft>({
    title: "",
    date: date || todayKey(),
    priority: "medium",
    dueTime: null,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDraft(
      task
        ? { title: task.title, date: task.date, priority: task.priority, dueTime: task.dueTime }
        : { title: "", date: date || todayKey(), priority: "medium", dueTime: null },
    );
  }, [open, task, date]);

  const submit = async () => {
    const title = draft.title.trim();
    if (!title) {
      setError("Give the task a title.");
      return;
    }
    if (task) await updateTask(task.id, { ...draft, title });
    else await addTask({ ...draft, title });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? "Edit task" : "New task"}
      size="sm"
      footer={
        <>
          <Btn variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Btn>
          <Btn variant="primary" size="sm" onClick={submit}>
            {task ? "Save" : "Add task"}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Task">
          <Input
            value={draft.title}
            onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit();
            }}
            placeholder="Call the dentist"
            maxLength={120}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">
            <Input
              type="date"
              value={draft.date}
              onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value || todayKey() }))}
            />
          </Field>
          <Field label="Due time" hint="Optional">
            <Input
              type="time"
              value={draft.dueTime ?? ""}
              onChange={(e) => setDraft((d) => ({ ...d, dueTime: e.target.value || null }))}
            />
          </Field>
        </div>

        <div>
          <p className="text-muted-fg mb-2 text-[13px] font-medium">Priority</p>
          <div className="flex gap-2">
            {PRIORITIES.map((p) => (
              <Chip
                key={p.value}
                active={draft.priority === p.value}
                onClick={() => setDraft((d) => ({ ...d, priority: p.value }))}
              >
                {p.label}
              </Chip>
            ))}
          </div>
        </div>

        {error ? <p className="text-[12px] text-[var(--danger-hi)]">{error}</p> : null}
      </div>
    </Modal>
  );
}
