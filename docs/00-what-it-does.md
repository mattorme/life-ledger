# 00 — What Life Ledger Does

A reference for the built application. Everything below exists and runs; where
something is gated on an external dependency, it says so.

---

## In one paragraph

Life Ledger turns the measurable parts of your life into a queryable history.
You log work, training, food, sleep, study, languages and money — by timer, by
quick tap, by structured form, or by importing from GitHub, Apple Health,
Strava or a CSV. It stores those as normalised records, derives a uniform
time-series from them, and computes statistics, trends, comparisons, goals,
projections and cross-domain correlations on top. It runs from one codebase on
iOS, Android and the web.

The distinctive part is not the tracking. It is that the analytics refuse to
overstate: correlations are never described as causes, projections always carry
their basis and uncertainty, and the engine returns "not enough data" rather
than a confident number.

---

## The screens

### Dashboard
Six headline metrics for the month so far, each with a like-for-like comparison
against the same number of elapsed days last month, and a 30-day sparkline.
Below that: deep work as a 7-day rolling average with a 30-day projection,
hours worked by ISO week, a 26-week training heatmap, current and longest
streak, and net-worth scenarios at 1, 3, 5 and 10 years.

Every panel states its sample size and window. A comparison whose base period
was thinly logged says so on the card.

### Statistics
Pick any of the 22 metrics and any period — week, month, quarter, year, all
time. You get the series (7-day smoothed beyond 60 days), a distribution table
(total, mean, median, quartiles, best day), and three comparison bases:
previous period, average period, best period.

All three are measured **like-for-like**: a quarter that is 57 days old is
compared against the first 57 days of each earlier quarter, not against
completed ones.

### Track
Five modes, because five kinds of logging need five shapes of form:

| Mode | What it does |
|---|---|
| **Quick** | Running timers for deep work, billable work, meetings and study; one-tap adds for a workout, sleep, mood and focus |
| **Work** | Sessions attributed to a client and project, flagged billable / deep work / meeting, with the hourly rate snapshotted onto the row |
| **Workout** | Exercise, reps and weight, set by set. Volume and estimated 1RM update as you add |
| **Meal** | Foods with per-100g macros; portions scale them. Energy split by calories, not by mass |
| **Language** | Study time by skill — listening, speaking, reading, writing, vocabulary, grammar |

### Finance
Net worth, month-to-date cashflow and savings rate. Accounts with balance
history, a net-worth chart, recurring rules that materialise into real
transactions, live exchange rates, and compound projections.

Realised money only. Work income is *accrued* and tracked separately — it never
reaches net worth.

### Goals
Five goal kinds. Each shows progress, current pace, required pace, status
(ahead / on track / behind / at risk / achieved), and a projected completion
month. Cumulative goals are judged on pace; average goals on level.

### Insights
Three sections. **What changed** — findings from a deterministic rule engine,
each expandable into the exact numbers behind it. **Direction of travel** —
per-metric trends, shown only where the slope is statistically distinguishable
from flat. **Relationships** — cached correlations, each one tappable into a
scatter plot with its fit line.

### Ask
Natural-language questions answered from your own statistics. The model reaches
your data only through five typed accessors and cannot compute anything itself.
Needs an Anthropic API key; without one it says so.

### Settings
Theme, reminders, integrations, CSV import, sign-out, and a component gallery.

---

## What it tracks

22 system metrics across 8 domains. Each carries the semantics the analytics
engine needs, which is why generic statistics over them stay correct.

| Domain | Metrics |
|---|---|
| **Work** | Hours worked · Billable hours · Deep work · Meetings · Income accrued |
| **Finance** | Net worth |
| **Fitness** | Workouts · Training volume · Body weight · Cardio distance · Cardio time · Active energy |
| **Nutrition** | Calories · Protein |
| **Sleep** | Sleep duration |
| **Learning** | Study · Pushes (from GitHub) |
| **Languages** | Language study · Vocabulary |
| **Wellbeing** | Mood · Focus · Steps |

Three properties on every metric do the work:

- **Daily aggregation** — how to collapse a day. Body weight is `last`; hours are `sum`.
- **Period aggregation** — how to collapse days into a week or month. Body weight is `avg`; hours are `sum`. Without both, a generic engine confidently sums body weights.
- **Missing-data policy** — `zero` (no entry genuinely means none), `carry_forward` (a stock holds its last value), or `gap` (unknown, excluded from averages and correlations).

Adding a domain means: a table, a metric row, one projection trigger, one UI
slice. Statistics, goals, projections and correlations need no changes.

---

## What it computes

**Descriptive** — total, mean, median, min, max, standard deviation, quartiles,
coverage. Averages divide by observed days and carry the denominator.

**Comparisons** — current versus previous, average, best, or goal pace. Deltas
are direction-aware, so "expenses down 12%" reads positive and "deep work down
12%" reads negative.

**Trends** — least squares over weekly buckets. Only called a trend when the
slope is significantly different from zero over at least 8 weeks.

**Streaks** — current and longest, with declared rest days that do not break a run.

**Projections** — linear, rate-based and compound. Each returns its method,
window, sample size, confidence and caveats. Confidence is a deterministic
function of sample size, coverage, fit quality, recency and how far ahead you
are projecting relative to what you have observed.

**Correlations** — Pearson and Spearman across every eligible metric pair at
lags of 0, 1 and 2 days, computed nightly. Gates: at least 20 paired days to
appear, 30 plus |r| ≥ 0.3 plus q < 0.05 to be called notable.

**Domain formulas** — effective hourly rate, billable and deep-work share,
savings rate, macro ratios by energy, training volume, estimated 1RM, personal
records, muscle-group frequency, language skill balance and level horizons.

---

## What it refuses to do

This is the part that took the most care.

**It never calls a correlation a cause.** The words "causes", "improves",
"leads to" do not appear on a correlation card. Every one shows its sample
size and is one tap from a scatter plot, because a scatter makes an
outlier-driven r obvious in a way that `0.62` never will.

**It corrects for multiple comparisons.** With 22 metrics there are hundreds of
candidate pairs across three lags. At p < 0.05 with no correction, dozens of
false findings per user is the *expected* result. Benjamini–Hochberg FDR
control is applied across the whole family, and the adjusted q-value gates
display. A pure-noise dataset yields zero notable findings — that is a test.

**It excludes arithmetic relationships.** Billable hours correlate with accrued
income at r = 0.99 because income *is* billable hours times a rate. Presenting
that as a discovery devalues the real ones, so structurally related pairs are
excluded outright.

**It can refuse to project.** The projection engine returns a discriminated
union with a failure branch, so a component cannot render a number the engine
declined to produce — it is a compile error, not a code review. The empty state
says what is missing: "12 more logged days and this becomes available."

**It shows ranges where a single number would be false precision.** Estimated
1RM is reported as "135–140 kg" because Epley and Brzycki disagree by up to 4%
and neither is authoritative. Language level horizons are month ranges capped
at low confidence, because no amount of personal data turns an institutional
hour band into a prediction about one person.

**It labels provenance everywhere.** Measured, derived, trend, correlation,
projection, goal, and AI each render differently. An AI sentence can never be
mistaken for a computed total at a glance.

**The AI cannot invent a figure.** Every number in an answer is checked against
the tool results it was given, allowing rounding and unit conversion. An answer
that fails the check is discarded rather than shown, and the exact evidence is
stored alongside every answer.

**It makes no medical or financial claims.** No diagnosis, no healthy ranges,
no investment advice. Wellbeing metrics are described, never interpreted.

---

## Where data comes from

| Source | State |
|---|---|
| Manual entry and timers | Works |
| CSV import | Works. Skipped rows are listed with reasons; nothing is guessed |
| GitHub | Works. Public activity, no sign-in. Measures pushes — the public feed no longer carries commit counts |
| Apple Health | Built. Reads on device; needs a development build, and says so in Expo Go |
| Strava | Built. OAuth server-side with tokens in Vault; needs a registered Strava application |
| Health Connect (Android) | Not built |

Every imported row carries a stable external id, so re-importing corrects your
data rather than duplicating it, and stays visually distinguishable from what
you logged by hand.

---

## How your data is protected

Row Level Security is enabled **and forced** on every table, with per-operation
policies. Authorisation lives in the database, not the client — frontend
filtering is a UX convenience with no security role.

36 pgTAP tests prove it: a user cannot read, update or delete another's rows,
cannot insert on their behalf, cannot reassign ownership, and anonymous access
is refused at the grant level before RLS is even consulted. A structural test
fails the build if any table lacks RLS or a policy, or if any `security
definer` function does not pin its `search_path`.

OAuth tokens live in Supabase Vault, never a readable table — verified to hold
ciphertext, and the `authenticated` role is refused access.

Reminders are local notifications. No push service, no device tokens, nothing
leaves the phone.

---

## What it does not do

No social features, sharing or leaderboards. No gamification beyond streaks. No
coaching persona. No ads. No telemetry on the content of your data. No
real-time sync between devices. No offline queue beyond a persisted cache. No
user-defined custom metrics yet, though the schema supports them.

---

## Scale of the thing

39 tables · 24 migrations · 6 Edge Functions · 22 metrics ·
9 screens (8 plus a component gallery) · 8 chart types ·
263 unit tests · 36 database tests.

Every figure above was counted from the running system, not from memory.
