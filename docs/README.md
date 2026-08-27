# Life Ledger — Documentation

## Start here

**[00 — What It Does](00-what-it-does.md)** is the product reference: every
screen, every metric, every calculation, and the rules the analytics refuse to
break. If you read one document, read that one.

**[../SETUP.md](../SETUP.md)** is how to run it.

## The rest

The numbered documents below are the design record. They were written before
implementation and have been corrected where the build proved them wrong —
those corrections are the interesting part, and each is called out in place.

| # | Document | Answers |
|---|---|---|
| 00 | [What It Does](00-what-it-does.md) | The built product: screens, metrics, calculations, guarantees |
| 01 | [Requirements Analysis](01-requirements-analysis.md) | The ambiguities and architectural risks, and what was decided about each |
| 02 | [Architecture](02-architecture.md) | System shape, universal Expo strategy, code sharing, folder structure |
| 03 | [Data Model](03-data-model.md) | PostgreSQL schema, the extensibility mechanism, time/money/units, RLS |
| 04 | [Analytics Engine](04-analytics-engine.md) | How every statistic is computed, and how correlations are kept honest |
| 05 | [Projections Engine](05-projections-engine.md) | Projection methods, confidence, and the rules against overclaiming |
| 06 | [Design System](06-design-system.md) | Tokens for both themes, chart language, layout, accessibility |
| 07 | [Scope & Roadmap](07-scope-and-roadmap.md) | What was planned, what shipped, and how they differed |
| 08 | [Risks](08-risks-security-scalability.md) | Scalability limits, the security model, dependencies avoided |
| 09 | [Engineering Conventions](09-engineering-conventions.md) | How `CLAUDE.md`'s standards map onto this stack |

## The idea in one paragraph

**Rich write model, uniform read model.** Each life domain gets properly
normalised tables tuned to how that domain is actually entered — a workout has
exercises, which have sets, which have reps and load. Every one of them
projects into a single narrow time-series table, plus an incrementally
maintained daily rollup. The analytics layer therefore only ever reads one
shape, which is why adding a tracking category requires no changes to
statistics, goals, correlations or projections. All formulas live in one
dependency-free TypeScript package that is unit-tested and runs identically on
device, on the web, and inside Edge Functions. AI sits strictly on top and is
never allowed to compute or invent a number.

## What the build changed

The design held up better than it had any right to, but six things were wrong
and are corrected in place:

1. **Materialised views were the wrong tool.** `REFRESH MATERIALIZED VIEW` is
   whole-relation and cannot refresh one user's slice. Replaced with
   incrementally maintained rollup tables. — [03](03-data-model.md#rollups-instead-of-materialised-views)
2. **Partial unique indexes cannot be `ON CONFLICT` targets.** This broke both
   CSV import and the GitHub sync silently. — [03](03-data-model.md#8-the-read-spine)
3. **PostgREST truncates at `max_rows` and returns success.** The dashboard
   showed a confident `0s` for hours worked. — [08](08-risks-security-scalability.md#1-scalability)
4. **Hermes ships a reduced `Intl`.** Number formatting silently differed
   between web and device. — [09](09-engineering-conventions.md#2-simplification-pass)
5. **Mixing grains is the most common way to produce a wrong number**, and it
   happened three times during the build — in comparisons, in an insight rule,
   and in the AI accessors. — [04](04-analytics-engine.md#4-comparisons)
6. **Several designs were over-engineered** and were cut before they shipped.
   — [09](09-engineering-conventions.md#2-simplification-pass)
