# Tendency Analytics — DraftLens M2, Track B

Pure-function analytics over the curated pro-match sample
(`data/matches-sample.json`, Oracle's Elixir 2026 — see `data/README.md`
for provenance). No new dependencies, no I/O in the library code, no
imports from `champions.ts` (Track A), `page.tsx` (Track D), or any ML
model file (Track C).

## Files

| File | What it is |
| --- | --- |
| `types.ts` | Game / filter / result types. Every aggregate carries its `n`. |
| `index.ts` | All aggregation functions + `championSlug()` + `aggregateAll()`. |
| `aggregates.json` | Precomputed aggregates for the whole sample (generated, ~490 KB). |
| `analytics.test.ts` | Vitest suite: recomputes everything from the raw JSON and compares. |
| `README.md` | This file. |

Regenerate the precompute with `node scripts/build-analytics.mjs`
(pure Node, no dependencies). The raw dataset (~3.06 MB) is **never**
imported by client code — only the ~490 KB `aggregates.json` is.

## What is computed

- **Pick / ban rate per champion** — `championPickBanRates()`.
- **Win rate per champion when picked** — `championWinRates()`.
- **Champion-pool depth per team and per player** — `teamPoolDepth()`,
  `playerPoolDepth()` (distinct champions picked + the pool list).
- **First-pick / first-ban tendencies** — `firstSlotTendencies()`
  (champions in slot 1: `picks[0]` / `bans[0]`).
- **Per-role aggregates** — `roleStats()` (pool depth + top picks per role).
- **Per-patch aggregates** — `patchStats()` (game count + top picks/bans).
- **Blue-side wins** — `blueWins()`.
- **Per-team counter figures (M3)** — `teamChampionCounters(games, team)`:
  that team's OWN picks, wins while picking, bans and slot-1 choices
  (opponents' picks/bans in the same games are not counted). The
  precompute stores, per team, the union of the top 5 by picks / bans /
  first-picks / first-bans (`champion_counters`), plus mean kills,
  mean kills conceded and mean game duration (`teamMacro()`).
- **Macro context (M3)** — `macroOverall()` (mean duration + mean kills
  per game), `macroByGameInSeries()` (blue win rate, mean duration and
  mean kills per game number 1–5), `fearlessPoolNarrowing()` (mean
  cumulative distinct champions picked in a series up to each game
  number, vs the 10-per-game maximum).
- **Everything at once** — `aggregateAll()` (the shape of `aggregates.json`).

## Metric definitions

All rates use the **game** as the unit (a champion can be picked or
banned at most once per game, so counts are also game counts).

| Metric | Definition | Sample size |
| --- | --- | --- |
| `pick_rate` | games champion picked / `n_games` | `n_games` = games in population |
| `ban_rate` | games champion banned / `n_games` | `n_games` |
| `win_rate` | games won while picked / `picks` | `n_picks` = picks (null if picks = 0) |
| `first_picks` / `first_bans` | times in slot 1 (`picks[0]` / `bans[0]`) | `n` = games in population |
| `pool_depth` | distinct champions picked | `n` = games the team/player appears in |
| `most_played` | champion(s) a player picked most (ties included) | `n` = games the player appears in |
| `win_rate` (team counter) | games the team won while picking the champion / picks | `n_picks` = picks by that team (null if picks = 0) |
| `avg_duration_seconds` / `avg_kills_per_game` | mean game length / mean total kills per game | `n` = games in population |
| `blue_win_rate` (per game number) | blue wins at that game number / games at that game number | `games` = games at that game number |
| `avg_cumulative_champions_used` | mean cumulative distinct champions picked in a series up to that game | `n_series` = series reaching that game |

**Rule:** no rate is ever returned without its `n`. Small samples
(n < 5) are shown as-is with their `n` — never hidden, never inflated.

## Filters

Every aggregation function accepts an optional
`{ patch?, league?, team? }` filter (AND of the given fields):

- `patch` — exact patch string, e.g. `"16.20"`.
- `league` — exact league code, e.g. `"LCK"`.
- `team` — exact team name; keeps games where that team played on
  either side. (In `firstSlotTendencies()` a `team` filter counts only
  that team's own slot-1 choices; in the other functions the filter
  narrows the game population and every team/player in those games is
  reported.)

## Champion slug ids

`championSlug()`: display name lowercased, all non-alphanumeric
characters removed — the convention shared across tracks.
`"Kai'Sa"` → `kaisa`, `"K'Sante"` → `ksante`, `"Xin Zhao"` →
`xinzhao`, `"Wukong"` → `wukong`, `"Cho'Gath"` → `chogath`,
`"Dr. Mundo"` → `drmundo`, `"Nunu & Willump"` → `nunuwillump`.

## Example numbers (whole sample, n = 2,666 games)

- Total picks 26,660; total bans 26,660; blue won 1,494 (56.0%).
- 156 distinct champions picked (157 appear in `aggregates.json` —
  one champion was banned but never picked).
- Most picked: Ryze 706 (26.5%, n = 2,666), win rate 51.1% (n = 706);
  Jarvan IV 681 (25.5%); Rumble 674 (25.3%).
- Most banned: Orianna 1,433 (53.8% ban rate, n = 2,666).
- Widest team pool: Bilibili Gaming, 101 distinct champions (n = 191 games).
- Most games by one player: Knight, 191 games, pool 25, most-played Ryze ×22.
- Role pools: top 69, jng 52, mid 57, bot 47, sup 48 distinct champions.
- Macro (whole sample, n = 2,666): mean game duration 32:37 (1,956.8 s),
  mean kills 28.6 per game. By game number: Game 1 blue win rate 53.9%
  (n = 1,031), Game 2 59.6% (n = 913), Game 3 54.5% (n = 517), Game 4
  52.4% (n = 145), Game 5 60.0% (n = 60).
- Fearless pool narrowing (mean cumulative distinct champions used):
  Game 1: 10.0 (n = 1,031 series), Game 2: 19.9 (n = 913), Game 3: 29.5
  (n = 517), Game 4: 39.1 (n = 145), Game 5: 48.0 (n = 60) — just under
  the 10-per-game maximum, as Hard Fearless forbids repeats in a series.
- Counter example (Gen.G, n = 124 games): most-picked Seraphine ×21
  (observed win rate 76.2% while picked, n = 21); most first-picked Karma
  ×9; most-banned Orianna ×43; mean kills 16.9, mean kills conceded 11.0,
  mean duration 32:17.

## Limitations (read before drawing conclusions)

- **Sample size is small per player / per patch.** A player with
  n = 12 games or a patch with n = 18 games (patch 16.22) cannot
  support a strong claim — check the `n` on every figure.
- **Patches 16.01–16.22 only** (18 patches; note 16.12, 16.18, 16.19,
  16.21 have no games in the sample). The meta did not stay still:
  do not compare a champion's rate across the whole sample with its
  rate on one patch.
- **127 of 2,666 games (4.8%) are flagged `partial`** by Oracle's
  Elixir (`data_completeness = "partial"`). Picks/bans/players/winner
  are present in them, but some upstream stat columns were incomplete
  — do not treat them as fully verified.
- **Coverage:** tier-1 leagues + Riot internationals, 14 Jan–14 Nov 2026.
  Tier-2/academy leagues and EWC 2026 are excluded; 8 games were
  excluded upstream for empty pick/ban fields (see `data/README.md`).
- **Player identity is by display name as recorded in the data.**
  Same-name players across regions would be merged; none is known
  in this sample, but the key is a name, not an ID.
- **Win rate when picked is not a strength measure on its own:**
  it mixes team strength, side (blue wins 56.0% overall), patch, and
  draft context. Always show it next to its `n` and never alone.
