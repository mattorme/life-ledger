# 09 — Engineering Conventions

This document reconciles the project standards in `CLAUDE.md` with the architecture in
[02](02-architecture.md). Where the two assume different shapes, the mapping is stated explicitly rather
than left to interpretation.

---

## 1. The one real structural mismatch

`CLAUDE.md` specifies a conventional server:

> routes/controllers · services/business logic · database/models · utilities/helpers
> Business logic should not live directly inside route handlers.

**This project has no custom backend server.** The client talks to Supabase (PostgREST + RLS) directly, with
a small number of Edge Functions for work that cannot run on a client. That is a deliberate choice — a
bespoke API server in front of Supabase would duplicate the authorisation model, add a deployment target,
and violate the DRY and simplicity principles it was meant to serve.

The intent behind the rule still holds, so the layers exist; they are just distributed differently:

| `CLAUDE.md` layer | Here | Rule |
|---|---|---|
| routes / controllers | `app/**` route files · Postgres RPC functions · Edge Function handlers | Thin. Parse input, call one service, render or return. No calculations, no queries. |
| services / business logic | `src/services/api/**` (data access) · `src/analytics/**` (domain logic) · `src/features/*/api.ts` | All business logic. Pure where possible. |
| database / models | `supabase/migrations/**` · `src/types/database.generated.ts` | Schema is the model. Types are generated, never hand-written. |
| utilities / helpers | `src/lib/**` | Pure, dependency-light, individually tested. |

**Enforced, not merely intended.** ESLint `no-restricted-imports` bans `@supabase/*` outside
`src/services/**`, bans `react-native` inside `src/analytics/**`, and bans reaching into another feature's
internals. A route file that queries the database fails lint, which is the mechanical version of "business
logic should not live in route handlers".

### Where the API rules do apply

`CLAUDE.md`'s API rules govern the code we actually author over HTTP — the Edge Functions:

- One response envelope: `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.
- Correct status codes: 400 validation · 401 unauthenticated · 403 authorised-but-forbidden ·
  404 · 429 rate-limited · 500 unexpected.
- Every request body validated with the **same Zod schema the client uses** — shared, not re-declared.
- User-facing messages only; see §3.

PostgREST handles status codes for direct table access, and RLS is the authorisation check — an
unauthorised read returns an empty set rather than someone else's data.

---

## 2. Simplification pass

`CLAUDE.md` opens with *simplicity*, *avoid overengineering*, and *practical, MVP-friendly*. Re-reading the
design against that produced real cuts, not cosmetic ones. Each is applied in the docs.

| Was | Now | Why |
|---|---|---|
| `Result<T, AppError>` returned from every service | Services **throw** a typed `AppError`; TanStack Query catches it | Query already models `error` state. A Result type on top means unwrapping twice at every call site — ceremony with no added safety. |
| Six projection methods in the engine | **Three** in MVP (`linear`, `rate`, `compound`). `ewma` and `saturating` arrive with the domains that need them; `seasonal_naive` is dropped until something asks for it | The other three serve post-MVP domains. The interface stays open, so adding one is a file. |
| `sync_mutations` table for server-side dedupe | **Removed** | Client-generated UUID primary keys plus upsert already make replays idempotent. A second mechanism for the same guarantee is duplication. |
| Generic `audit_log` trigger on every user table | Audit on **`transactions`, `goals` and edited `measurements`** only | Auditability was required for corrections to money and commitments. Doubling write volume across every table to log a changed workout note is cost without a reader. Extending it later is one line per table. |
| `projections` table with `inputs_fingerprint` caching | **Computed on demand**, and still is | A regression over 365 rollup rows takes microseconds. Persisting it is a cache for a problem we do not have. It becomes worth building only when projection *history* is itself a feature — see [05 §6](05-projections-engine.md#6-computation-and-storage). |
| Nightly cron writing `goal_snapshots` | Snapshot written **on goal view and on goal mutation**, idempotent per `(goal, date)` | Removes pg_cron from the MVP entirely. Same data, no scheduler. |
| LTTB downsampling in the chart kit | Bucketing first, LTTB later | Bucketing carried the first release; LTTB landed once a chart had years of data behind it. Its test shows why it was worth doing: a lone spike survives LTTB and is dropped by the stride sampling it replaced. |
| `Cmd+K` command palette early | Deferred, then built | A power feature over a statistics workspace that did not exist yet. Its fuzzy matcher is extracted and tested separately, so 'dpwk finds Deep work' is a test rather than a hope. |

**Kept despite looking heavy**, because each earns its place:

- **The in-house chart kit.** Not a preference — no library satisfies universal + dense + bespoke together.
  See [R3](01-requirements-analysis.md#r3--charting-is-the-weakest-link-in-universal).
- **The `measurements` spine and rollup triggers.** This is the *simplicity* mechanism, not a complication:
  it is what stops every new domain from needing its own analytics code.
- **FDR control on correlations.** Roughly forty lines. Without it the feature is a random-noise generator,
  which is worse than not shipping it.
- **Property-based tests on the analytics core.** Cheap, and the highest-value tests in a numbers product.
- **`ProjectionOutcome` as a discriminated union.** Free at runtime, and it makes "render a number the
  engine refused to produce" a compile error instead of a code review.
- **Two test runners.** Vitest for pure logic, jest-expo for components. The analytics suite is the one
  developers run constantly; keeping it out of the React Native transform pipeline is worth the second
  config, and the boundary (`src/analytics` and `src/lib` import nothing from React Native) is already
  enforced by lint.

---

## 3. Error handling

`CLAUDE.md`: *never return internal errors directly to users*; *add reasonable error handling and logging*.

```ts
class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,   // 'validation' | 'not_found' | 'forbidden' | 'conflict'
                                   // | 'offline' | 'rate_limited' | 'unexpected'
    readonly userMessage: string,  // safe to display, always
    readonly cause?: unknown,      // logged, never rendered
  ) { super(userMessage); }
}
```

- Postgres errors are **mapped, never forwarded**. A `23505` unique violation becomes "You've already
  logged that." A constraint name, a table name, a SQL fragment or a stack trace never reaches the UI.
- The original error goes to the logger with the error code and a correlation id; the user sees the
  `userMessage` and, where a correlation id exists, that id.
- Every query hook renders three states explicitly: `loading`, `empty`, `error` — the last with a retry.
  An unhandled error state is a failed review.
- An `ErrorBoundary` per route group catches render failures so one broken panel cannot blank the dashboard.
- **Logs never contain personal data.** Metric values, notes, food names, amounts and project names are all
  personal data here. Log the error code, the operation and the correlation id — not the payload.

---

## 4. Secrets and environment

`CLAUDE.md`: *never hardcode secrets*; *use environment variables*.

The Expo-specific trap that rule implies, stated concretely:

- **Anything prefixed `EXPO_PUBLIC_` is inlined into the client bundle** on all three platforms. It is
  public. Only two values may carry that prefix: `EXPO_PUBLIC_SUPABASE_URL` and
  `EXPO_PUBLIC_SUPABASE_ANON_KEY`. The anon key is safe to publish *only because* RLS is correct — which is
  why [08 §2.1](08-risks-security-scalability.md#21-tenancy) is enforced in CI rather than trusted.
- Everything else — `service_role`, the Anthropic key, integration client secrets — lives in Edge Function
  secrets or Supabase Vault, and is never read from client code.
- `env.ts` parses `process.env` through a Zod schema at startup and fails loudly on a missing or malformed
  value, rather than producing `undefined` at the first network call.
- `.env*` is git-ignored; `.env.example` is committed with keys and no values.
- A CI check greps the built web bundle for anything resembling a service key or a private token.

**Passwords are never handled by this application.** Supabase Auth owns hashing, storage, reset and
rotation. There is no password field in our schema and no password ever reaches our code — which satisfies
`CLAUDE.md`'s bcrypt rule by removing the responsibility rather than implementing it.

---

## 5. Multi-user ownership

`CLAUDE.md`: *design for multi-user ownership; never assume a single-user environment; all user-owned
resources must include ownership validation.*

Fully aligned, and it is the strongest guarantee in the design:

- Every user-owned table has a non-nullable `user_id` referencing `profiles(id)` with `on delete cascade`.
- RLS is **enabled and forced** on every table in `public`, with per-operation policies. Insert policies
  prevent writing someone else's `user_id`; update policies prevent reassigning it.
- Authorisation lives in the database, not the client. Frontend filtering is a UX convenience with no
  security role.
- CI fails if any `public` table lacks RLS or has zero policies, and pgTAP proves cross-user reads and
  writes are impossible for every table.

Where the product is *designed* for one person's own data (no sharing, no teams), that is a **product**
decision. Nothing in the schema, the policies or the queries assumes a single user.

---

## 6. Code standards

Concrete thresholds, so "avoid massive files" is reviewable rather than a matter of taste:

| Rule | Threshold | Enforcement |
|---|---|---|
| File length | ~200 lines soft, 300 hard | ESLint `max-lines`, warn then error |
| Component length | ~150 lines | `max-lines-per-function` on `.tsx` |
| Function length | ~40 lines | `max-lines-per-function` |
| Cyclomatic complexity | 10 | `complexity` |
| Nesting depth | 4 | `max-depth`, plus `max-depth` on JSX via lint |
| Parameters | 4, then an options object | `max-params` |

- **Naming:** `camelCase` values, `PascalCase` types and components, `SCREAMING_SNAKE` constants,
  `snake_case` in SQL and in database column names (the generated types bridge the two).
- **Comments explain *why*, never *what*.** A comment restating the code is deleted in review. Non-obvious
  choices — a statistical convention, a platform workaround, a deliberate deviation — get a comment with a
  link to the doc section that justifies them.
- **DRY, with judgement.** Duplication is extracted on the second occurrence if the two are the same
  *concept*, and left alone if they merely look alike. A premature abstraction over two superficially
  similar things is the more expensive mistake, and `CLAUDE.md` warns against both.
- **No dead code, no commented-out code, no `TODO` on a merged branch.** If it is worth doing it is a
  roadmap item; if it is not, it is deleted.
- **UI and logic are separate.** A component receives data and callbacks; it does not fetch, calculate or
  transform. Anything numeric belongs in `src/analytics`, which is where the tests are.

---

## 7. Performance

`CLAUDE.md`: *avoid unnecessary queries; prevent N+1; optimise only where meaningful.*

- **No N+1, by construction.** PostgREST embedded resource selects fetch a parent and its children in one
  request; the dashboard is a single `get_dashboard_snapshot()` RPC rather than a dozen calls. The rule
  applies inside SQL functions too — no row-by-row loops where a set operation exists.
- **Query keys are structural**, so a mutation invalidates exactly the affected subtree rather than the
  whole cache.
- **Optimise on evidence.** [08 §1](08-risks-security-scalability.md#1-scalability) lists eleven scaling
  problems with the point at which each becomes real. None is pre-solved. Partitioning, LTTB and monthly
  rollups are all deliberately deferred until a measurement justifies them.
- The one place we optimise up front is **indexes**, because adding them later requires knowing the query
  patterns we already know now, and a missing index on `(user_id, metric_id, local_date)` is felt on day one.

---

## 8. Working process

`CLAUDE.md`: *understand the architecture, identify debt, propose the cleanest integration, then implement
incrementally* — and *improve nearby code, remove dead code, reduce duplication, preserve behaviour*.

This is why the whole design exists before any code, and why the plan is eighteen phases rather than one
build. Two additions to the per-phase Definition of Done in
[07 §4](07-scope-and-roadmap.md#4-definition-of-done-per-phase), taken directly from these rules:

11. Code touched during the phase is left cleaner than it was found — duplication reduced, dead code
    removed, naming corrected — without unrelated refactors riding along in the same change.
12. Existing behaviour is preserved unless the phase explicitly changes it, and any deliberate behaviour
    change is called out in the commit message.
