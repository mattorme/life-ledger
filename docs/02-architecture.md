# 02 — Architecture

## 1. System overview

```
┌──────────────────────────────────────────────────────────────────────┐
│  ONE EXPO CODEBASE                                                   │
│                                                                      │
│  app/            Expo Router routes (thin — layout + data wiring)    │
│  src/features/   Vertical slices: work, fitness, finance, …          │
│  src/components/ ui / charts / layout primitives (universal)         │
│  src/analytics/  PURE TypeScript. Zero react-native imports.         │
│  src/services/   Supabase client, typed API layer, integrations      │
│  src/stores/     Zustand: UI state, timers, filters, drafts          │
└───────────────┬──────────────────────────────────────────────────────┘
                │  @supabase/supabase-js  (anon key + user JWT)
                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  SUPABASE                                                            │
│  Auth  ──────────► JWT with sub = user_id                            │
│  PostgREST ──────► tables + views + RPC, ALL behind RLS              │
│  Postgres                                                            │
│     domain tables  ──trigger──►  measurements  ──trigger──► rollups  │
│     goals / projections / correlation_results / insights             │
│  Edge Functions (Deno)                                               │
│     ai-analyst          → Claude, tool-use over typed analytics      │
│     compute-correlations→ scheduled (pg_cron), writes cache table    │
│     integrations-*      → later; one module per provider             │
│  Storage → progress photos, CSV imports (path-scoped RLS)            │
└──────────────────────────────────────────────────────────────────────┘
```

### The three rules that keep this clean

1. **No component talks to Supabase.** UI → feature hook → service → Supabase. Enforced by an ESLint
   `no-restricted-imports` rule banning `@/services/supabase` outside `src/services/**`.
2. **No formula exists twice.** If a number is computed in SQL it is not computed in TypeScript, and vice
   versa. `src/analytics` is the canonical home; SQL only does grouping and filtering.
3. **`src/analytics` never imports from `react-native`.** That is what lets it run in Vitest, in an Edge
   Function, and on device from the same source.

---

## 2. Where computation happens

| Work | Where | Why |
|---|---|---|
| Filtering, date bucketing, `GROUP BY`, top-N | Postgres (views + RPC) | Moves bytes, not rows, over the wire |
| Daily rollups | Postgres triggers | Must be consistent with the write, incrementally |
| Descriptive stats, streaks, rolling windows, comparisons, deltas | TypeScript (`src/analytics`) | Testable, works offline, one implementation |
| Regression, correlation, significance, projections | TypeScript | Same; also needs to run in the Edge Function |
| Full correlation matrix (all pairs × lags) | Edge Function on a schedule | O(m²); far too expensive on demand |
| Narrative interpretation | Edge Function → Claude | Never computes, only describes |

The rule of thumb: **Postgres reduces, TypeScript reasons.**

---

## 3. Expo universal architecture

- **Expo SDK 57** with the New Architecture, React 19.2 and React Native 0.86. Versions are held in
  lockstep by `npm run check:deps`, which is part of `npm run verify` — installing a package with plain
  `npm` instead of `expo install` once produced an AsyncStorage build that Expo Go does not ship, and
  broke token refresh on device.
- **Expo Router** with typed routes. File-based routing gives real URLs on web for free, which matters for
  a dashboard people bookmark and deep-link into.
- **React Native Web** via Expo's Metro web build. `output: 'single'` (SPA) — see [A8](01-requirements-analysis.md#3-ambiguities-and-the-default-taken).
- **NativeWind v4** over Tailwind 3.4 for styling. Chosen over StyleSheet-only because dense analytical
  layouts involve a lot of one-off spacing, and over `tamagui` because we want a bespoke design language,
  not a component library's opinion.
- **Tokens are TypeScript first.** `src/design/tokens.ts` is the source of truth; `tailwind.config.js`
  imports from it. Charts need raw colour values (SVG `fill`), and those must not drift from class names.

### Route tree

```
app/
├── _layout.tsx                  Providers: QueryClient, Theme, Auth
├── (auth)/
│   ├── _layout.tsx              Redirects to (app) if a session exists
│   ├── sign-in.tsx              Password + magic link
│   └── sign-up.tsx
├── (app)/
│   ├── _layout.tsx              NATIVE → bottom tabs
│   ├── _layout.web.tsx          WEB    → sidebar + ⌘K palette; bottom nav under 1024px
│   ├── index.tsx                Dashboard
│   ├── stats.tsx                Statistics workspace
│   ├── track.tsx                Five modes: quick, work, workout, meal, language
│   ├── finance.tsx              Accounts, cashflow, recurring, FX, projections
│   ├── goals.tsx                Progress, pace, projected completion
│   ├── insights.tsx             Rule findings, trends, correlations with scatter
│   ├── ask.tsx                  The AI analyst
│   ├── settings.tsx             Theme, reminders, integrations, import
│   └── gallery.tsx              Component gallery
```

Both `_layout` variants render the **same child routes**, so URLs, deep links and route state are
identical across platforms. Only the navigation chrome differs.

Track became one screen with five modes rather than a route per domain: five tab slots on a phone is
too many, and the five entry forms have genuinely different shapes. Settings and the gallery are
routes without tab slots — reachable, but not worth a slot on a phone.

---

## 4. Web/native code sharing

Target: **~85–90% shared**. The split is deliberate, not accidental.

| Layer | Sharing | Notes |
|---|---|---|
| `src/analytics` | 100% | Pure. Also runs server-side. |
| `src/lib`, `src/types`, `src/services` | 100% | Network + pure logic |
| `src/stores` | 100% | Zustand is platform-agnostic |
| Zod schemas + React Hook Form logic | 100% | Validation identical everywhere |
| `src/components/charts` | ~100% | `react-native-svg` renders to SVG on all three |
| `src/components/ui` | ~95% | Occasional `.web.tsx` for hover/keyboard affordances |
| `src/components/layout` | ~60% | Sidebar vs tab bar, multi-column vs stacked |
| Navigation chrome | ~30% | The intended divergence |

### Mechanisms, in order of preference

1. **Responsive props first.** `useBreakpoint()` returns `'sm' | 'md' | 'lg' | 'xl'` from
   `useWindowDimensions`, so one component handles both. This is the default answer.
2. **`Platform.select`** for values (haptics on/off, shadow style, scroll behaviour).
3. **Platform file extensions** (`Component.web.tsx` / `Component.tsx`) only when the two implementations
   share no meaningful body. Both must satisfy the same exported type, declared once in `types.ts` beside
   them — this is the guard against the two versions silently diverging.
4. **Never** `if (Platform.OS === 'web')` scattered through a large component. If a component needs three
   of those, it should have been split.

### What genuinely differs

- **Web only:** sidebar navigation, command palette (`Cmd+K`), keyboard shortcuts, multi-column dashboard
  grid, dense data tables with column sorting, hover tooltips and crosshairs, CSV export.
- **Native only:** bottom tab bar, thumb-reachable FAB quick-add, swipe-to-edit rows, haptics, sheet-based
  entry forms, live-activity-style running timers, simplified single-column charts.

---

## 5. State management

Four distinct kinds of state, four distinct homes — mixing them is the usual cause of dashboard sluggishness.

| Kind | Tool | Example |
|---|---|---|
| Server state | **TanStack Query v5** | Rollups, goals, correlation results |
| Ephemeral UI state | **Zustand** | Active date range, selected metrics, sidebar collapse |
| Durable local state | **Zustand + persisted storage** | Running timers, draft entries, last-used values |
| Form state | **React Hook Form + Zod** | Every entry form |

Query key convention: `['domain', 'resource', userId, ...params]`, centralised in `src/services/queryKeys.ts`.
Stale times are set per data class — rollups 5 min, correlation results 24 h, reference data infinite.

---

## 6. Charting

**In-house kit on `react-native-svg` + `d3-scale` / `d3-shape` / `d3-array`.**
`react-native-gesture-handler` + `react-native-reanimated` drive crosshair, pan and pinch.

Rejected, with reasons:

| Option | Rejected because |
|---|---|
| Victory Native XL | Requires `@shopify/react-native-skia`; on web that is a multi-MB CanvasKit WASM download |
| Recharts (web) + Victory (native) | Two chart APIs, two visual languages, permanent drift |
| `react-native-chart-kit`, `react-native-svg-charts` | Unmaintained; no calendar heatmap, no projection bands |
| `victory` (universal, older) | Slow with dense series; hard to restyle to a bespoke language |

What we build (Phase 4 core, Phase 13 extended): `Sparkline`, `LineChart`, `AreaChart`, `BarChart`,
`StackedBarChart`, `CalendarHeatmap`, `ProgressRing`, `ProjectionChart` (with uncertainty band),
`DistributionChart`, `ScatterPlot` (for correlations, with fit line and n label). Shared substrate:
`useChartScales`, `Axis`, `GridLines`, `Crosshair`, `ChartTooltip`, `useChartGesture`.

Downsampling (LTTB) is applied above ~400 points so a five-year daily series stays interactive on a phone.

---

## 7. Offline strategy

Scoped deliberately small (see [R7](01-requirements-analysis.md#r7--offline-scope-creep)):

- **Client-generated UUIDv7 primary keys** for every user-created row. Every write is an idempotent
  `upsert`, so a replayed mutation is harmless. This single decision is what makes later local-first work
  non-breaking.
- **Persisted query cache** (`@tanstack/query-async-storage-persister` over MMKV on native / IndexedDB on
  web) so the dashboard renders instantly from cache on cold start.
- **Durable mutation queue** — `queryClient.setMutationDefaults` per mutation key with `onlineManager`
  bound to `expo-network`, plus persisted `pausedMutations`. Queued writes flush on reconnect in order.
- **Optimistic updates** on all entry mutations. The UI never waits on the network to acknowledge a logged
  set or a started timer.
- **Conflict policy:** append-only data (measurements, sets, sessions) cannot conflict — it merges. Mutable
  rows (goals, profile) use last-write-wins on `updated_at` with the loser preserved in the audit log.
  Deletes are tombstones (`deleted_at`), never physical, so a delete cannot be resurrected by a stale
  replay.

Not in MVP: local SQLite mirror, background sync tasks, conflict resolution UI, offline analytics
recomputation (cached rollups are served read-only when offline and labelled "as of <time>").

---

## 8. Integration interface (designed now, implemented later)

No integration ships in MVP. The seam is defined now so adding one is additive:

```ts
interface IntegrationProvider<TConfig, TRaw> {
  readonly id: string;                                  // 'strava' | 'github' | 'apple-health'
  readonly capabilities: readonly MetricSlug[];         // what it can supply
  readonly authKind: 'oauth2' | 'device-native' | 'api-key';
  connect(ctx: IntegrationContext): Promise<Connection>;
  fetchSince(conn: Connection, since: Date): Promise<TRaw[]>;
  normalise(raw: TRaw, ctx: NormaliseContext): NormalisedEntry[];  // → measurements / domain rows
}
```

Every imported row carries `source` and a stable `external_id`, with a unique index on
`(user_id, source, external_id)`, so re-syncs are idempotent and imported data is always visually and
statistically distinguishable from manual entry. Device-native providers (HealthKit, Health Connect) run
on-device; OAuth providers run in Edge Functions with tokens in Vault, never on the client.

---

## 9. Folder structure

```
life-ledger/
├── app/                          Expo Router routes ONLY
├── src/
│   ├── features/                 Vertical slices — the primary unit of organisation
│   │   ├── work/  {api.ts, hooks.ts, schema.ts, metrics.ts, components/, index.ts}
│   │   ├── fitness/  finance/  nutrition/  learning/  languages/  sleep/  wellbeing/
│   │   ├── goals/  dashboard/  insights/  onboarding/
│   ├── analytics/                PURE TS — no react-native, no supabase
│   │   ├── core/                 series, descriptive, rolling, streaks, compare, downsample
│   │   ├── stats/                correlation, regression
│   │   ├── projections/          linear, rate, compound
│   │   ├── domain/               fitness, nutrition, languages, recurrence
│   │   ├── insights/             the deterministic rule engine
│   │   ├── ai/                   the analyst loop and the fabrication guard
│   │   ├── registry.ts           metric definitions ↔ formulas
│   │   └── __tests__/
│   ├── components/
│   │   ├── ui/                   Button, Panel, Stat, Delta, Badge, Sheet, Table, Field…
│   │   ├── charts/               the chart kit
│   │   └── layout/               Screen, Grid, Column, Toolbar, SideNav, TabBar
│   ├── design/                   tokens.ts, theme.ts, typography.ts, motion.ts
│   ├── services/
│   │   ├── supabase/             client, auth, storage
│   │   ├── api/                  one typed module per domain
│   │   ├── integrations/         provider interface + registry
│   │   └── queryKeys.ts
│   ├── hooks/                    useBreakpoint, useTimezone, useNow, useDateRange…
│   ├── stores/                   ui, timer, filters, drafts
│   ├── lib/                      date, money, units, format, result, errors, env, uuid
│   ├── types/                    database.generated.ts, domain types
│   └── test/                     setup, factories, fixtures
├── supabase/
│   ├── migrations/               timestamped, forward-only
│   ├── functions/                ai-analyst, compute-correlations, integrations-*
│   ├── tests/                    pgTAP — RLS, triggers, rollup correctness
│   └── seed.sql
├── docs/
└── (config: app.config.ts, tailwind.config.js, tsconfig.json, eslint, vitest, jest)
```

### Mapping to the structure suggested in the brief

Nothing was dropped; `app/` was kept pure so Expo Router's file scanner cannot mistake a helper for a route.

| Brief | Here |
|---|---|
| `app/` | `app/` — routes only |
| `components/` | `src/components/{ui,charts,layout}` |
| `features/` | `src/features/*` |
| `lib/`, `utils/` | `src/lib` (merged — the distinction was never load-bearing) |
| `services/`, `hooks/`, `stores/`, `types/`, `analytics/` | `src/*` |
| `supabase/`, `database/` | `supabase/{migrations,functions,tests}` |

### Feature-slice contract

Each `src/features/<domain>/` exports **only** through `index.ts` and contains:

- `schema.ts` — Zod schemas; the single definition of what a valid entry is
- `metrics.ts` — which metric slugs this domain produces
- `api.ts` — typed Supabase calls (the only place they may live for this domain)
- `hooks.ts` — TanStack Query hooks wrapping `api.ts`
- `components/` — domain UI

Cross-feature imports go through `index.ts`, enforced by ESLint. A feature may not reach into another
feature's internals; shared concepts get promoted to `src/components` or `src/analytics`.

---

## 10. Engineering standards

- `strict: true` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `noImplicitOverride`, `verbatimModuleSyntax`. `any` is an ESLint error; `unknown` + Zod at every boundary.
- Database types generated (`supabase gen types typescript`) into `src/types/database.generated.ts`,
  committed, and verified fresh in CI.
- Errors: services **throw** a typed `AppError` carrying a code and a user-safe message; TanStack Query
  catches it. Raw Postgres errors are mapped, never forwarded to the UI. Every query hook surfaces explicit
  `loading` / `empty` / `error` states — empty states are designed, not blank, because a new user's app is
  *entirely* empty states. See [09 §3](09-engineering-conventions.md#3-error-handling).
- File and function size limits, naming, comment policy and the DRY threshold are specified in
  [09 §6](09-engineering-conventions.md#6-code-standards) and enforced by ESLint.
- Tests: **Vitest** for `src/analytics` and `src/lib` (pure, fast, 100% branch coverage required);
  **jest-expo + RNTL** for components; **pgTAP** for RLS, triggers and rollup correctness.
- CI on every push: `tsc --noEmit` → `eslint` → `vitest` → `jest` → `supabase db reset && supabase test db`
  → `expo export --platform web` (bundle builds) → bundle-size budget check.
