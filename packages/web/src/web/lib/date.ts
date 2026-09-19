/**
 * Date helpers. Everything is local-time and keyed on `YYYY-MM-DD` so a day
 * never shifts across timezones or DST boundaries.
 */

import type { DateFormat, DateKey, Settings, TimeFormat, WeekStart } from "./types";

export const DAY_MS = 86_400_000;

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_MIN = ["S", "M", "T", "W", "T", "F", "S"];
export const WEEKDAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const MONTH_SHORT = MONTH_LONG.map((m) => m.slice(0, 3));

/** Local-time date key for a Date. */
export function toKey(date: Date): DateKey {
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Parse a date key into a local-time Date at midnight. */
export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function todayKey(): DateKey {
  return toKey(new Date());
}

export function addDays(key: DateKey, days: number): DateKey {
  const date = fromKey(key);
  date.setDate(date.getDate() + days);
  return toKey(date);
}

export function addMonths(key: DateKey, months: number): DateKey {
  const date = fromKey(key);
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  return toKey(date);
}

/** Whole days between two keys (b - a). DST-safe via midday normalisation. */
export function daysBetween(a: DateKey, b: DateKey): number {
  const da = fromKey(a);
  const db = fromKey(b);
  da.setHours(12, 0, 0, 0);
  db.setHours(12, 0, 0, 0);
  return Math.round((db.getTime() - da.getTime()) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(key: DateKey): number {
  return fromKey(key).getDay();
}

export function isToday(key: DateKey): boolean {
  return key === todayKey();
}

export function isFuture(key: DateKey): boolean {
  return daysBetween(todayKey(), key) > 0;
}

/** First day of the week containing `key`, honouring the week-start setting. */
export function startOfWeek(key: DateKey, weekStart: WeekStart): DateKey {
  const day = weekday(key);
  const diff = (day - weekStart + 7) % 7;
  return addDays(key, -diff);
}

export function endOfWeek(key: DateKey, weekStart: WeekStart): DateKey {
  return addDays(startOfWeek(key, weekStart), 6);
}

export function startOfMonth(key: DateKey): DateKey {
  const date = fromKey(key);
  return toKey(new Date(date.getFullYear(), date.getMonth(), 1));
}

export function endOfMonth(key: DateKey): DateKey {
  const date = fromKey(key);
  return toKey(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

/** Inclusive list of keys from `from` to `to`. */
export function rangeKeys(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  const total = daysBetween(from, to);
  for (let i = 0; i <= total; i++) out.push(addDays(from, i));
  return out;
}

/** The last `count` days ending today (inclusive), oldest first. */
export function lastNDays(count: number, end: DateKey = todayKey()): DateKey[] {
  const out: DateKey[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(addDays(end, -i));
  return out;
}

/**
 * Weeks of a month as a 6×7 grid of date keys, padded with the adjacent
 * months' days so the calendar always has a stable shape.
 */
export function monthGrid(
  monthKey: DateKey,
  weekStart: WeekStart,
): { key: DateKey; inMonth: boolean }[] {
  const first = startOfMonth(monthKey);
  const gridStart = startOfWeek(first, weekStart);
  const month = fromKey(monthKey).getMonth();

  const cells: { key: DateKey; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const key = addDays(gridStart, i);
    cells.push({ key, inMonth: fromKey(key).getMonth() === month });
  }

  // Trim a trailing all-outside week so short months don't show a dead row.
  if (cells.slice(35).every((c) => !c.inMonth)) return cells.slice(0, 35);
  return cells;
}

/** Weekday headers in the user's week-start order. */
export function weekdayHeaders(weekStart: WeekStart, style: "min" | "short" = "min"): string[] {
  const source = style === "min" ? WEEKDAY_MIN : WEEKDAY_SHORT;
  return Array.from({ length: 7 }, (_, i) => source[(i + weekStart) % 7] ?? "");
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function formatDate(key: DateKey, format: DateFormat): string {
  const date = fromKey(key);
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");

  switch (format) {
    case "iso":
      return `${y}-${m}-${d}`;
    case "dmy":
      return `${d}/${m}/${y}`;
    case "mdy":
      return `${m}/${d}/${y}`;
    case "long":
    default:
      return `${MONTH_LONG[date.getMonth()]} ${date.getDate()}, ${y}`;
  }
}

/** Compact form for chart axes and dense lists, e.g. "Sep 7". */
export function formatShort(key: DateKey): string {
  const date = fromKey(key);
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
}

/** `HH:MM` (24h stored) rendered per the user's time-format setting. */
export function formatTime(time: string, format: TimeFormat): string {
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = mStr ?? "00";
  if (!Number.isFinite(h)) return time;

  if (format === "24h") return `${`${h}`.padStart(2, "0")}:${m}`;

  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

/** "Today" / "Yesterday" / formatted date — used in the calendar detail panel. */
export function formatRelativeDay(key: DateKey, format: DateFormat): string {
  const diff = daysBetween(todayKey(), key);
  if (diff === 0) return "Today";
  if (diff === -1) return "Yesterday";
  if (diff === 1) return "Tomorrow";
  return formatDate(key, format);
}

export function formatMonthTitle(key: DateKey): string {
  const date = fromKey(key);
  return `${MONTH_LONG[date.getMonth()]} ${date.getFullYear()}`;
}

/** Time-of-day greeting used on the dashboard. */
export function greeting(name: string): string {
  const hour = new Date().getHours();
  const part = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return name.trim() ? `${part}, ${name.trim()}` : part;
}

/** Convenience wrapper bound to the user's settings. */
export function makeFormatters(settings: Settings) {
  return {
    date: (key: DateKey) => formatDate(key, settings.dateFormat),
    relativeDay: (key: DateKey) => formatRelativeDay(key, settings.dateFormat),
    time: (time: string) => formatTime(time, settings.timeFormat),
    short: (key: DateKey) => formatShort(key),
    weekdayShort: (key: DateKey) => WEEKDAY_SHORT[fromKey(key).getDay()] ?? "",
  };
}
