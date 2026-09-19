/**
 * PWA plumbing: service worker registration, install prompt, notification
 * permission and reminder scheduling.
 *
 * Reminders are scheduled in-page with timers (no push server, since HabitOS
 * has no backend). They fire while the app is open or backgrounded; that's the
 * honest limit of a serverless PWA and the UI says so.
 */

export type InstallState = "unsupported" | "available" | "installed";

let installPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<(state: InstallState) => void>();

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // iOS Safari
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function emitInstallState() {
  const state: InstallState = isStandalone()
    ? "installed"
    : installPrompt
      ? "available"
      : "unsupported";
  for (const listener of installListeners) listener(state);
}

export function onInstallStateChange(listener: (state: InstallState) => void): () => void {
  installListeners.add(listener);
  listener(isStandalone() ? "installed" : installPrompt ? "available" : "unsupported");
  return () => installListeners.delete(listener);
}

export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!installPrompt) return "unavailable";
  await installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  if (outcome === "accepted") {
    installPrompt = null;
    emitInstallState();
  }
  return outcome;
}

/** Register the service worker + wire the install prompt. Safe to call once. */
export function initPwa(): void {
  if (typeof window === "undefined") return;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event as BeforeInstallPromptEvent;
    emitInstallState();
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    emitInstallState();
  });

  if (!("serviceWorker" in navigator)) return;

  // Registering after load keeps it off the critical path.
  const register = () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        // Pull in an updated worker as soon as one is waiting.
        registration.addEventListener("updatefound", () => {
          registration.installing?.addEventListener("statechange", () => {
            if (registration.waiting) registration.waiting.postMessage("SKIP_WAITING");
          });
        });
      })
      .catch(() => {
        /* offline support unavailable — the app still works */
      });
  };

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register);
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export type NotificationSupport = "unsupported" | "default" | "granted" | "denied";

export function notificationSupport(): NotificationSupport {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission as NotificationSupport;
}

export async function requestNotificationPermission(): Promise<NotificationSupport> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  try {
    const result = await Notification.requestPermission();
    return result as NotificationSupport;
  } catch {
    return "denied";
  }
}

/** Show a notification through the SW registration when possible. */
export async function showNotification(title: string, body: string, url = "/"): Promise<void> {
  if (notificationSupport() !== "granted") return;

  const options: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url },
    tag: `habitos-${title}`,
  };

  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, options);
      return;
    }
  } catch {
    /* fall through to the page-level notification */
  }

  try {
    new Notification(title, options);
  } catch {
    /* nothing more we can do */
  }
}

// ---------------------------------------------------------------------------
// Reminder scheduling
// ---------------------------------------------------------------------------

export interface ReminderSpec {
  id: string;
  /** `HH:MM` local. */
  time: string;
  title: string;
  body: string;
  url?: string;
}

const timers = new Map<string, number>();

function msUntil(time: string): number | null {
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;

  const now = new Date();
  const target = new Date();
  target.setHours(h ?? 0, m ?? 0, 0, 0);
  if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
  return target.getTime() - now.getTime();
}

/**
 * Replace all scheduled reminders. Timers longer than ~24 days overflow
 * setTimeout, but every reminder here is < 24h away so that's not reachable.
 */
export function scheduleReminders(specs: ReminderSpec[]): void {
  clearReminders();
  if (notificationSupport() !== "granted") return;

  for (const spec of specs) {
    const delay = msUntil(spec.time);
    if (delay === null) continue;

    const timer = window.setTimeout(() => {
      void showNotification(spec.title, spec.body, spec.url ?? "/");
      // Re-arm for the next day.
      scheduleReminders(specs);
    }, delay);

    timers.set(spec.id, timer);
  }
}

export function clearReminders(): void {
  for (const timer of timers.values()) window.clearTimeout(timer);
  timers.clear();
}
