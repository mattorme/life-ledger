# 06 — Design System

## 1. Intent

A dashboard-heavy personal command centre. Dense, quiet, and confident. The interface should recede and let
the numbers carry the meaning — which in practice means restraint everywhere except typography, alignment
and the charts themselves.

Anti-goals: generic SaaS admin chrome, decorative gradients on data surfaces, oversized cards with one
number in them, animated everything, and the "friendly dashboard" idiom of large coloured tiles.

**Two co-equal themes.** Light and dark are both first-class and both ship in the MVP (Phase 4). Neither is
a derived afterthought: every token has a value in both, every chart colour is contrast-checked against
both backgrounds, and the component gallery is reviewed in both before a phase is called done. Theme is a
user setting — `system` (default) · `light` · `dark`.

---

## 2. Reconciling the reference with the brief

The supplied reference — `designprompts.dev/enterprise`, internally titled **"Corporate Trust"** — is a
light-mode marketing aesthetic: indigo→violet gradients, soft colour-tinted shadows, isometric 3D card
transforms, large blurred gradient orbs, Plus Jakarta Sans, a Major Third (1.250) type scale, and 64–96px
section rhythm.

We take its **system** and reject its **surface treatment**, and we replace its indigo/violet identity with
a **tech blue** one.

**Adopted from the reference**

- Centralised design tokens as the non-negotiable foundation, and the discipline of no one-off styles.
- **Plus Jakarta Sans** as the UI face — geometric, professional, excellent at small sizes.
- **lucide** iconography (`lucide-react-native`), 2px stroke, rounded joins, 16/20/24 sizes.
- Accessibility rules verbatim: WCAG AA contrast minimum, always-visible focus rings with offset, 44×44pt
  minimum touch targets, `prefers-reduced-motion` respected, semantic structure.
- Micro-interaction philosophy: 120–200ms, ease-out, purposeful, never decorative.
- Mobile-first responsive strategy with no horizontal scrolling of the page body.
- Its light palette *structure* — a near-white canvas with pure-white raised panels and hairline borders —
  which is exactly right for a dense light-mode dashboard.

**Deliberately changed, and why**

| Reference | Here | Why |
|---|---|---|
| Indigo `#4F46E5` → violet `#7C3AED` identity | **Tech blue** `#2563EB` → cyan `#06B6D4` | Directed. Blue also frees the violet/purple end of the spectrum for the categorical data ramp, where hue separation is scarce |
| Light mode only | Light **and** dark, co-equal, user-selectable | Directed; a dashboard people stare at for long sessions needs both |
| Colour-tinted drop shadows | Brand-tinted **focus rings and glows**, plus 1px surface-step borders | Shadows are near-invisible on dark, and `shadow`/`elevation`/`boxShadow` behave differently on iOS, Android and web — a border plus a background step is the only elevation cue that renders identically on all three |
| Isometric 3D transforms (`rotate-x`, `rotate-y`) | None | Not supported consistently in React Native, and actively harmful to reading dense data |
| Large blurred gradient orbs | None on data surfaces | Cost without benefit; blur is expensive on native and reduces text contrast |
| Gradient headline text | Solid text; the blue→cyan gradient is reserved for the primary CTA and the active-nav indicator | Gradient text hurts legibility at UI sizes |
| Major Third (1.250) scale, 64–96px rhythm | Minor Third (1.200), 12–24px rhythm | That scale is for marketing pages; a dashboard workspace needs a tighter ladder |
| `rounded-xl` cards, hairline borders | Kept: 12px panels, 8px controls, 1px borders | Directly reusable |

---

## 3. Tokens

`src/design/tokens.ts` is the source of truth and defines **both themes side by side**. `tailwind.config.js`
imports from it; the chart kit reads raw values from it. There is no second place a colour may be written,
and no component ever references a hex value or a single-theme colour.

### Brand — tech blue

| Token | Dark | Light | Use |
|---|---|---|---|
| `brand.primary` | `#3B82F6` | `#2563EB` | primary actions, active nav, focus rings, links |
| `brand.hover` | `#60A5FA` | `#1D4ED8` | hover/press |
| `brand.muted` | `#1E3A5F` | `#DBEAFE` | selected-row wash, badge backgrounds |
| `brand.accent` | `#22D3EE` | `#0891B2` | secondary accent, the cyan end of the gradient |
| `brand.gradient` | `#2563EB → #22D3EE` | `#2563EB → #0891B2` | primary CTA and active-nav indicator only |

Blue is chrome. It identifies *the application*, not the data — which is why it appears on navigation,
controls and focus states, and almost never inside a chart except as the Work domain's series colour.

### Surfaces

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg.sunken` | `#05070A` | `#EEF2F7` | app background behind panels |
| `bg.canvas` | `#0A0E14` | `#F6F8FB` | primary canvas |
| `bg.surface` | `#111722` | `#FFFFFF` | panels, cards |
| `bg.raised` | `#171F2C` | `#FFFFFF` | popovers, sheets, hovered rows |
| `bg.overlay` | `#1D2734` | `#FFFFFF` | modals, command palette |
| `border.subtle` | `#1A2331` | `#E6EBF2` | panel edges, table rules |
| `border.default` | `#24303F` | `#D3DBE6` | inputs, dividers |
| `border.strong` | `#33435A` | `#B3BFCE` | focused/selected edges |

In light mode, raised surfaces are all pure white and are separated by **border weight and shadow**, not by
a background step — inverting the dark-mode strategy, because a light theme runs out of headroom above
white. This is the one place the two themes use different elevation mechanics, and it is handled inside the
`Panel` primitive so no feature has to think about it.

### Text

| Token | Dark | Light |
|---|---|---|
| `text.primary` | `#E6EDF6` | `#0B1220` |
| `text.secondary` | `#94A3B8` | `#48566B` |
| `text.tertiary` | `#64748B` | `#6B7A90` |
| `text.disabled` | `#475569` | `#9AA6B7` |

`text.primary` meets AAA against `bg.surface` in both themes; the rest meet AA.

### Semantic

| Token | Dark | Light |
|---|---|---|
| `positive` | `#34D399` | `#059669` |
| `negative` | `#F87171` | `#DC2626` |
| `warning` | `#FBBF24` | `#B45309` |
| `info` | `#22D3EE` | `#0891B2` |
| `neutral` | `#94A3B8` | `#64748B` |

Colour is never the sole carrier of meaning: every positive/negative value also carries a sign and a
direction glyph, so the display works for colour-blind users, in greyscale, and in screenshots.

### Domain accents

| Domain | Dark | Light |
|---|---|---|
| work | `#3B82F6` | `#2563EB` |
| finance | `#10B981` | `#047857` |
| fitness | `#F97316` | `#C2410C` |
| nutrition | `#84CC16` | `#4D7C0F` |
| learning | `#A855F7` | `#7E22CE` |
| languages | `#06B6D4` | `#0E7490` |
| sleep | `#6366F1` | `#4338CA` |
| wellbeing | `#F43F5E` | `#BE123C` |

Two notes on this ramp. Work shares the brand hue deliberately — it is the flagship domain and the overlap
reads as coherence rather than collision. And purple/indigo appear here even though they were dropped from
the *brand*: eight categorical series need eight separated hues, and excluding the 250–290° band would
collapse the separation between the remaining ones. Brand identity and data encoding are different jobs.

A domain's accent is used only for identification — a 2px rail, an icon tint, a chart series — never as a
panel background. Consistency here is what lets someone read a dense dashboard by colour alone.

Both ramps are checked for deuteranopia and protanopia separation and for AA contrast of a 2px stroke
against their own theme's `bg.surface`. The light values are darker rather than merely "the dark values on
white", because a `#84CC16` lime line on white is unreadable.

### Theming mechanics

Tokens are emitted as CSS custom properties via NativeWind's `vars()` and applied at the root, so a theme
switch is a single variable swap with no re-render cascade and no prop drilling. `useColorScheme()` drives
the `system` setting on all three platforms; the explicit override is persisted in the UI store. The chart
kit reads resolved values through a `useThemeTokens()` hook rather than importing colours directly, so
charts re-colour with the theme.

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

Light mode drops one weight step on large display sizes (700 → 600), because dark-on-light renders
optically heavier than light-on-dark at the same weight. Handled in the `Text` primitive.

---

## 5. Space, radius, elevation

- **4px base.** Scale: 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48.
- Panel padding 16 (12 on mobile). Grid gutter 16 (12 on mobile). Section gap 24.
- Radius: `sm` 6 (chips, badges) · `md` 8 (inputs, buttons) · `lg` 12 (panels) · `full` (pills, avatars).
- **Elevation:** dark mode uses a surface step plus a border; light mode uses a border plus a soft neutral
  shadow (`0 1px 2px` resting, `0 4px 12px` raised). True overlays in both themes add a brand-tinted glow.
  Native shadow APIs diverge across platforms, so the shadow is defined once in the `Panel` primitive with
  a `Platform.select` and nowhere else.
- Row heights: 32 compact / 36 default / 44 touch. Mobile lists always use 44.

---

## 6. Motion

`instant 0ms · fast 120ms · base 180ms · slow 260ms`, easing `cubic-bezier(0.2, 0, 0, 1)`.

Motion is used for: state changes (press, focus, selection), entry of new content, chart transitions on
range change, and sheet presentation. It is *not* used for decoration, page loads, or numbers counting up —
an animated number is unreadable and reads as a toy. All motion is gated behind
`AccessibilityInfo.isReduceMotionEnabled()` / `prefers-reduced-motion`. Theme switching is instant, not
crossfaded.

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
- **Series colour** comes from the domain accent, resolved per theme through `useThemeTokens()`. Every
  chart is reviewed in both themes; a series that is legible on `#0A0E14` and invisible on `#F6F8FB` is a
  bug, not a preference.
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
`ProvenanceBadge` · `StreakBadge` · `QuickAddSheet` · `TimerControl` · `ThemeToggle` ·
`EmptyState` (always with a concrete next action) · `ErrorState` (with retry) · `SkeletonPanel`.

**`ProvenanceBadge` is a load-bearing component, not a nicety.** It renders the
[`insight_provenance`](03-data-model.md#11-derived-result-tables) enum — measured / derived / trend /
correlation / projection / goal / AI — with distinct visual weight, and it appears on every non-measured
number in the product. AI-authored text additionally gets a distinct container treatment so it can never be
mistaken for a computed fact at a glance.

---

## 10. Accessibility

AA contrast minimum on all text and on chart strokes **in both themes** · visible focus rings
(`brand.primary`, 2px, 2px offset) never removed · 44×44 minimum targets · semantic roles and labels on all
controls · charts expose an accessible summary and a table fallback (a chart nobody can read is not
accessible data) · reduce-motion honoured · dynamic type respected up to 200% without layout breakage ·
no meaning conveyed by colour alone.

Contrast is verified mechanically, not by eye: a unit test iterates every token pair the design uses and
asserts the computed ratio in both themes, so a palette tweak that breaks AA fails CI rather than shipping.
