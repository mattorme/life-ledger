# 07 — Scope & Roadmap

## 1. MVP definition

**The MVP is the smallest build in which longitudinal data becomes visibly valuable.** That is the actual
product thesis, so the cut is made on that basis rather than on feature count.

Concretely, MVP = a user can log Work, Fitness and Nutrition in seconds, set goals against them, and see
real historical statistics, trends, comparisons and projections across day/week/month/quarter/year/custom
ranges, on iOS, Android and web, with their data secured by RLS.

### In the MVP

- Auth: email/password + magic link; session persistence; protected routes
- Design system with **light and dark themes**, chart kit, navigation shells (native tabs / web sidebar)
- Full database schema, RLS on every table, generated types, pgTAP tests
- Generic metric infrastructure: registry, `measurements` spine, rollups, projection triggers
- **Work**, **Fitness**, **Nutrition** tracking end to end, with timers and quick-add
- Goals with progress, pace, required rate and projected completion
- Statistics workspace: period selection, four comparison bases, the core chart set
- Projections engine: `linear`, `rate`, `ewma`, `compound`
- Dashboard: today / week / month, goal progress, streaks, key trends, recent activity, notable changes
- Offline: optimistic writes, persisted cache, durable mutation queue
- Empty, loading and error states for every surface
- Tests: 100% branch coverage on analytics and lib; RLS tests; CI green on all of it

### Explicitly NOT in the MVP

Listed so they cannot arrive by accident. Each is deferred for a stated reason, not forgotten.

| Deferred | Reason |
|---|---|
| **All integrations** (Apple Health, Health Connect, Strava, GitHub, Calendar, Spotify, Anki, Toggl, banking) | Each is a multi-week project with its own auth, rate limits and review requirements. The interface is designed now; nothing is implemented. |
| **AI analysis** | Depends on the analytics layer being complete and trustworthy. Building it earlier means building it twice. |
| **Cross-domain correlations** | Needs ~30 days of multi-domain data to be anything other than noise. Ships as Phase 15, right after there is data to correlate. |
| Finance, Learning, Languages, Sleep, Wellbeing tracking | Post-MVP phases 10–12. The infrastructure supports them on day one; only the entry UI is deferred. |
| Multi-currency + FX rates | Schema-ready, no rate feed. |
| Recurring-transaction automation | Rules table exists; the materialiser is post-MVP. |
| CSV/bulk import, data export | Export ships with Finance (Phase 10); import is later. |
| Push notifications, reminders, widgets, watch apps, Live Activities | None affect the data model. |
| User-defined custom metrics UI | Schema supports it; the builder UI is post-MVP. |
| Real-time subscriptions | Single-user data; polling and cache invalidation are sufficient. |
| Local SQLite mirror, background sync, conflict-resolution UI | Deliberate — see [R7](01-requirements-analysis.md#r7--offline-scope-creep). |
| Social, sharing, coaching, gamification beyond streaks | Not in the product. |
| E2E test suite | Unit + integration + RLS first; E2E once the UI stops moving. |

---

## 2. Phased plan

The brief's ordering is sound and is followed. Phases are grouped into four releasable milestones. Every
phase ends with the same gate — **`tsc --noEmit` clean · lint clean · tests green · `supabase db reset`
applies cleanly · RLS tests pass · web bundle builds · iOS and Android boot to the changed screen** — plus
its own specific criterion below. A phase is not finished until that gate passes; nothing lands behind a
TODO placeholder.

### M1 · Foundation

| # | Phase | Delivers | Specific exit criterion |
|---|---|---|---|
| 1 | Project setup | Expo scaffold, TypeScript strict, ESLint/Prettier, Vitest + jest-expo, CI, versions pinned in `docs/09-versions.md` | Empty app runs on iOS, Android and web from one command; CI green |
| 2 | Database schema | All migrations, RLS, indexes, triggers, rollups, seed data, generated types | `supabase db reset` clean; pgTAP RLS + rollup tests pass; a cross-user read is proven impossible |
| 3 | Authentication | Email/password, magic link, session persistence, route protection, deep-link callback | Sign-up → verify → sign-in → refresh → sign-out works on all three platforms |
| 4 | Design system + charts | Dual-theme tokens, primitives, chart kit, layout shells, theme switching | Component gallery renders every primitive and chart on all three platforms **in both themes**; the token contrast test passes for both |
| 5 | Navigation | Route tree, native tabs, web sidebar, command palette | Same URLs on web resolve to the same screens on native |

### M2 · Tracking core

| # | Phase | Delivers | Specific exit criterion |
|---|---|---|---|
| 6 | Metric infrastructure | Registry, measurement service, rollup verification, `src/analytics/core` | Property tests pass; rollups provably match a recomputation from raw measurements |
| 7 | Dashboard shell | Layout, period controls, live data wiring, empty states | Renders correctly with zero data, one day of data, and two years of seeded data |
| 8 | Work tracking | Clients, projects, sessions, timer, quick-add, work analytics | A session logs in < 5 seconds from the dashboard; effective-rate and billable-% figures verified by hand |
| 9 | Fitness tracking | Exercises, workouts, sets, PRs, 1RM, volume, body measurements | A 5×5 workout logs in < 30 seconds; volume and estimated 1RM verified by hand |
| 10 | Nutrition tracking | Foods, meals, macros, targets, water | A repeated meal logs in < 5 seconds; macro ratios verified by hand |

### M3 · Analytics — **MVP ships at the end of this milestone**

| # | Phase | Delivers | Specific exit criterion |
|---|---|---|---|
| 11 | Goals | Goal CRUD, progress, pace, required rate, snapshots, projected completion | All five goal kinds correct against fixtures; snapshot history charts |
| 12 | Statistics workspace | Period selection, four comparison bases, full chart set, per-metric deep dive | Every metric supports today/week/month/quarter/year/all-time and all four comparisons |
| 13 | Projections | Engine, all methods, confidence, uncertainty bands, `ProjectionCard` | Golden fixtures pass; `insufficient_data` renders a useful empty state everywhere |

### M4 · Depth and intelligence — post-MVP

| # | Phase | Delivers | Specific exit criterion |
|---|---|---|---|
| 14 | Finance | Accounts, transactions, balances, net worth, savings rate, compound projections | Net worth reconciles to the cent across multi-account fixtures |
| 15 | Learning · Languages · Sleep · Wellbeing | Remaining domain slices | Each added without a single change to analytics, goals or projections — the extensibility claim, tested in practice |
| 16 | Cross-domain analytics | Correlation engine, scheduled job, scatter views, deterministic insight rules | FDR control verified against a synthetic null dataset: a pure-noise dataset must yield zero "notable" findings |
| 17 | Integrations | Provider interface + first two (Apple Health, GitHub) | Re-sync is idempotent; imported data is visually and statistically distinguishable |
| 18 | AI layer | Edge Function, tool-use over typed analytics, provenance, audit trail | Adversarial prompts cannot elicit a number absent from the tool results |

---

## 3. Sequencing rationale

- **Schema before anything visual.** Every later phase depends on it and it is the most expensive thing to
  change once data exists.
- **Design system before features**, so no feature invents its own spacing, and so the chart kit's cost is
  paid once and visibly.
- **Metric infrastructure before the first domain**, so Work is built *through* the generic layer and
  proves it works. Building Work bespoke first and generalising later is the standard way this
  architecture rots.
- **Three domains before analytics.** Two would let a false generalisation survive; three surfaces the
  differences (`sum` vs `avg` vs `last` aggregation, gap vs zero missing-data policy) that matter.
- **Correlations after five domains**, because cross-domain analytics with two domains is a demo, not a
  feature.
- **AI last**, because it is a presentation layer over the analytics engine and has no independent value
  before that engine is trustworthy.

---

## 4. Definition of done, per phase

1. `tsc --noEmit` passes under strict settings
2. ESLint passes with zero warnings, including the architectural rules (no Supabase imports outside
   services; no `react-native` imports in `src/analytics`; no cross-feature internal imports)
3. Unit tests pass; analytics and lib remain at 100% branch coverage
4. `supabase db reset` applies all migrations cleanly from scratch
5. pgTAP RLS tests pass for every new table
6. `expo export --platform web` succeeds and stays within the bundle budget
7. The changed screens are launched and verified on iOS simulator, Android emulator and web
8. Loading, empty and error states exist for every new surface
9. No `TODO`, no stubbed function, no commented-out code on the branch
10. Committed with a message describing the phase, and this documentation updated where the design changed
