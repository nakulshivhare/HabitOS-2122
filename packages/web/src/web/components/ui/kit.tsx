/* eslint-disable jsx-a11y/prefer-tag-over-role -- explicit ARIA roles on custom widgets are the correct pattern here; the native tags the rule suggests cannot be styled or focus-managed the same way. */
/**
 * HabitOS UI kit — the small set of primitives every screen is built from.
 * Dark-only, hairline borders, no shadows. Everything here is presentational.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { LEVEL_LABELS, type CompletionLevel } from "../../lib/stats";

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

export function Card({
  className,
  children,
  as: As = "div",
  ...rest
}: {
  className?: string;
  children?: ReactNode;
  as?: "div" | "section" | "article" | "li";
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <As className={cn("card p-4 sm:p-5", className)} {...rest}>
      {children}
    </As>
  );
}

export function SectionTitle({
  title,
  hint,
  action,
  className,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        {hint ? <p className="text-faint mt-0.5 truncate text-xs">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("card flex flex-col justify-between gap-3 p-4", className)}>
      <span className="micro">{label}</span>
      <div>
        <div className="stat-value">{value}</div>
        {sub ? <div className="text-faint mt-1 text-xs">{sub}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-line flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="bg-surface-2 text-faint mb-3 grid size-11 place-items-center rounded-full">
          {icon}
        </div>
      ) : null}
      <p className="font-display text-[15px] font-semibold">{title}</p>
      {body ? <p className="text-faint mt-1.5 max-w-sm text-sm">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type BtnVariant = "primary" | "ghost" | "outline" | "danger" | "subtle";
type BtnSize = "sm" | "md" | "icon" | "icon-sm";

const VARIANTS: Record<BtnVariant, string> = {
  primary:
    "bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hi)] border border-transparent",
  outline: "border border-line bg-transparent text-foreground hover:bg-surface-2",
  ghost: "border border-transparent bg-transparent text-muted-fg hover:text-foreground hover:bg-surface-2",
  subtle: "border border-transparent bg-surface-2 text-foreground hover:bg-surface-3",
  danger:
    "border border-transparent bg-[color-mix(in_oklab,var(--danger)_16%,transparent)] text-[var(--danger-hi)] hover:bg-[color-mix(in_oklab,var(--danger)_26%,transparent)]",
};

const SIZES: Record<BtnSize, string> = {
  sm: "h-8 px-3 text-[13px] rounded-md gap-1.5",
  md: "h-10 px-4 text-sm rounded-md gap-2",
  icon: "size-10 rounded-md",
  "icon-sm": "size-8 rounded-md",
};

export function Btn({
  variant = "subtle",
  size = "md",
  className,
  children,
  ...rest
}: { variant?: BtnVariant; size?: BtnSize } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center font-medium whitespace-nowrap transition-colors select-none",
        "disabled:pointer-events-none disabled:opacity-45",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Chip({
  active,
  className,
  children,
  ...rest
}: { active?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "h-8 cursor-pointer rounded-full border px-3 text-[13px] font-medium transition-colors",
        active
          ? "border-transparent bg-[var(--accent)] text-[var(--accent-contrast)]"
          : "border-line text-muted-fg hover:text-foreground hover:bg-surface-2",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("bg-surface-2 inline-flex rounded-md p-0.5", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-7 cursor-pointer rounded-[6px] px-2.5 text-[12px] font-medium transition-colors",
            value === o.value
              ? "bg-surface-3 text-foreground"
              : "text-faint hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form fields
// ---------------------------------------------------------------------------

const FieldCtx = createContext<string | undefined>(undefined);

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <FieldCtx.Provider value={id}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <label htmlFor={id} className="text-muted-fg text-[13px] font-medium">
          {label}
        </label>
        {children}
        {error ? (
          <p className="text-[12px] text-[var(--danger-hi)]">{error}</p>
        ) : hint ? (
          <p className="text-faint text-[12px]">{hint}</p>
        ) : null}
      </div>
    </FieldCtx.Provider>
  );
}

const CONTROL =
  "w-full rounded-md border border-line bg-surface-2 px-3 text-sm text-foreground placeholder:text-faint transition-colors focus:border-[var(--accent)] focus:outline-none disabled:opacity-50";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  const id = useContext(FieldCtx);
  return <input id={rest.id ?? id} className={cn(CONTROL, "h-10", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useContext(FieldCtx);
  return (
    <textarea id={rest.id ?? id} className={cn(CONTROL, "min-h-20 py-2.5", className)} {...rest} />
  );
}

export function Select({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useContext(FieldCtx);
  return (
    <select
      id={rest.id ?? id}
      className={cn(CONTROL, "h-10 cursor-pointer appearance-none pr-8", className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%238b8b99' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M4 6l4 4 4-4'/></svg>\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 10px center",
      }}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <div className="min-w-0">
        <p className="text-[14px] font-medium">{label}</p>
        {description ? <p className="text-faint mt-0.5 text-[12px]">{description}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors disabled:opacity-45",
          checked ? "border-transparent bg-[var(--accent)]" : "border-line bg-surface-2",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-all",
            checked
              ? "left-[calc(100%-1.25rem)] bg-[var(--accent-contrast)]"
              : "left-1 bg-[var(--text-faint)]",
          )}
        />
      </button>
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "grid size-5 shrink-0 cursor-pointer place-items-center rounded-[6px] border transition-colors",
        checked ? "border-transparent bg-[var(--accent)]" : "border-line-strong hover:border-[var(--accent)]",
        className,
      )}
    >
      {checked ? <Check size={13} strokeWidth={3} className="text-[var(--accent-contrast)]" /> : null}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Modal — bottom sheet on mobile, centered dialog from sm up.
// ---------------------------------------------------------------------------

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;

      const panel = panelRef.current;
      if (!panel) return;
      const focusables = panel.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [open, onClose],
  );

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    document.addEventListener("keydown", handleKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      const panel = panelRef.current;
      const target = panel?.querySelector<HTMLElement>(
        'input:not([type="hidden"]),textarea,select,button',
      );
      target?.focus();
    }, 30);

    return () => {
      document.removeEventListener("keydown", handleKey, true);
      document.body.style.overflow = overflow;
      window.clearTimeout(timer);
      previous?.focus?.();
    };
  }, [open, handleKey]);

  if (!open || typeof document === "undefined") return null;

  const width = size === "sm" ? "sm:max-w-md" : size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg";

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/65 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "bg-surface border-line relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border sm:rounded-2xl",
          "animate-in fade-in-0 slide-in-from-bottom-4 duration-200 sm:slide-in-from-bottom-0 sm:zoom-in-95",
          width,
        )}
      >
        <div className="border-line flex items-start justify-between gap-4 border-b px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-[16px] font-semibold">
              {title}
            </h2>
            {description ? <p className="text-faint mt-0.5 text-[12px]">{description}</p> : null}
          </div>
          <Btn variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Btn>
        </div>

        <div className="safe-b min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="border-line safe-b bg-surface flex items-center justify-end gap-2 rounded-b-2xl border-t px-5 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Confirm",
  destructive,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Btn variant="ghost" onClick={onClose} size="sm">
            Cancel
          </Btn>
          <Btn
            variant={destructive ? "danger" : "primary"}
            size="sm"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Btn>
        </>
      }
    >
      <p className="text-muted-fg text-sm leading-relaxed">{body}</p>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Progress visuals
// ---------------------------------------------------------------------------

/** The 6-step completion palette, used identically everywhere. */
export function levelBackground(level: CompletionLevel): string {
  if (level === 0) return "var(--surface-2)";
  const mix = [0, 16, 34, 54, 76, 100][level] ?? 0;
  return `color-mix(in oklab, var(--accent) ${mix}%, var(--surface-2))`;
}

export function LevelCell({
  level,
  label,
  className,
  outline,
  children,
  ...rest
}: {
  level: CompletionLevel;
  label?: string;
  className?: string;
  outline?: boolean;
  children?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const Tag = rest.onClick ? "button" : "div";
  return (
    <Tag
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      {...(rest as any)}
      type={rest.onClick ? "button" : undefined}
      title={label ?? LEVEL_LABELS[level]}
      aria-label={label ?? LEVEL_LABELS[level]}
      className={cn(
        "rounded-[5px] transition-transform",
        rest.onClick && "cursor-pointer hover:scale-[1.12]",
        outline && "ring-1 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg)]",
        className,
      )}
      style={{ background: levelBackground(level) }}
    >
      {children}
    </Tag>
  );
}

export function LevelLegend({ className }: { className?: string }) {
  return (
    <div className={cn("text-faint flex items-center gap-1.5 text-[11px]", className)}>
      <span>Less</span>
      {([0, 1, 2, 3, 4, 5] as CompletionLevel[]).map((l) => (
        <span
          key={l}
          title={LEVEL_LABELS[l]}
          className="size-2.5 rounded-[3px]"
          style={{ background: levelBackground(l) }}
        />
      ))}
      <span>More</span>
    </div>
  );
}

export function ProgressRing({
  value,
  size = 56,
  stroke = 5,
  color = "var(--accent)",
  track = "var(--surface-3)",
  children,
  className,
}: {
  /** 0–1 */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${Math.round(clamped * 100)} percent complete`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          style={{ transition: "stroke-dashoffset 420ms cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      {children ? (
        <div className="absolute inset-0 grid place-items-center">{children}</div>
      ) : null}
    </div>
  );
}

export function ProgressBar({
  value,
  color = "var(--accent)",
  className,
  height = 6,
}: {
  value: number;
  color?: string;
  className?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn("bg-surface-3 w-full overflow-hidden rounded-full", className)}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full"
        style={{
          width: `${clamped * 100}%`,
          background: color,
          transition: "width 380ms cubic-bezier(0.22,1,0.36,1)",
        }}
      />
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "success" | "warning" | "danger";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-surface-2 text-muted-fg",
    accent: "bg-[color-mix(in_oklab,var(--accent)_18%,transparent)] text-[var(--accent-hi)]",
    success: "bg-[color-mix(in_oklab,var(--success)_16%,transparent)] text-[var(--success)]",
    warning: "bg-[color-mix(in_oklab,var(--warning)_16%,transparent)] text-[var(--warning)]",
    danger: "bg-[color-mix(in_oklab,var(--danger)_16%,transparent)] text-[var(--danger-hi)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Lightweight menu anchored to a trigger — used for row overflow actions. */
export function Menu({
  trigger,
  children,
  align = "end",
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open ? (
        <div
          role="menu"
          className={cn(
            "bg-surface border-line animate-in fade-in-0 zoom-in-95 absolute top-full z-50 mt-1 min-w-40 rounded-lg border p-1 duration-100",
            align === "end" ? "right-0" : "left-0",
          )}
          style={{ boxShadow: "0 12px 32px -12px rgba(0,0,0,0.7)" }}
        >
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

export function MenuItem({
  children,
  onClick,
  danger,
  icon,
}: {
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "hover:bg-surface-2 flex w-full cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[13px] transition-colors",
        danger ? "text-[var(--danger-hi)]" : "text-muted-fg hover:text-foreground",
      )}
    >
      {icon}
      {children}
    </button>
  );
}
