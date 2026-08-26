# 05 — Projections Engine

A projection is a statement about a future the user has not lived yet. The engine's primary job is to be
useful; its second and non-negotiable job is to never sound more certain than it is.

---

## 1. Uniform contract

Every method implements the same interface, which is what makes projections composable and testable:

```ts
interface ProjectionInput {
  readonly series: Series;              // gap-aware, from the analytics core
  readonly asOf: string;                // injected clock — never Date.now()
  readonly horizonDates: readonly string[];
  readonly options?: Record<string, number | string | boolean>;
}

interface ProjectionPoint {
  readonly date: string;
  readonly value: number;
  readonly lower: number | null;        // null when the method cannot honestly bound
  readonly upper: number | null;
}

type Confidence = 'insufficient' | 'low' | 'moderate' | 'high';

interface ProjectionResult {
  readonly method: ProjectionMethod;
  readonly window: { start: string; end: string; n: number; coverage: number };
  readonly params: Readonly<Record<string, number>>;   // slope, r2, residualSe, rate…
  readonly points: readonly ProjectionPoint[];
  readonly confidence: Confidence;
  readonly caveats: readonly string[];
  readonly basisLabel: string;          // "Based on your last 90 days (67 logged)"
  readonly generatedAt: string;
}

type ProjectionOutcome =
  | { ok: true; result: ProjectionResult }
  | { ok: false; reason: 'insufficient_data' | 'no_trend' | 'unstable'; needed: string };
```

`ProjectionOutcome` being a discriminated union is the design's backbone: **the engine can refuse.** A
component cannot render a number the engine declined to produce, because there is no number in that branch
of the type. This is a compile-time guarantee against the app's worst failure mode.

---

## 2. Methods

| Method | Model | Uncertainty band | Correct for |
|---|---|---|---|
| `linear` | OLS over window | prediction interval from residual SE and leverage | work hours, study hours, steady accumulation |
| `ewma` | exponentially weighted rate, α from half-life | band from weighted residual spread | recent-behaviour-weighted rates |
| `rate` | mean units/day over window × days remaining | band from the SD of daily rates | goal completion |
| `compound` | `FV = P(1+r)^n + PMT · annuity` | scenario band, not a statistical interval | net worth, investments |
| `saturating` | bounded/logarithmic growth toward an asymptote | wide by construction | language proficiency, strength gain |
| `seasonal_naive` | last period's shape × trend | residual spread vs the seasonal baseline | metrics with strong weekly rhythm |

### Why `saturating` exists

Linear extrapolation of language study hours to a CEFR level, or of training volume to a 1RM, produces a
number that is motivating and wrong — both curves have severe diminishing returns. The saturating model
uses published guideline hour bands (e.g. the FSI-style ranges for CEFR levels) as *reference thresholds*,
not as a formula, and always renders a **range of dates**, never a single date, with the caveat that study
quality, prior languages and method dominate the estimate. This is the one place the app would most easily
lie, so it is the place with the most conservative model.

### Why `compound` bands are scenarios, not intervals

Financial projection uncertainty is dominated by market return, which is not estimable from the user's own
data. So the finance projection shows three explicitly-labelled scenarios (conservative / expected /
optimistic real return, user-adjustable, defaulting to conservative) rather than a statistical confidence
interval that would imply a rigour it does not have. Nominal and inflation-adjusted values are both shown,
because a 10-year nominal projection without a real-terms figure is misleading by omission.

---

## 3. Confidence

Not a vibe — a deterministic function of four inputs, tested:

| Input | Contribution |
|---|---|
| `n` — observations in window | below the method's minimum ⇒ `insufficient`, full stop |
| `coverage` — logged ÷ elapsed | < 0.4 caps confidence at `low` |
| fit quality — R², or CV of the rate | weak fit caps at `low`; strong fit permits `high` |
| recency — days since last observation | > 14 days caps at `low`, and adds a staleness caveat |
| horizon ratio — projected span ÷ observed span | > 1.0 caps at `moderate`; > 2.0 caps at `low` |

That last row matters most: projecting five years from ninety days of data is the request the UI will
receive most often, and it must not be answered confidently. The horizon-ratio rule means a 10-year net
worth projection from one year of data is *always* labelled low confidence, regardless of how tidy the fit.

Minimum observations by method: `linear` 14, `ewma` 14, `rate` 21, `compound` 3 monthly periods,
`saturating` 30, `seasonal_naive` 3 full periods.

---

## 4. Goal projections

For an active goal, the engine computes:

- **current value** — per the goal's `kind` and `window_kind`
- **progress ratio** — `(current − baseline) / (target − baseline)`, clamped, sign-aware for `reduction`
- **current rate** — units/day achieved since `start_date`, from observed days
- **required rate** — units/day needed from today to hit `target` by `deadline`
- **pace ratio** — `current_rate / required_rate`, which drives the status band
- **projected completion date** — `rate` method; `null` when the rate is ≤ 0 or the interval is unbounded

Status bands: `ahead` ≥ 1.10 · `on_track` 0.95–1.10 · `behind` 0.75–0.95 · `at_risk` < 0.75 · `achieved`.
Bands are metric-direction-aware, so a `reduction` goal inverts correctly.

A daily `goal_snapshots` row makes the *history* of these values queryable, which is what powers the
"progress vs required pace" chart — the single most motivating view in the product, and one that cannot be
reconstructed after the fact from the goal row alone.

---

## 5. Presentation rules

Enforced in a shared `<ProjectionCard>` / `<ProjectionChart>` rather than left to whoever writes the copy:

- Always lead with the basis: **"Based on your last 90 days (67 logged)…"**
- Always hedge the verb: *projected*, *on current pace*, *estimated* — never *will*, never *you'll reach*.
- Always render the uncertainty band when one exists; a bare line implies precision the model lacks.
- Dates are rendered as **ranges or months** ("around March 2027"), never as a specific day, unless
  confidence is `high` and the horizon ratio is < 0.5.
- `confidence` is visible on the card, not buried in a tooltip.
- `caveats[]` renders as visible text, not as a hover.
- The `insufficient_data` branch renders a **useful** empty state — "12 more logged days and this becomes
  available" — which converts a dead end into a reason to keep tracking.
- Projections are tagged `provenance: 'projection'` and are visually distinct from measured data
  everywhere: dashed stroke, reduced opacity, and a "projected" marker at the boundary between observed and
  projected on every chart.

---

## 6. Computation and storage

**Computed on demand, not stored.** A regression over 365 rollup rows takes microseconds; the result is
memoised in the TanStack Query cache for the session and recomputed when the underlying rollups invalidate.
No projection table, no cache-key bookkeeping, no scheduled job in the MVP.

That changes in **Phase 14**, when projection *history* becomes a feature: "my projected net worth moved up
$4k this month" is only answerable if past projections were kept. At that point projections are persisted
with an `inputs_fingerprint` (method + window + hash of the input points), recomputed only on fingerprint
change, and a change in projected outcome becomes an insight in its own right. The engine's interface does
not change — only what the caller does with the result.

---

## 7. Tests

Every method has: golden fixtures with independently hand-computed expected values; a perfect-fit case
(R² = 1, residual SE = 0, band collapses to the line); a pure-noise case (must return `no_trend`, not a
slope); boundary cases at each minimum-`n`; a monotonic-confidence test (adding good data never lowers
confidence, adding a long gap never raises it); and determinism (same inputs, same output, no clock
leakage — the injected `asOf` is what makes this testable at all).

Financial cases are checked against closed-form future-value arithmetic in integer minor units, including
the classic traps: contributions at period start vs end, a zero growth rate (the annuity formula divides by
`r`), and negative growth.
