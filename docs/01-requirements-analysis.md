# 01 — Requirements Analysis

## 1. What the brief actually asks for

Stripped to its load-bearing parts, the product is:

1. A **universal client** (iOS/Android/web, one codebase) with genuinely different layouts per form factor.
2. A **schema that accepts new tracking domains without redesign** — the hardest requirement, because it
   pulls against normalisation and against fast analytical queries.
3. A **deterministic analytics engine** whose outputs are trustworthy enough that an LLM can narrate them
   without being able to fabricate.
4. **Honest statistics** — correlation ≠ causation, projections ≠ promises, sample sizes shown.
5. **Data entry fast enough that people keep doing it**, because the whole value proposition is longitudinal.

Everything else follows from those five.

---

## 2. Architectural risks

These are ranked by how expensive they are to fix later.

### R1 — The extensibility/normalisation/performance trilemma (highest)
"Add categories without redesigning the database" invites Entity-Attribute-Value. EAV destroys
referential integrity, type safety and query planning. But fully normalised per-domain tables mean the
analytics engine needs bespoke code per domain, and cross-domain correlation becomes an N×N join problem.

**Resolution:** split the write model from the read model. Domain tables stay normalised and typed.
A trigger projects each domain row into a narrow `measurements` spine, which is the *only* thing
analytics reads. See [03 — Data Model](03-data-model.md#3-the-central-idea-rich-write-model-uniform-read-model).
Cost: write amplification and a projection function per domain. That is a good trade.

### R2 — Materialised views are the wrong tool here
The brief asks for materialised views. `REFRESH MATERIALIZED VIEW` is a whole-relation operation — you
cannot refresh one user's slice. With per-user writes arriving continuously, an MV is either permanently
stale or permanently refreshing.

**Resolution:** incrementally maintained **rollup tables** (`daily_metric_rollups`) updated by
statement-level triggers, which give MV read performance with O(rows touched) maintenance. Plain
(non-materialised) views are still used for convenience and typing. This is a deliberate deviation from
the brief and is called out again in [03](03-data-model.md#rollups-instead-of-materialised-views).

### R3 — Charting is the weakest link in "universal"
Every mature RN charting library is native-first (Skia) or web-first (SVG/Canvas). Skia on web means
shipping a multi-megabyte CanvasKit WASM payload into a data-dense dashboard. Web-first libraries do not
render on native at all.

**Resolution:** a small in-house chart kit on `react-native-svg` + `d3-scale`/`d3-shape`/`d3-array`
(pure-JS, no DOM). One implementation, three platforms, and full control over a bespoke visual language —
which the design brief demands anyway. See [02](02-architecture.md#6-charting) and
[06](06-design-system.md#7-chart-language). Cost: we write axes, ticks and crosshairs ourselves. Budgeted
in Phase 4.

### R4 — Timezones, and the difference between an instant and a day
"Hours worked on Tuesday" is not a UTC question. A 23:40 workout, a flight across timezones, and a sleep
session spanning midnight all break naive `date_trunc('day', ts AT TIME ZONE ...)` analytics — and worse,
a user who later changes their timezone setting would see history silently rewrite itself.

**Resolution:** every event stores **both** `occurred_at timestamptz` (the true instant) **and**
`local_date date` (the day it belongs to, frozen at write time from the then-current timezone and the
user's configurable day-start offset). `local_date` is the grain for all rollups. History never moves.
See [03](03-data-model.md#6-time).

### R5 — Correlation mining will produce confident nonsense
The brief lists ~11 example correlations, but the real system will have 40+ correlatable metrics — roughly
800 ordered pairs, multiplied by lag options. At p<0.05 with no correction, ~40 spurious "findings" per
user is the *expected* outcome, and they will look meaningful.

**Resolution:** minimum paired-sample gates, Benjamini–Hochberg FDR control across the tested family,
Spearman alongside Pearson, mandatory display of n and effect size, and language that never implies cause.
See [04](04-analytics-engine.md#6-correlation-honestly).

### R6 — Income is modelled twice
Work tracks "income" and "hourly rate"; Finance tracks "income". Naively both write to an income metric and
net worth double-counts.

**Resolution:** Finance `transactions` is the single source of truth for realised money. Work sessions
produce **`work.income_accrued`** — a distinct, clearly-labelled *accrued/expected* metric derived from
hours × rate — which never feeds net worth. A reconciliation view compares accrued vs realised. Called out
because this class of bug is invisible until the numbers are wrong.

### R7 — Offline scope creep
Full offline-first (local SQLite mirror, CRDTs, background sync) is a multi-month project and the brief
explicitly says do not over-engineer it.

**Resolution:** client-generated UUID primary keys everywhere (idempotent upserts), a persisted TanStack
Query cache, and a durable mutation queue. That is roughly 300 lines and buys "usable on the tube".
Real local-first is a later, non-breaking upgrade because the ID strategy is already right.

### R8 — Projection methods that flatter the user
Linear extrapolation of "hours studied → CEFR level" or "training volume → 1RM" is wrong in a way that
produces motivating, false numbers. Both curves saturate.

**Resolution:** the projection engine is method-plural, and each domain declares which method is
legitimate for it. Saturating/threshold models for language and strength; compound growth for finance;
linear only where linear is defensible. See [05](05-projections-engine.md).

---

## 3. Ambiguities, and the default taken

Work proceeds on these defaults. Each is cheap to change *now* and expensive to change in Phase 8.

| # | Ambiguity | Default taken | Cost to change later |
|---|---|---|---|
| A1 | The design reference (`designprompts.dev/enterprise`, internally "Corporate Trust") is **light mode**, marketing-page oriented, indigo/violet, with isometric 3D transforms and blurred gradient orbs. The brief demands **dark-first, dense, non-SaaS-looking**. | **Resolved with the user.** Ship **light and dark as co-equal first-class themes**, both in MVP. Replace the indigo/violet identity with a **tech blue** one (`#2563EB` → `#22D3EE`). Adopt the reference's *system* — token centralisation, Plus Jakarta Sans, lucide icons, focus-ring/contrast/44px rules, restrained micro-interactions — at higher density. Drop the isometric transforms and blur orbs entirely. Full rationale in [06](06-design-system.md#2-reconciling-the-reference-with-the-brief). | Low |
| A2 | Personal single-user tool, or multi-tenant product? | Build multi-tenant-capable (RLS from day one, no user-count assumptions) but design the UX for one person's own data. No sharing, teams or coaching. | Low if decided now, high after Phase 6 |
| A3 | Multi-currency? | Base currency is **AUD**. One `base_currency` per user; schema stores `amount_minor` + `currency` + a snapshotted `fx_rate_to_base` on every money row, so multi-currency is additive. No FX rate feed in MVP. | Low (schema is ready) |
| A4 | Metric vs imperial | **Metric.** Store canonical SI only (grams, metres, millilitres, seconds, kcal, minor currency units). Convert at the display boundary from `profiles.unit_system`. Never store a converted value. | High if violated |
| A5 | When does "today" end? | Timezone is **Australia/Melbourne**. User-configurable `day_start_offset_minutes` (default 0, common value 240 = 4am) so a 01:30 gym session counts to the previous day. Sleep sessions are always assigned to the **wake** date. | Medium |
| A6 | Health data source | Manual entry only in MVP. HealthKit/Health Connect are Phase 16 behind the integration interface. No medical claims anywhere, no diagnosis, no "healthy range" language. | Low |
| A7 | Auth providers | Email/password + magic link in MVP. Google OAuth on web. Apple Sign-In deferred until a paid Apple Developer account exists (it is mandatory for App Store submission if any third-party OAuth ships, so this is coupled to release, not to development). | Low |
| A8 | Where does web deploy? | Expo Router `output: 'single'` (client-rendered SPA) — the entire app is behind auth, so SSR buys nothing and costs a lot of React-Native-Web friction. Static hosting on EAS Hosting or Vercel. | Medium |
| A9 | AI model + budget | Claude via a Supabase Edge Function, `claude-sonnet-5` default with `claude-opus-5` for deep monthly reviews. Tool-use against typed analytics accessors only. Rate-limited per user. | Low |
| A10 | Test bar | 100% branch coverage on `src/analytics` and `src/lib` (money, dates, units, percentages, projections, statistics — all of it pure). Component tests only for entry forms and empty/error states. No E2E in MVP. | Low |

### Blocking questions — resolved

1. **Design direction** → dashboard-heavy, **both light and dark themes** as first-class citizens, **tech
   blue** rather than indigo/violet. Light mode consequently moves *into* the MVP (Phase 4) rather than
   trailing it, and every chart colour now needs a validated value in both themes. See
   [06](06-design-system.md).
2. **Supabase** → **local first** (`supabase start`). All migrations, RLS and pgTAP tests run against a
   local Postgres; a cloud project can be linked later with no rework.
3. **Defaults** → **AUD**, **Australia/Melbourne**, **metric**. These are per-user profile columns, so they
   affect seeds, fixtures and onboarding defaults only.

Nothing is currently blocking.

---

## 4. Explicit non-requirements

Stated so they do not creep in: no social features, no sharing, no leaderboards, no gamification beyond
streaks, no coaching persona, no medical or diagnostic output, no financial advice, no ads, no telemetry
on personal data content.
