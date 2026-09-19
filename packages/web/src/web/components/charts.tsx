/* eslint-disable jsx-a11y/prefer-tag-over-role -- explicit ARIA roles on custom widgets are the correct pattern here; the native tags the rule suggests cannot be styled or focus-managed the same way. */
/**
 * Hand-rolled SVG charts. No chart library: every series is real data passed
 * in from lib/stats, and every chart scales through viewBox so it stays sharp
 * and responsive at any width.
 */
import { useId, useMemo, useState } from "react";
import { cn } from "../lib/utils";
import { LEVEL_LABELS, type CompletionLevel } from "../lib/stats";
import { levelBackground } from "./ui/kit";

export interface ChartPoint {
  label: string;
  value: number;
  meta?: string;
  hasData?: boolean;
}

const AXIS = "var(--text-faint)";
const GRID = "var(--line)";

function Tooltip({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="bg-surface-3 border-line text-foreground pointer-events-none absolute top-1 right-1 rounded-md border px-2 py-1 text-[11px] font-medium">
      {text}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Line / area — completion trend, streak progression
// ---------------------------------------------------------------------------

export function LineChart({
  data,
  height = 160,
  max,
  format = (v) => `${Math.round(v * 100)}%`,
  area = true,
  className,
}: {
  data: ChartPoint[];
  height?: number;
  /** Defaults to 1 (ratio charts). Pass a number for count-based series. */
  max?: number;
  format?: (v: number) => string;
  area?: boolean;
  className?: string;
}) {
  const gradId = useId();
  const [hover, setHover] = useState<number | null>(null);

  const W = 600;
  const H = 200;
  const padT = 10;
  const padB = 22;
  const padL = 4;
  const padR = 4;

  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  const inner = { w: W - padL - padR, h: H - padT - padB };

  const pts = data.map((d, i) => {
    const x = padL + (data.length <= 1 ? inner.w / 2 : (i / (data.length - 1)) * inner.w);
    const y = padT + inner.h - (top === 0 ? 0 : Math.min(1, d.value / top)) * inner.h;
    return { x, y, d };
  });

  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const areaPath =
    pts.length > 0
      ? `${path} L${(pts[pts.length - 1]?.x ?? 0).toFixed(2)},${padT + inner.h} L${(pts[0]?.x ?? 0).toFixed(2)},${padT + inner.h} Z`
      : "";

  const ticks = data.length > 14 ? Math.ceil(data.length / 7) : data.length > 7 ? 2 : 1;
  const active = hover !== null ? pts[hover] : null;

  return (
    <div className={cn("relative w-full", className)} style={{ height }}>
      <Tooltip text={active ? `${active.d.label} · ${format(active.d.value)}` : null} />
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
        role="img"
        aria-label={`Line chart with ${data.length} points`}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((g) => (
          <line
            key={g}
            x1={padL}
            x2={W - padR}
            y1={padT + inner.h * g}
            y2={padT + inner.h * g}
            stroke={GRID}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {area && areaPath ? <path d={areaPath} fill={`url(#${gradId})`} /> : null}
        <path
          d={path}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        {active ? (
          <>
            <line
              x1={active.x}
              x2={active.x}
              y1={padT}
              y2={padT + inner.h}
              stroke="var(--line-strong)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <circle cx={active.x} cy={active.y} r={3.5} fill="var(--accent)" />
          </>
        ) : null}

        {pts.map((p, i) => (
          <rect
            key={`${p.d.label}-${i}`}
            x={p.x - inner.w / Math.max(1, data.length) / 2}
            y={0}
            width={inner.w / Math.max(1, data.length)}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}

        {data.map((d, i) =>
          i % ticks === 0 || i === data.length - 1 ? (
            <text
              key={`${d.label}-${i}`}
              x={pts[i]?.x ?? 0}
              y={H - 6}
              fill={AXIS}
              fontSize={10}
              textAnchor="middle"
            >
              {d.label}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vertical bars — monthly averages, weekday averages
// ---------------------------------------------------------------------------

export function BarChart({
  data,
  height = 160,
  max,
  format = (v) => `${Math.round(v * 100)}%`,
  colorFor,
  className,
}: {
  data: ChartPoint[];
  height?: number;
  max?: number;
  format?: (v: number) => string;
  colorFor?: (d: ChartPoint, i: number) => string;
  className?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  const active = hover !== null ? data[hover] : null;

  return (
    <div className={cn("relative w-full", className)} style={{ height }}>
      <Tooltip text={active ? `${active.label} · ${format(active.value)}` : null} />
      <div className="flex h-full w-full items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => {
          const ratio = top === 0 ? 0 : Math.min(1, d.value / top);
          return (
            <button
              key={`${d.label}-${i}`}
              type="button"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              aria-label={`${d.label}: ${format(d.value)}`}
              className="group flex h-full flex-1 cursor-default flex-col justify-end gap-1.5"
            >
              <div className="bg-surface-2 relative flex-1 overflow-hidden rounded-[4px]">
                <div
                  className="absolute inset-x-0 bottom-0 rounded-[4px]"
                  style={{
                    height: `${Math.max(ratio * 100, d.value > 0 ? 3 : 0)}%`,
                    background: colorFor?.(d, i) ?? "var(--accent)",
                    opacity: hover === null || hover === i ? 1 : 0.45,
                    transition: "height 380ms cubic-bezier(0.22,1,0.36,1), opacity 140ms",
                  }}
                />
              </div>
              <span className="text-faint truncate text-[10px] leading-none">{d.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Horizontal bars — per-habit performance
// ---------------------------------------------------------------------------

export function HBarChart({
  data,
  format = (v) => `${Math.round(v * 100)}%`,
  className,
}: {
  data: { label: string; value: number; color?: string }[];
  format?: (v: number) => string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {data.map((d, i) => (
        <div key={`${d.label}-${i}`} className="flex items-center gap-3">
          <span className="text-muted-fg w-28 shrink-0 truncate text-[12px] sm:w-36">{d.label}</span>
          <div className="bg-surface-2 h-2.5 flex-1 overflow-hidden rounded-full">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(0, Math.min(1, d.value)) * 100}%`,
                background: d.color ?? "var(--accent)",
                transition: "width 420ms cubic-bezier(0.22,1,0.36,1)",
              }}
            />
          </div>
          <span className="tnum text-faint w-10 shrink-0 text-right text-[12px]">
            {format(d.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Level distribution — how days land across the 6-step palette
// ---------------------------------------------------------------------------

export function DistributionChart({
  data,
  className,
}: {
  data: { level: CompletionLevel; count: number }[];
  className?: string;
}) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const max = Math.max(1, ...data.map((d) => d.count));

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex h-28 items-end gap-2">
        {data.map((d) => (
          <div key={d.level} className="flex h-full flex-1 flex-col justify-end gap-1.5">
            <span className="tnum text-faint text-center text-[10px] leading-none">{d.count}</span>
            <div
              className="rounded-[4px]"
              title={`${LEVEL_LABELS[d.level]}: ${d.count} day${d.count === 1 ? "" : "s"}`}
              style={{
                height: `${Math.max((d.count / max) * 100, d.count > 0 ? 4 : 2)}%`,
                background: levelBackground(d.level),
                transition: "height 380ms cubic-bezier(0.22,1,0.36,1)",
              }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        {data.map((d) => (
          <span key={d.level} className="text-faint flex-1 text-center text-[10px]">
            {d.level === 0 ? "0%" : d.level === 5 ? "100%" : `${[0, 1, 25, 50, 75][d.level]}%+`}
          </span>
        ))}
      </div>
      <p className="text-faint mt-1 text-[11px]">
        {total} day{total === 1 ? "" : "s"} measured
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sparkline — inline trend inside a card or habit row
// ---------------------------------------------------------------------------

export function Sparkline({
  values,
  width = 88,
  height = 26,
  color = "var(--accent)",
  className,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  className?: string;
}) {
  const path = useMemo(() => {
    if (values.length === 0) return "";
    const max = Math.max(1, ...values);
    return values
      .map((v, i) => {
        const x = values.length <= 1 ? width / 2 : (i / (values.length - 1)) * width;
        const y = height - 2 - (v / max) * (height - 4);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [values, width, height]);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("overflow-visible", className)}
      aria-hidden="true"
    >
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Radial weekday chart — consistency by day of week
// ---------------------------------------------------------------------------

export function RadialChart({
  data,
  className,
  size = 180,
}: {
  data: { label: string; value: number }[];
  className?: string;
  size?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size / 2 - 18;
  const rInner = rOuter * 0.34;
  const gap = 0.06;
  const step = (Math.PI * 2) / Math.max(1, data.length);

  const arc = (i: number, ratio: number) => {
    const a0 = -Math.PI / 2 + i * step + gap / 2;
    const a1 = -Math.PI / 2 + (i + 1) * step - gap / 2;
    const r = rInner + (rOuter - rInner) * Math.max(0.03, Math.min(1, ratio));
    const p = (angle: number, radius: number) => [
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius,
    ];
    const [x0, y0] = p(a0, rInner);
    const [x1, y1] = p(a1, rInner);
    const [x2, y2] = p(a1, r);
    const [x3, y3] = p(a0, r);
    return `M${x0},${y0} A${rInner},${rInner} 0 0 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 0 0 ${x3},${y3} Z`;
  };

  const active = hover !== null ? data[hover] : null;

  return (
    <div className={cn("relative grid place-items-center", className)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Completion by weekday">
        <circle cx={cx} cy={cy} r={rOuter} fill="none" stroke={GRID} strokeWidth={1} />
        {data.map((d, i) => (
          <g key={d.label}>
            <path d={arc(i, 1)} fill="var(--surface-2)" opacity={0.55} />
            <path
              d={arc(i, d.value)}
              fill="var(--accent)"
              opacity={hover === null || hover === i ? 0.92 : 0.4}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
            <text
              x={cx + Math.cos(-Math.PI / 2 + (i + 0.5) * step) * (rOuter + 10)}
              y={cy + Math.sin(-Math.PI / 2 + (i + 0.5) * step) * (rOuter + 10) + 3}
              fill={AXIS}
              fontSize={9}
              textAnchor="middle"
            >
              {d.label.slice(0, 1)}
            </text>
          </g>
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="tnum font-display text-[15px] font-semibold">
            {active ? `${Math.round(active.value * 100)}%` : "—"}
          </div>
          <div className="text-faint text-[10px]">{active ? active.label.slice(0, 3) : "Hover"}</div>
        </div>
      </div>
    </div>
  );
}
