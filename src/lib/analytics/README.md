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
| `aggregates.json` | Precomputed aggregates for the whole sample (generated, ~340 KB). |
| `analytics.test.ts` | Vitest suite: recomputes everything from the raw JSON and compares. |
| `README.md` | This file. |

Regenerate the precompute with `node scripts/build-analytics.mjs`
(pure Node, no dependencies). The raw dataset (~3.06 MB) is **never**
imported by client code — only the ~340 KB `aggregates.json` is.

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
