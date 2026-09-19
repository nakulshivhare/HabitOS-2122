import { Link, useLocation } from "wouter";
import { BarChart3, CalendarDays, LayoutDashboard, Settings as SettingsIcon, Target } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { useStore } from "../lib/store";
import { Toasts } from "./toasts";
import { QuickAdd } from "./quick-add";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/habits", label: "Habits", icon: Target },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/progress", label: "Progress", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/icons/icon.svg" alt="" aria-hidden="true" className="size-8 rounded-[9px]" />
      <div className="leading-none">
        <p className="font-display text-[15px] font-semibold tracking-tight">HabitOS</p>
        <p className="text-faint mt-1 text-[10px] tracking-wide uppercase">Daily system</p>
      </div>
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const { announcement, degraded } = useStore();

  return (
    <div className="relative min-h-dvh">
      <div className="ambient" aria-hidden="true" />

      {/* Live region for completions and achievement unlocks */}
      <div aria-live="polite" aria-atomic="true" className="sr-only-x">
        {announcement}
      </div>

      {/* Sidebar — lg and up */}
      <aside className="border-line bg-surface/40 fixed top-0 bottom-0 left-0 z-30 hidden w-60 flex-col border-r px-4 py-5 backdrop-blur lg:flex">
        <Brand />
        <nav className="mt-7 flex flex-col gap-1" aria-label="Main">
          {NAV.map((item) => {
            const active = path === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                  active
                    ? "bg-surface-2 text-foreground"
                    : "text-faint hover:text-foreground hover:bg-surface-2/60",
                )}
              >
                <item.icon size={17} strokeWidth={active ? 2.2 : 1.8} />
                {item.label}
                {active ? (
                  <span className="ml-auto size-1.5 rounded-full bg-[var(--accent)]" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto">
          {degraded ? (
            <p className="text-[10px] leading-snug text-[var(--warning)]">
              Private-mode storage — data won't survive a refresh.
            </p>
          ) : null}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="border-line bg-background/85 safe-t sticky top-0 z-30 flex h-14 items-center border-b px-4 backdrop-blur lg:hidden">
        <Brand />
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:pt-8 lg:pb-14 lg:pl-64">
        {children}
      </main>

      {/* Bottom tabs — below lg */}
      <nav
        aria-label="Main"
        className="border-line bg-background/92 safe-b fixed bottom-0 z-40 flex w-full items-stretch border-t backdrop-blur lg:hidden"
      >
        {NAV.map((item) => {
          const active = path === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                active ? "text-[var(--accent-hi)]" : "text-faint",
              )}
            >
              <item.icon size={19} strokeWidth={active ? 2.2 : 1.7} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <QuickAdd />
      <Toasts />
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rise mb-5 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[22px] font-semibold tracking-tight sm:text-[26px]">
          {title}
        </h1>
        {subtitle ? <p className="text-faint mt-1 text-[13px]">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
