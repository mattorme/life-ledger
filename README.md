# Life Ledger

Turn your life into data.

A universal personal analytics platform — one Expo/TypeScript codebase running on **iOS, Android and web** —
that collects structured data across work, finance, fitness, nutrition, learning, languages, sleep and
wellbeing, and turns it into statistics, trends, historical comparisons, goals, projections and correlations.

Closer to a personal Bloomberg terminal than a habit tracker. The data gets more valuable the longer you
use it, so history is a first-class concern everywhere.

## Status

**Design phase.** No application code yet. The foundation is specified in [`docs/`](docs/README.md) and is
awaiting review before implementation begins.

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
