# 06 — Design System

## 1. Intent

A personal command centre. Dense, quiet, and confident. The interface should recede and let the numbers
carry the meaning — which in practice means restraint everywhere except typography, alignment and the
charts themselves.

Anti-goals: generic SaaS admin chrome, decorative gradients on data surfaces, oversized cards with one
number in them, animated everything, and the "friendly dashboard" idiom of large coloured tiles.

---

## 2. Reconciling the reference with the brief

The supplied reference — `designprompts.dev/enterprise`, internally titled **"Corporate Trust"** — is a
light-mode marketing aesthetic: indigo→violet gradients, soft colour-tinted shadows, isometric 3D card
transforms, large blurred gradient orbs, Plus Jakarta Sans, a Major Third (1.250) type scale, and 64–96px
section rhythm.

The brief asks for dark-first, minimal, high-density, "not a generic SaaS dashboard". These are in genuine
tension, so the resolution is explicit rather than split-the-difference:

**Adopted from the reference**

- Centralised design tokens as the non-negotiable foundation, and the discipline of no one-off styles.
- **Plus Jakarta Sans** as the UI face — geometric, professional, excellent at small sizes.
- The **indigo → violet** brand signature (`#6366F1 → #8B5CF6`), used sparingly as the primary accent.
- **lucide** iconography (`lucide-react-native`), 2px stroke, rounded joins, 16/20/24 sizes.
- Accessibility rules verbatim: WCAG AA contrast minimum, always-visible focus rings with offset, 44×44pt
  minimum touch targets, `prefers-reduced-motion` respected, semantic structure.
- Micro-interaction philosophy: 120–200ms, ease-out, purposeful, never decorative.
- Mobile-first responsive strategy with no horizontal scrolling of the page body.

**Deliberately inverted or dropped, and why**

| Reference | Here | Why |
|---|---|---|
| Light `#F8FAFC` base | Dark surface ramp from `#0A0B0F` | Brief requires dark-first; dark also lets chart colour do the signalling work |
| Colour-tinted drop shadows | Brand-tinted **glows and focus rings**, plus 1px surface-step borders | Shadows are near-invisible on dark, and `shadow`/`elevation`/`boxShadow` behave differently on iOS, Android and web — borders are the only elevation cue that renders identically on all three |
| Isometric 3D transforms (`rotate-x`, `rotate-y`) | None in the app shell | Not supported consistently in React Native, and actively harmful to reading dense data |
| Large blurred gradient orbs | None on data surfaces | Cost without benefit; blur is expensive on native and reduces text contrast |
| Gradient headline text | Solid text; gradient reserved for the primary CTA and the active-nav indicator | Gradient text hurts legibility at UI sizes |
| Major Third (1.250) scale, 64–96px rhythm | Minor Third (1.200), 12–24px rhythm | That scale is for marketing pages; a Bloomberg-style workspace needs a tighter ladder |
| `rounded-xl` cards, soft borders | Kept: 12px panels, 8px controls, 1px borders | Directly reusable |

The reference's own aesthetic *is* used, faithfully, for the **public web landing and auth pages** — where a
light, confident, gradient-accented marketing surface is exactly right, and where the isometric hero
treatment can appear. The moment a user is authenticated, they enter the dark workspace. That contrast is a
feature, not an inconsistency.

---

## 3. Tokens

`src/design/tokens.ts` is the source of truth. `tailwind.config.js` imports from it; charts read the raw
values from it. There is no second place a colour may be written.

### Surfaces (dark, default theme)

| Token | Value | Use |
|---|---|---|
| `bg.sunken` | `#07080B` | app background behind panels |
| `bg.canvas` | `#0A0B0F` | primary canvas |
| `bg.surface` | `#101218` | panels, cards |
| `bg.raised` | `#161922` | popovers, sheets, hovered rows |
| `bg.overlay` | `#1C2029` | modals, command palette |
| `border.subtle` | `#1E222C` | panel edges, table rules |
| `border.default` | `#262B36` | inputs, dividers |
| `border.strong` | `#343A48` | focused/selected edges |

### Text

`text.primary #E8EAF0` · `text.secondary #9BA3B4` · `text.tertiary #646C7E` · `text.disabled #454C5C`
All meet AA against `bg.surface`; `text.primary` meets AAA.

### Brand and semantics

`brand.primary #6366F1` · `brand.secondary #8B5CF6` · gradient `[#6366F1 → #8B5CF6]`
`positive #34D399` · `negative #F87171` · `warning #FBBF24` · `info #38BDF8` · `neutral #9BA3B4`

Colour is never the sole carrier of meaning: every positive/negative value also carries a sign and a
direction glyph, so the display works for colour-blind users and in screenshots.

### Domain accents

work `#6366F1` · finance `#34D399` · fitness `#FB923C` · nutrition `#A3E635` · learning `#A78BFA` ·
languages `#22D3EE` · sleep `#818CF8` · wellbeing `#FB7185`

A domain's accent is used only for identification — a 2px rail, an icon tint, a chart series — never as a
panel background. Consistency here is what lets someone read a dense dashboard by colour alone.

A **light theme** is defined in the same token structure from day one (semantic names, not literal colours,
throughout the codebase) but ships after MVP. Nothing in the app references a hex value directly, so
enabling it is a token swap, not a refactor.

---

## 4. Typography

- **UI face:** Plus Jakarta Sans — 400 / 500 / 600 / 700.
- **Numeric face:** the same family with `fontVariant: ['tabular-nums']` on every figure, so columns align
  and values do not jitter as they update. Non-negotiable in a numbers product.
- **Dense tables and code-like values:** JetBrains Mono 400/500.

Scale (Minor Third, 1.200), in pt/px:

| Token | Size / line-height | Use |
|---|---|---|
| `micro` | 11 / 14, 500, +0.04em, uppercase | axis labels, table headers, metric units |
| `caption` | 12 / 16, 400 | secondary metadata, sample sizes |
| `body-sm` | 13 / 18, 400 | dense rows, table cells |
| `body` | 14 / 20, 400 | default |
| `label` | 14 / 20, 500 | form labels, nav |
| `heading-sm` | 16 / 22, 600 | panel titles |
| `heading` | 20 / 26, 600, −0.01em | section titles |
| `display-sm` | 24 / 30, 700, −0.02em | secondary stat values |
| `display` | 32 / 36, 700, −0.02em | primary stat values |
| `display-lg` | 44 / 46, 700, −0.03em | the single hero figure on a page |

Body copy is capped at ~68 characters. Headings are sentence case throughout — title case reads as
marketing.

---

## 5. Space, radius, elevation

- **4px base.** Scale: 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48.
- Panel padding 16 (12 on mobile). Grid gutter 16 (12 on mobile). Section gap 24.
- Radius: `sm` 6 (chips, badges) · `md` 8 (inputs, buttons) · `lg` 12 (panels) · `full` (pills, avatars).
- **Elevation is expressed as a surface step plus a border**, not a shadow. Native shadow APIs diverge
  across platforms; a background-colour step is pixel-identical everywhere. Shadows appear only on true
  overlays (sheets, modals, popovers), where a soft brand-tinted glow replaces the reference's colour-tinted
  drop shadow.
- Row heights: 32 compact / 36 default / 44 touch. Mobile lists always use 44.

---

## 6. Motion

`instant 0ms · fast 120ms · base 180ms · slow 260ms`, easing `cubic-bezier(0.2, 0, 0, 1)`.

Motion is used for: state changes (press, focus, selection), entry of new content, chart transitions on
range change, and sheet presentation. It is *not* used for decoration, page loads, or numbers counting up —
an animated number is unreadable and reads as a toy. All motion is gated behind
`AccessibilityInfo.isReduceMotionEnabled()` / `prefers-reduced-motion`.

---

## 7. Chart language

The charts are the product; they get their own rules.

- **Ink discipline.** No chart junk, no gradients under lines by default, no 3D, no drop shadows, no legend
  when direct labelling will do. Grid lines are `border.subtle` at 1px, horizontal only.
- **Axes.** Y axis usually starts at zero for magnitudes (bars, volume, hours) and does *not* for bounded
  ranges (body weight, mood) — with the non-zero baseline made visually explicit. Ticks are sparse: 3–5 on
  Y, and on X only period boundaries.
- **Observed vs projected.** Observed is solid at full opacity. Projected is dashed at 60% with a filled
  uncertainty band at 12%, and a vertical rule marks "today". This distinction is enforced by the chart
  components, not by the caller.
- **Gaps are drawn as gaps.** A `null` breaks the line. Interpolating across missing data is a visual lie.
- **Series colour** comes from the domain accent; multi-series uses an 8-hue categorical ramp tuned for
  dark backgrounds and checked for deuteranopia/protanopia separation.
- **Interaction.** Web: hover crosshair with a value readout and keyboard arrow-key traversal of points.
  Native: touch-and-drag scrubbing with a 44pt hit slop and light haptic on point change. Same component,
  same data, different input handler.
- **Density budget.** Above ~400 points, LTTB downsampling keeps the visual shape while staying interactive
  on a phone; the point count and downsampling are disclosed in the tooltip footer.
- **Every chart states its `n` and its window.** A chart without a denominator is decoration.

Chart set: `Sparkline`, `LineChart`, `AreaChart`, `BarChart`, `StackedBarChart`, `CalendarHeatmap`,
`ProgressRing`, `ProjectionChart`, `DistributionChart`, `ScatterPlot`.

---

## 8. Layout

### Web (≥1024px)
Persistent 240px sidebar (collapsible to 64px icon rail) · a sticky context bar carrying the date-range and
comparison controls · a 12-column dashboard grid at 16px gutters · dense sortable tables · `Cmd+K` command
palette for navigation and quick-add · full keyboard support with visible focus throughout.

### Tablet (768–1023px)
Icon rail · 8-column grid · charts retain hover affordances where a pointer exists.

### Mobile (<768px)
Bottom tab bar (Dashboard · Track · Stats · Goals · More) · single-column stacked panels · thumb-zone FAB
for quick-add · sheet-based entry forms · charts simplified to one series with scrub interaction ·
swipe-to-edit on list rows.

Breakpoints: `sm 640 · md 768 · lg 1024 · xl 1280 · 2xl 1536`, from `useBreakpoint()`.

---

## 9. Core components

`Panel` (title, optional action, optional footnote for n/window) · `Stat` (label, value, unit, delta,
sparkline) · `Delta` (sign, arrow, direction-aware colour) · `MetricRow` · `DataTable` (sortable, sticky
header, tabular figures) · `DateRangePicker` (day/week/month/quarter/year/custom presets) ·
`ComparisonToggle` · `GoalCard` · `ProjectionCard` · `CorrelationCard` (with mandatory n and caveat) ·
`ProvenanceBadge` · `StreakBadge` · `QuickAddSheet` · `TimerControl` · `EmptyState` (always with a concrete
next action) · `ErrorState` (with retry) · `SkeletonPanel`.

**`ProvenanceBadge` is a load-bearing component, not a nicety.** It renders the
[`insight_provenance`](03-data-model.md#10-derived-result-tables) enum — measured / derived / trend /
correlation / projection / goal / AI — with distinct visual weight, and it appears on every non-measured
number in the product. AI-authored text additionally gets a distinct container treatment so it can never be
mistaken for a computed fact at a glance.

---

## 10. Accessibility

AA contrast minimum on all text and on chart strokes against their background · visible focus rings
(`brand.primary`, 2px, 2px offset) never removed · 44×44 minimum targets · semantic roles and labels on all
controls · charts expose an accessible summary and a table fallback (a chart nobody can read is not
accessible data) · reduce-motion honoured · dynamic type respected up to 200% without layout breakage ·
no meaning conveyed by colour alone.
