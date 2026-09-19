/**
 * Curated icon set for habits + a safe resolver. Habits store an icon *name*,
 * so the stored data stays portable and never holds a component reference.
 */

import {
  Activity,
  Apple,
  Bike,
  Book,
  BookOpen,
  Brain,
  Briefcase,
  Camera,
  Check,
  Code,
  Coffee,
  Dumbbell,
  Droplets,
  Flame,
  Footprints,
  Guitar,
  Heart,
  Languages,
  Leaf,
  Moon,
  Music,
  PenLine,
  PiggyBank,
  Salad,
  Sparkles,
  Sun,
  Target,
  Timer,
  Users,
  Wallet,
  Waves,
  type LucideIcon,
} from "lucide-react";

export const HABIT_ICONS: Record<string, LucideIcon> = {
  Check,
  Target,
  Flame,
  Sparkles,
  Activity,
  Dumbbell,
  Bike,
  Footprints,
  Heart,
  Droplets,
  Apple,
  Salad,
  Coffee,
  Moon,
  Sun,
  Leaf,
  Waves,
  Brain,
  Book,
  BookOpen,
  PenLine,
  Languages,
  Code,
  Briefcase,
  Timer,
  Wallet,
  PiggyBank,
  Users,
  Music,
  Guitar,
  Camera,
};

export const HABIT_ICON_NAMES = Object.keys(HABIT_ICONS);

/** Always returns a component — unknown names fall back to a check. */
export function resolveIcon(name: string): LucideIcon {
  return HABIT_ICONS[name] ?? Check;
}

/** Habit colour name → the CSS colour used for its icon chip and accents. */
export const HABIT_COLOR_CSS: Record<string, string> = {
  indigo: "oklch(0.62 0.19 280)",
  violet: "oklch(0.64 0.21 300)",
  sky: "oklch(0.68 0.14 232)",
  cyan: "oklch(0.72 0.12 200)",
  emerald: "oklch(0.68 0.15 162)",
  lime: "oklch(0.75 0.16 130)",
  amber: "oklch(0.76 0.15 78)",
  rose: "oklch(0.66 0.19 12)",
};

export function habitColor(name: string): string {
  return HABIT_COLOR_CSS[name] ?? HABIT_COLOR_CSS.indigo ?? "oklch(0.62 0.19 280)";
}
