# Life Ledger — Design Documentation

> Foundation documents. No application code exists yet; these define what gets built and why.

## Reading order

| # | Document | Answers |
|---|---|---|
| 01 | [Requirements Analysis](01-requirements-analysis.md) | What is ambiguous, what is risky, what has been decided and on what default |
| 02 | [Architecture](02-architecture.md) | System shape, Expo universal strategy, web/native code sharing, folder structure |
| 03 | [Data Model](03-data-model.md) | PostgreSQL schema, extensibility model, time/money/units handling, RLS |
| 04 | [Analytics Engine](04-analytics-engine.md) | How every statistic is computed, where it runs, how correlations are made honest |
| 05 | [Projections Engine](05-projections-engine.md) | Projection methods, confidence, and the rules against overclaiming |
| 06 | [Design System](06-design-system.md) | Dark-first token system, chart language, density rules, platform constraints |
| 07 | [Scope & Roadmap](07-scope-and-roadmap.md) | MVP, explicit non-goals, phased implementation plan with exit criteria |
| 08 | [Risks](08-risks-security-scalability.md) | Scalability limits, security model, dependencies to avoid |
| 09 | [Engineering Conventions](09-engineering-conventions.md) | How `CLAUDE.md`'s standards map onto this stack, and the simplification pass |

## The one-paragraph version

Life Ledger is a single Expo/React Native/TypeScript codebase running on iOS, Android and web,
backed by Supabase/PostgreSQL. It uses a **rich write model, uniform read model**: each life
domain gets properly normalised tables tuned for how that domain is actually entered, and every
one of them projects into a single narrow time-series table (`measurements`) plus an incrementally
maintained daily rollup table. The analytics layer therefore only ever reads one shape, which
means adding a new tracking category requires zero changes to statistics, goals, correlations or
projections. All formulas live in one dependency-free TypeScript package that is unit-tested and
runs identically on device, on web and inside Edge Functions. AI sits strictly on top of that
layer and is never allowed to compute or invent a number.
