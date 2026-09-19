/* eslint-disable jsx-a11y/prefer-tag-over-role -- explicit ARIA roles on custom widgets are the correct pattern here; the native tags the rule suggests cannot be styled or focus-managed the same way. */
/**
 * Settings — general, appearance, habit defaults, reminders, data and PWA.
 *
 * Theme is dark-only by product decision, so Appearance carries the accent
 * picker rather than a light/dark/system switch.
 */
import { useEffect, useRef, useState } from "react";
import {
  BellRing,
  Check,
  Download,
  HardDriveDownload,
  Info,
  Palette,
  RotateCcw,
  Share2,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  Upload,
  User,
} from "lucide-react";
import { PageHeader } from "../components/layout";
import {
  Btn,
  Card,
  ConfirmDialog,
  Field,
  Input,
  SectionTitle,
  Select,
  Toggle,
} from "../components/ui/kit";
import { useStore } from "../lib/store";
import { storageStatus } from "../lib/db";
import {
  clearReminders,
  isStandalone,
  notificationSupport,
  onInstallStateChange,
  promptInstall,
  requestNotificationPermission,
  scheduleReminders,
  type InstallState,
  type NotificationSupport,
  type ReminderSpec,
} from "../lib/pwa";
import { HABIT_CATEGORIES, type AccentName, type DateFormat, type TimeFormat } from "../lib/types";
import { todayKey } from "../lib/date";

const ACCENTS: { value: AccentName; label: string; swatch: string }[] = [
  { value: "indigo", label: "Indigo", swatch: "#6366f1" },
  { value: "emerald", label: "Emerald", swatch: "#10b981" },
  { value: "amber", label: "Amber", swatch: "#f59e0b" },
  { value: "rose", label: "Rose", swatch: "#f43f5e" },
];

function Group({
  icon,
  title,
  hint,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <Card as="section" className="rise">
      <SectionTitle
        title={title}
        hint={hint}
        action={<span className="text-faint">{icon}</span>}
      />
      <div className="flex flex-col gap-4">{children}</div>
    </Card>
  );
}

function Divider() {
  return <div className="border-line border-t" aria-hidden="true" />;
}

export default function SettingsPage() {
  const store = useStore();
  const { settings, activeHabits, tasksByDate } = store;

  const [permission, setPermission] = useState<NotificationSupport>(() => notificationSupport());
  const [install, setInstall] = useState<InstallState>("unsupported");
  const [resetOpen, setResetOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => onInstallStateChange(setInstall), []);

  // Reminders live in-page: re-arm whenever the relevant settings or habits move.
  useEffect(() => {
    if (!settings.notificationsEnabled || permission !== "granted") {
      clearReminders();
      return;
    }

    const specs: ReminderSpec[] = [];

    if (settings.habitRemindersEnabled) {
      for (const habit of activeHabits) {
        if (!habit.reminderTime) continue;
        specs.push({
          id: `habit:${habit.id}`,
          time: habit.reminderTime,
          title: habit.name,
          body: "Time to check this one off.",
          url: "/",
        });
      }
    }

    if (settings.taskRemindersEnabled) {
      for (const task of tasksByDate.get(todayKey()) ?? []) {
        if (!task.dueTime || task.completed) continue;
        specs.push({
          id: `task:${task.id}`,
          time: task.dueTime,
          title: task.title,
          body: "Due now on your to-do list.",
          url: "/",
        });
      }
    }

    if (settings.dailyReminderEnabled) {
      specs.push({
        id: "daily",
        time: settings.dailyReminderTime,
        title: "Daily check-in",
        body: "Close the loop on today's habits.",
        url: "/",
      });
    }

    scheduleReminders(specs);
    return () => clearReminders();
  }, [settings, permission, activeHabits, tasksByDate]);

  const patch = (next: Parameters<typeof store.updateSettings>[0]) => {
    void store.updateSettings(next);
  };

  function handleExport() {
    const backup = store.exportData();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `habitos-backup-${todayKey()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleFile(file: File) {
    const text = await file.text();
    setPendingImport(text);
    setImportError(null);
    setImportOpen(true);
  }

  async function confirmImport() {
    if (!pendingImport) return;
    const result = await store.importData(pendingImport);
    setPendingImport(null);
    if (!result.ok) setImportError(result.error ?? "That file could not be read.");
  }

  async function enableNotifications(enabled: boolean) {
    if (!enabled) {
      patch({ notificationsEnabled: false });
      return;
    }
    const result = await requestNotificationPermission();
    setPermission(result);
    patch({ notificationsEnabled: result === "granted" });
  }

  const habitsWithReminders = activeHabits.filter((h) => h.reminderTime).length;
  const notifBlocked = permission === "denied" || permission === "unsupported";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" subtitle="Preferences, reminders and your data." />

      <div className="flex flex-col gap-4">
        <Group icon={<User size={16} />} title="General" hint="How HabitOS addresses you and formats dates.">
          <Field label="Your name" hint="Used in the dashboard greeting.">
            <Input
              value={settings.userName}
              placeholder="e.g. Alex"
              maxLength={40}
              onChange={(e) => patch({ userName: e.target.value })}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Date format">
              <Select
                value={settings.dateFormat}
                onChange={(e) => patch({ dateFormat: e.target.value as DateFormat })}
              >
                <option value="long">Mon, 18 Sep 2026</option>
                <option value="iso">2026-09-18</option>
                <option value="dmy">18/09/2026</option>
                <option value="mdy">09/18/2026</option>
              </Select>
            </Field>

            <Field label="Time format">
              <Select
                value={settings.timeFormat}
                onChange={(e) => patch({ timeFormat: e.target.value as TimeFormat })}
              >
                <option value="12h">12-hour</option>
                <option value="24h">24-hour</option>
              </Select>
            </Field>

            <Field label="Week starts on">
              <Select
                value={String(settings.weekStart)}
                onChange={(e) => patch({ weekStart: e.target.value === "0" ? 0 : 1 })}
              >
                <option value="1">Monday</option>
                <option value="0">Sunday</option>
              </Select>
            </Field>
          </div>
        </Group>

        <Group
          icon={<Palette size={16} />}
          title="Appearance"
          hint="HabitOS is a dark-only interface. Pick the accent it runs on."
        >
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Accent colour">
            {ACCENTS.map((accent) => {
              const active = settings.accent === accent.value;
              return (
                <button
                  key={accent.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => patch({ accent: accent.value })}
                  className={
                    "border-line hover:bg-surface-2 flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-[13px] font-medium transition-colors " +
                    (active ? "border-[var(--accent)] bg-surface-2" : "")
                  }
                >
                  <span
                    className="grid size-5 place-items-center rounded-full"
                    style={{ background: accent.swatch }}
                    aria-hidden="true"
                  >
                    {active ? <Check size={12} strokeWidth={3} color="#0b0b10" /> : null}
                  </span>
                  {accent.label}
                </button>
              );
            })}
          </div>
          <p className="text-faint text-[12px]">
            The accent drives buttons, charts and the six-step progress palette across every screen.
          </p>
        </Group>

        <Group
          icon={<SlidersHorizontal size={16} />}
          title="Habit defaults"
          hint="Prefilled whenever you create a habit."
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Default target" hint="Times per day.">
              <Input
                type="number"
                min={1}
                max={99}
                value={settings.defaultTarget}
                onChange={(e) =>
                  patch({ defaultTarget: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })
                }
              />
            </Field>

            <Field label="Default category">
              <Select
                value={settings.defaultCategory}
                onChange={(e) => patch({ defaultCategory: e.target.value })}
              >
                {HABIT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Default reminder" hint="Leave empty for none.">
              <Input
                type="time"
                value={settings.defaultReminderTime ?? ""}
                onChange={(e) => patch({ defaultReminderTime: e.target.value || null })}
              />
            </Field>
          </div>

          <Divider />

          <Field
            label="Streak rule"
            hint={
              settings.streakRule === "strict"
                ? "Any missed scheduled day resets the streak."
                : "One missed day is forgiven before the streak resets."
            }
          >
            <Select
              value={settings.streakRule}
              onChange={(e) =>
                patch({ streakRule: e.target.value === "forgiving" ? "forgiving" : "strict" })
              }
            >
              <option value="strict">Strict</option>
              <option value="forgiving">Forgiving — allow one miss</option>
            </Select>
          </Field>
        </Group>

        <Group
          icon={<BellRing size={16} />}
          title="Reminders"
          hint="Local notifications, fired by the app itself."
        >
          <Toggle
            label="Enable notifications"
            description={
              permission === "unsupported"
                ? "This browser does not support notifications."
                : permission === "denied"
                  ? "Blocked in your browser settings — allow notifications for this site to use reminders."
                  : "Ask the browser for permission to notify you."
            }
            checked={settings.notificationsEnabled && permission === "granted"}
            disabled={notifBlocked}
            onChange={(v) => void enableNotifications(v)}
          />

          <Divider />

          <Toggle
            label="Habit reminders"
            description={
              habitsWithReminders > 0
                ? `${habitsWithReminders} habit${habitsWithReminders === 1 ? "" : "s"} with a reminder time set.`
                : "Set a reminder time on a habit to use this."
            }
            checked={settings.habitRemindersEnabled}
            disabled={!settings.notificationsEnabled || permission !== "granted"}
            onChange={(v) => patch({ habitRemindersEnabled: v })}
          />

          <Toggle
            label="Task reminders"
            description="Nudge on to-dos that carry a due time."
            checked={settings.taskRemindersEnabled}
            disabled={!settings.notificationsEnabled || permission !== "granted"}
            onChange={(v) => patch({ taskRemindersEnabled: v })}
          />

          <Toggle
            label="Daily check-in"
            description="One summary nudge at a fixed time."
            checked={settings.dailyReminderEnabled}
            disabled={!settings.notificationsEnabled || permission !== "granted"}
            onChange={(v) => patch({ dailyReminderEnabled: v })}
          />

          {settings.dailyReminderEnabled ? (
            <Field label="Check-in time">
              <Input
                type="time"
                value={settings.dailyReminderTime}
                onChange={(e) => patch({ dailyReminderTime: e.target.value || "20:00" })}
                className="max-w-40"
              />
            </Field>
          ) : null}

          <p className="text-faint flex items-start gap-2 text-[12px] leading-relaxed">
            <Info size={14} className="mt-0.5 shrink-0" />
            HabitOS stores everything on this device and runs no server, so reminders fire while the
            app is open or running in the background — there is no push delivery when it is fully
            closed.
          </p>
        </Group>

        <Group
          icon={<HardDriveDownload size={16} />}
          title="Your data"
          hint="Stored in IndexedDB on this device only."
        >
          <div className="flex flex-wrap gap-2">
            <Btn variant="outline" onClick={handleExport}>
              <Download size={15} />
              Export backup
            </Btn>
            <Btn variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload size={15} />
              Import backup
            </Btn>
            <Btn variant="danger" onClick={() => setResetOpen(true)}>
              <RotateCcw size={15} />
              Reset everything
            </Btn>
          </div>

          <input
            ref={fileRef}
            type="file"
            aria-label="Choose a HabitOS backup file to import"
            accept="application/json,.json"
            className="sr-only-x"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void handleFile(file);
            }}
          />

          {importError ? (
            <p className="text-[12px] text-[var(--danger-hi)]">{importError}</p>
          ) : null}

          <Divider />

          <div className="grid gap-3 text-[13px] sm:grid-cols-3">
            <div>
              <p className="micro">Habits</p>
              <p className="mt-1 font-medium">{store.habits.length}</p>
            </div>
            <div>
              <p className="micro">Completions</p>
              <p className="mt-1 font-medium">{store.completions.length}</p>
            </div>
            <div>
              <p className="micro">Tasks</p>
              <p className="mt-1 font-medium">{store.tasks.length}</p>
            </div>
          </div>

          <p className="text-faint flex items-start gap-2 text-[12px] leading-relaxed">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            {storageStatus.persistent
              ? "Storage is available and persistent. Nothing leaves this device."
              : `Persistent storage is unavailable${storageStatus.error ? ` (${storageStatus.error})` : ""} — changes may not survive a reload.`}
          </p>
        </Group>

        <Group
          icon={<Smartphone size={16} />}
          title="Install"
          hint="Run HabitOS as an app, fully offline."
        >
          {install === "installed" || isStandalone() ? (
            <p className="text-muted-fg flex items-center gap-2 text-[13px]">
              <Check size={15} className="text-[var(--accent)]" />
              HabitOS is installed and running as an app.
            </p>
          ) : install === "available" ? (
            <div className="flex flex-wrap items-center gap-3">
              <Btn variant="primary" onClick={() => void promptInstall()}>
                <Smartphone size={15} />
                Install HabitOS
              </Btn>
              <p className="text-faint text-[12px]">Adds it to your home screen or dock.</p>
            </div>
          ) : (
            <p className="text-faint flex items-start gap-2 text-[13px] leading-relaxed">
              <Share2 size={14} className="mt-0.5 shrink-0" />
              Your browser handles installing from its own menu — on iOS use Share → Add to Home
              Screen, on desktop Chrome use the install icon in the address bar.
            </p>
          )}
        </Group>

        <p className="text-faint px-1 pb-2 text-center text-[11px]">
          HabitOS · offline-first habit tracking · all data stays on this device
        </p>
      </div>

      <ConfirmDialog
        open={importOpen}
        title="Replace all data?"
        body="Importing a backup overwrites every habit, completion, task and setting currently on this device. This cannot be undone."
        confirmLabel="Import and replace"
        destructive
        onConfirm={() => void confirmImport()}
        onClose={() => {
          setImportOpen(false);
          setPendingImport(null);
        }}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Reset everything?"
        body="This deletes all habits, completions, tasks, achievements and settings from this device. Export a backup first if you want to keep it."
        confirmLabel="Delete everything"
        destructive
        onConfirm={() => void store.resetAll()}
        onClose={() => setResetOpen(false)}
      />
    </div>
  );
}
