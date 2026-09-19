# HabitOS — Design System

Derived from the user's reference: a near-black dashboard with hairline-bordered bento cards,
one muted violet accent, small uppercase micro-labels above large numerals, restrained charts.

## Principles

1. **Dark only.** No light mode, no system mode (explicit user decision — overrides the original spec).
2. **Surface hierarchy through borders, not shadows.** Hairline 1px borders separate cards; shadows are almost never used.
3. **One accent.** Accent conveys progress and selection only — never decoration.
4. **Numbers are the content.** Micro-label above, large tabular numeral below.
5. **Calm.** No gradients beyond a single ambient radial glow, no bouncing, no confetti.

## Color

Base scale (near-black, slightly cool):

| Token | Value | Use |
|---|---|---|
| `--bg` | `oklch(0.145 0.008 275)` | app background |
| `--surface` | `oklch(0.185 0.008 275)` | card background |
| `--surface-2` | `oklch(0.215 0.009 275)` | inputs, hover, nested rows |
| `--border` | `oklch(0.268 0.008 275)` | hairline card border |
| `--border-strong` | `oklch(0.34 0.01 275)` | focus/hover border |
| `--text` | `oklch(0.96 0.003 275)` | primary text |
| `--text-muted` | `oklch(0.70 0.008 275)` | secondary text |
| `--text-faint` | `oklch(0.55 0.008 275)` | micro-labels, axis ticks |

Accents (user-selectable in Settings, `--accent` + `--accent-soft` swap):

| Name | Accent | Notes |
|---|---|---|
| Indigo (default) | `oklch(0.62 0.19 280)` | matches the reference |
| Emerald | `oklch(0.68 0.15 162)` | |
| Amber | `oklch(0.76 0.15 78)` | |
| Rose | `oklch(0.66 0.19 12)` | |

Semantic: `--danger: oklch(0.62 0.2 20)`, `--warning: oklch(0.76 0.15 78)`.

### Progress palette (the single completion language)

Six levels, used identically on the dashboard rings, calendar cells, habit cards and analytics.
Levels are accent-tinted so they re-theme with the accent choice.

| Level | Range | Fill |
|---|---|---|
| 0 | 0% | `--surface-2` (empty, still visible) |
| 1 | 1–24% | accent @ 22% opacity |
| 2 | 25–49% | accent @ 40% |
| 3 | 50–74% | accent @ 58% |
| 4 | 75–99% | accent @ 78% |
| 5 | 100% | accent @ 100% + 1px accent ring |

Contrast: every level keeps ≥3:1 against `--bg`, and cells never rely on color alone —
the day detail and tooltips always state the numeric percentage.

## Typography

- **Display / numerals:** `Sora` (600/700) — geometric, slightly futuristic, not overused.
- **Body / UI:** `Inter Tight` (400/500/600) — compact, neutral at small sizes.
- Self-hosted in `public/fonts/`, `font-display: swap`.
- Numerals use `font-variant-numeric: tabular-nums` everywhere so figures don't jitter on update.

Scale: micro-label `11px/600/0.08em uppercase`, body `14px`, card value `28–34px/650`,
page heading `20px/600`, hero stat `44px/700`.

## Layout

- Mobile-first. Content column max `1180px`, centered, `16px` gutters (mobile) → `28px` (desktop).
- **Bento grid:** 12-col on desktop, 2-col on tablet, 1-col on mobile. Cards span 3/4/6/8/12.
- Card: `--surface`, 1px `--border`, radius `14px`, padding `16px` (mobile) / `20px` (desktop).
- **Navigation:** fixed sidebar `240px` on `lg+`; bottom tab bar (5 items, safe-area padded) below `lg`.
- Ambient background: one very low-opacity radial violet glow top-center, fixed, non-scrolling.
- No horizontal scroll at any width ≥320px. Charts scale to container width via viewBox.

## Components

- **StatCard** — micro-label, big value, optional delta/sub-line.
- **HabitCard** — icon chip (accent-tinted), name, streak + best + %, progress bar, complete/undo tap target ≥44px.
- **ProgressRing** — SVG, `stroke-linecap: round`, animated via `stroke-dashoffset` transition only.
- **Checklist row** — checkbox, title, priority dot, due time, edit/delete on hover/focus.
- **Sheet/Modal** — bottom sheet on mobile, centered dialog on desktop; focus-trapped, Esc closes.
- **Charts** — hand-rolled SVG: 1px lines, flat bars radius 3px, `--text-faint` axis text, no gridline clutter,
  no legends where a label suffices.

## Motion

- One staggered page-load reveal (`opacity` + `6px` translate, 40ms stagger, 240ms ease-out).
- State changes: 160ms ease. Progress fills: 320ms. Nothing else animates.
- All motion respects `prefers-reduced-motion: reduce` (transitions drop to 0ms).

## Accessibility

- Semantic landmarks (`nav`, `main`, `h1–h3` order), `aria-label` on all icon-only buttons.
- Visible focus ring: 2px accent, 2px offset, on every interactive element.
- Full keyboard operation: nav, forms, modals, calendar grid (arrow-key day navigation).
- Live region announces habit/task completion and achievement unlocks.
