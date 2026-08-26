# 04 — Analytics Engine

Everything in `src/analytics` is pure TypeScript: no `react-native`, no `@supabase/supabase-js`, no I/O,
no `Date.now()` (the clock is injected). That is what makes it testable to 100% branch coverage, runnable
inside an Edge Function, and correct offline.

---

## 1. Shape of the pipeline

```
daily_metric_rollups rows
      │
      ▼
 [ normalise ]   apply the metric's missing-data policy → a dense, gap-aware series
      │
      ▼
 [ bucket ]      day → week / month / quarter / year, using period_aggregation
      │
      ├──► descriptive      total, mean, median, min, max, sd, n, coverage
      ├──► rolling          7/28/90-day moving average, EWMA
      ├──► compare          vs previous period · vs all-time mean · vs best · vs goal
      ├──► streaks          current, longest, this-period
      ├──► trend            OLS slope + R² over the window
      ├──► distribution     histogram, quartiles, day-of-week profile
      └──► correlate        paired series → Pearson/Spearman with n, p, q
```

Every function takes `(series, options)` and returns a plain serialisable object. No class hierarchies, no
inheritance, no "AnalyticsService" god object.

---

## 2. The core series type

```ts
type Grain = 'day' | 'week' | 'month' | 'quarter' | 'year';

interface Point {
  readonly date: string;          // ISO local date — the bucket start
  readonly value: number | null;  // null is a real, meaningful gap
  readonly n: number;             // observations behind this bucket
}

interface Series {
  readonly metric: MetricDefinition;
  readonly grain: Grain;
  readonly points: readonly Point[];
  readonly coverage: number;      // logged buckets ÷ elapsed buckets, 0–1
}
```

`value: number | null` rather than `number` is deliberate. Once gaps are silently zero-filled the damage is
unrecoverable: a month with six unlogged nights reports a false average and a false correlation. The
missing-data policy from [03 §14](03-data-model.md#15-missing-data--an-explicit-policy-not-an-accident) is
applied once, at `normalise`, and `coverage` travels with the series so every downstream display can state
its denominator.

---

## 3. Descriptive statistics

`total · mean · median · min · max · stdDev · variance · p25/p75 · n · coverage`

Rules that are tested, not assumed:

- Aggregation respects `period_aggregation` — a month of body weights is averaged, a month of work hours is
  summed. Getting this wrong generically is the single most likely source of a nonsense number.
- Money aggregates in integer minor units and only converts for display.
- Means over gapped series divide by observed buckets, and the result carries `n` so the UI can show it.
- **Consistency** is reported as *coverage* (days logged ÷ days elapsed) and separately as *regularity*
  (coefficient of variation of the value). "Work consistency" conflates these; we show both, labelled.

### Domain formulas (`src/analytics/domain/`)

Each is a small pure function with its own test file.

| Domain | Computed |
|---|---|
| Work | effective hourly rate (accrued income ÷ total hours), income per billable hour, billable %, deep-work %, meeting load %, average day length, overtime vs a configured baseline, sessions/day |
| Finance | net worth (Σ latest balance per account), savings rate ((income − expenses) ÷ income), monthly burn, category deltas, income/expense growth (CAGR and MoM), debt payoff rate, contribution rate |
| Nutrition | macro ratios by energy (4/4/9 kcal per g), adherence to targets, protein per kg body weight, weekly means, target-band days |
| Fitness | training volume (Σ reps × load, warm-ups excluded), volume by muscle group, session frequency, estimated 1RM (Epley and Brzycki, both shown when they disagree by >2.5%), progression slope per exercise, PR detection (true PR vs rep-max PR, distinguished) |
| Learning | hours/day and /week, subject allocation %, pages/hour, session-length distribution, cumulative hours |
| Languages | hours by skill, cumulative hours vs CEFR guideline bands, vocabulary growth rate, active-days ratio |
| Sleep | mean duration, sleep debt vs target (cumulative, with a bounded look-back window — debt does not accrue forever), midpoint variability as the consistency measure, weekday/weekend split |
| Wellbeing | means and trends for 1–10 scores, day-of-week profile. Descriptive only; no thresholds, no interpretation, no medical framing. |

---

## 4. Comparisons

Four comparison bases, all available for every metric at every grain:

| Basis | Definition | Guard |
|---|---|---|
| Previous period | same length immediately prior | flagged if the prior period's coverage < 50% |
| All-time average | mean of all completed periods of that grain | needs ≥ 3 completed periods |
| Personal best | max (or min for `lower_better`) completed period | needs ≥ 3 completed periods |
| Goal | the active goal's required pace | only if a goal exists |

The **partial-period problem** is handled explicitly: comparing a month that is 9 days old against a
complete previous month is meaningless. Comparisons default to **like-for-like** — day 1–9 of this month vs
day 1–9 of last month — and the UI labels it as such. A whole-period comparison is available but must be
chosen.

Deltas report absolute change, percentage change, and direction interpreted through the metric's
`direction` field, so "expenses down 12%" renders as positive and "deep work down 12%" as negative. Percent
change against a zero or near-zero base returns `null` with a reason rather than `Infinity`.

---

## 5. Trends

OLS on the bucketed series (`src/analytics/stats/regression.ts`), returning `slope`, `intercept`, `r2`,
`residualStdError`, `n`, and the slope's standard error and confidence interval.

A trend is only *described* as a trend when the slope is significantly different from zero at the chosen
level **and** n ≥ 8 buckets. Otherwise the UI says "no clear trend", which is the honest reading of noisy
short data and is a far better default than an arrow pointing confidently at nothing.

Rolling averages (7/28/90-day) and EWMA are provided alongside; the dashboard prefers the 7-day rolling
line to the raw daily series for anything noisy, with the raw points shown faintly behind it.

---

## 6. Correlation, honestly

This is where a life-tracking app most easily becomes a machine for generating superstition.

**Method.** Pearson (linear) and Spearman (monotonic) are computed together; when they disagree materially
the relationship is non-linear and Spearman is shown. Only buckets where **both** metrics have a real value
are paired — gaps are dropped pairwise, never zero-filled, and the surviving `n` is what is reported.

**Lags.** Lag ∈ {0, +1, +2} days, because the interesting questions are directional ("last night's sleep
against today's focus"). Lag is displayed in words, and a lagged correlation still says nothing about cause.

**Gates.** Nothing is shown below **n ≥ 20** paired buckets. Nothing is called *notable* below **n ≥ 30**,
|r| ≥ 0.3, and q < 0.05.

**Multiple comparisons.** With ~40 correlatable metrics there are ~800 ordered pairs × 3 lags ≈ 2,400 tests.
At α = 0.05, ~120 false positives are the *expected* result of testing them all. Benjamini–Hochberg FDR
control is applied across the whole family tested in a run, and the adjusted `q_value` — not the raw
p-value — is what gates display. This is the difference between an analytics product and a horoscope.

**Presentation rules, enforced in the component, not left to copywriting:**

- The word "causes" never appears. Neither does "because", "leads to", or "improves".
- Every correlation card shows `n`, the window, `r`, and a plain-language strength band.
- Every correlation card carries a persistent "association, not cause" affordance — not a dismissible
  tooltip.
- A scatter plot with the fit line is always one tap away, because a scatter makes an outlier-driven
  correlation obvious in a way that `r = 0.62` never will.
- Correlations the user has enough data for are shown; ones they do not are shown as
  "needs 12 more logged days", which is useful and also nudges toward tracking.

**Scheduling.** The full matrix runs in the `compute-correlations` Edge Function nightly (pg_cron), capped
per user, writing to `correlation_results`. The client never computes the matrix; it only reads the cache
and may compute a single ad-hoc pair on demand.

---

## 7. Streaks

`current`, `longest`, `thisPeriod`, plus the date ranges. A streak needs a definition of "a day that
counts", which is per metric: a threshold (`≥ 30 min study`), any entry at all, or a target band. Rest days
can be declared non-breaking for fitness metrics, because a streak that punishes a planned rest day is
actively harmful advice. Timezone-safe by construction, since streaks run on `local_date`.

---

## 8. Insights (deterministic tier)

Before any AI is involved, a rule engine emits `insights` rows with provenance `derived`, `trend`,
`correlation`, `projection` or `goal`. Examples: a period-over-period change exceeding 2 standard
deviations; a goal's pace crossing from on-track to behind; a new personal record; a coverage collapse
("you logged sleep 4 of the last 14 days"); a projection materially changing.

Each carries the exact `supporting` numbers. The AI layer's job is then to *select and narrate* these, not
to discover them — which is what makes fabrication structurally impossible rather than merely discouraged.

---

## 9. Testing

`src/analytics` requires 100% branch coverage. Beyond example-based tests:

- **Property-based tests** (fast-check) for the invariants: sum of buckets equals total; a series shifted by
  a constant leaves correlation unchanged; scaling by a positive constant leaves Pearson r unchanged;
  reversing a series negates the OLS slope; money allocation always sums exactly to the original.
- **Golden fixtures** — hand-computed reference values for regression, correlation, percentiles, EWMA and
  compound growth, checked against known-good results rather than against our own implementation.
- **Edge cases as first-class tests**: empty series, single point, all-null, all-identical values (r is
  undefined, not 0), zero denominators, negative values in ratio contexts, leap days, DST transitions
  (23- and 25-hour days), week boundaries under both Monday and Sunday start, year boundaries in ISO weeks.
