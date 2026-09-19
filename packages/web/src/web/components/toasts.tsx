/* eslint-disable jsx-a11y/prefer-tag-over-role -- explicit ARIA roles on custom widgets are the correct pattern here; the native tags the rule suggests cannot be styled or focus-managed the same way. */
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { useStore } from "../lib/store";
import { cn } from "../lib/utils";

const ICONS = {
  default: Info,
  success: CheckCircle2,
  danger: TriangleAlert,
};

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[130] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:left-auto lg:items-end lg:pr-6">
      {toasts.map((t) => {
        const Icon = ICONS[t.tone] ?? Info;
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              "bg-surface border-line animate-in fade-in-0 slide-in-from-bottom-2 pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border p-3 duration-200",
            )}
            style={{ boxShadow: "0 16px 40px -18px rgba(0,0,0,0.8)" }}
          >
            <Icon
              size={17}
              className={cn(
                "mt-0.5 shrink-0",
                t.tone === "success"
                  ? "text-[var(--success)]"
                  : t.tone === "danger"
                    ? "text-[var(--danger-hi)]"
                    : "text-[var(--accent-hi)]",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium">{t.title}</p>
              {t.description ? (
                <p className="text-faint mt-0.5 text-[12px]">{t.description}</p>
              ) : null}
            </div>
            {t.onUndo ? (
              <button
                type="button"
                onClick={() => {
                  t.onUndo?.();
                  dismissToast(t.id);
                }}
                className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[12px] font-semibold text-[var(--accent-hi)] hover:bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]"
              >
                Undo
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismissToast(t.id)}
              className="text-faint hover:text-foreground shrink-0 cursor-pointer p-1"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
