# Life Ledger

Turn your life into data.

A universal personal analytics platform — one Expo/TypeScript codebase running on **iOS, Android and web** —
that collects structured data across work, finance, fitness, nutrition, learning, languages, sleep and
wellbeing, and turns it into statistics, trends, historical comparisons, goals, projections and correlations.

Closer to a personal Bloomberg terminal than a habit tracker. The data gets more valuable the longer you
use it, so history is a first-class concern everywhere.

## Status

**All eighteen phases built.** Running on iOS and web from one codebase, reading real analytics
out of PostgreSQL. Design is specified in [`docs/`](docs/README.md).

- Eight screens — dashboard, statistics, track, finance, goals, insights, ask, settings — plus a component gallery
- Track is a hub: quick add, work sessions against a project, workouts with
  sets and estimated 1RM, meals with computed macros, language study by skill
- In-house chart kit on `react-native-svg` + d3 — one implementation, three platforms
- Pure-TypeScript analytics core: 263 unit tests, including property-based ones
- Twenty-four migrations, RLS forced on every table, 36 pgTAP tests with structural
  guards that fail the build if a new table lacks a policy
- Email/password + magic-link auth with route protection
- Logging writes to a normalised domain table; triggers project it into the
  measurement spine and rebuild the affected rollups
- Nightly Edge Function computes cross-domain correlations with FDR control
- AI analyst reaches data only through typed accessors, and any figure it states
  is checked against the evidence before the answer is shown

- Recurring transactions, live FX rates, on-device reminders, and four
  integrations: CSV and GitHub work today; Strava needs an app registration and
  Apple Health needs a development build, and each says so

Still deferred: Health Connect (Android), and a hosted deployment.
See [07 Scope & Roadmap](docs/07-scope-and-roadmap.md#5-what-changed-during-the-build).

## Running it locally

See **[SETUP.md](SETUP.md)** for the full walkthrough. The short version:

```bash
npm install && cp .env.example .env
npm run db:start        # prints the keys to put in .env
npm run db:seed         # optional: 18 months of sample history
npm run web
```

Sign in with `demo@lifeledger.dev` / `demo-password-1234` if you seeded the sample data.

`npm run verify` runs typecheck, lint, tests, the dependency check, and the edge-copy freshness check.

The Ask screen needs an Anthropic key:

```bash
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
```

Without one it reports itself unconfigured rather than failing oddly. `{"dry_run": true}` on the
`ai-analyst` function exercises every tool accessor without calling a model.

## Stack

Expo · React Native · React Native Web · Expo Router · TypeScript (strict) · NativeWind ·
Supabase (Postgres + Auth + Edge Functions) · TanStack Query · Zustand · Zod · React Hook Form · date-fns ·
an in-house chart kit on `react-native-svg` + d3 scales

Tech-blue design language with **light and dark themes as co-equal first-class citizens**.

## Documentation

Start with [`docs/README.md`](docs/README.md).

| Document | Covers |
|---|---|
| [01 Requirements Analysis](docs/01-requirements-analysis.md) | Ambiguities, architectural risks, decisions and defaults |
| [02 Architecture](docs/02-architecture.md) | System shape, Expo universal strategy, code sharing, folder structure |
| [03 Data Model](docs/03-data-model.md) | PostgreSQL schema, extensibility, time/money/units, RLS |
| [04 Analytics Engine](docs/04-analytics-engine.md) | How every statistic is computed |
| [05 Projections Engine](docs/05-projections-engine.md) | Projection methods, confidence, honesty rules |
| [06 Design System](docs/06-design-system.md) | Dark-first tokens, chart language, layout |
| [07 Scope & Roadmap](docs/07-scope-and-roadmap.md) | MVP, non-goals, phased plan |
| [08 Risks](docs/08-risks-security-scalability.md) | Scalability, security, dependencies to avoid |

## Principles

1. **Rich write model, uniform read model.** Domains are properly normalised; all of them project into one
   time-series spine, so analytics never needs to know a new category exists.
2. **Deterministic first.** Every number comes from tested, pure TypeScript. AI narrates; it never computes.
3. **Honest by construction.** Correlation is never presented as cause, projections are never presented as
   certainty, sample sizes are always shown, and the engine is allowed to refuse.
4. **One codebase.** ~85–90% shared between web and native; divergence only where it genuinely improves the
   experience.
5. **Your data is yours.** Row Level Security on every table, enforced by the database and verified in CI.

## Defaults

AUD · Australia/Melbourne · metric · local Supabase for development. All are per-user profile settings,
not storage formats — see [03 §4](docs/03-data-model.md#4-identity-and-settings).
