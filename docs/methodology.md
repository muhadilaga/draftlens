# DraftLens — Methodology

**Project:** DraftLens — LoL Macro Scouting & Fearless Draft Command Center
**Hackathon:** Cloud9 x JetBrains 2026, Category 2
**Repository:** https://github.com/muhadilaga/draftlens
**Live demo:** https://draftlens-virid.vercel.app/
**Status:** final methodology write-up for the Devpost submission. It
consolidates `docs/methodology-winrate.md`, `src/lib/analytics/README.md`,
`data/README.md`, `docs/fearless-draft-rules.md`, and `docs/grid-access.md`.
Every number below is traceable to one of those documents or to the
precomputed aggregates in `src/lib/analytics/aggregates.json`.

---

## 1. Overview

DraftLens is a draft-phase scouting tool for professional League of
Legends. It helps a coach or analyst answer three questions before and
during a best-of series:

1. **What can still be picked?** — a Fearless Draft engine that tracks
   which champions are locked by earlier games in the series and which
   remain available (Hard Fearless, see §3).
2. **What do teams and players tend to do?** — tendency analytics from
   2,666 real professional games: pick/ban rates, champion-pool depth,
   first-pick/first-ban habits, and per-role and per-patch breakdowns
   (see §4).
3. **What does the draft imply about the game?** — a win-rate model
   trained on draft composition only. It is weak, and this document says
   so plainly (see §5). It is always shown next to its baseline, never
   alone.

DraftLens is a **draft-only** tool. It does not analyse in-game play:
the dataset contains no objectives (dragon, baron, herald), no first
blood, no tower data, and no jungle pathing, so no part of the product
claims to use them. The macro panel (§6) is built only from what the
data actually contains — game length, kills, side win rates, and patch
trends. The application works fully offline on the bundled dataset. No
live data feed is required, and no GRID account or API key was created
for this project (see §7).

---

## 2. Data

### 2.1 Source and provenance

- **Source:** Oracle's Elixir (Tim Sevenhuysen), "Match Data Downloads" —
  free CSVs of professional League of Legends match data, updated once
  per day: https://oracleselixir.com/tools/downloads
- **Exact file downloaded:** `2026_LoL_esports_match_data_from_OraclesElixir.csv`
  from Oracle's Elixir's public Google Drive folder
  (file id `1hnpbrUpBMS1TZI7IovfpKeZfWJH1Aptm`).
- **Download date:** 1 December 2026. Raw file: 79,888,679 bytes,
  119,484 rows, 9,957 games, overall range 1 Jan–29 Nov 2026.
- **Licence/terms:** Oracle's Elixir data is "provided free of charge,
  and is intended for use by analysts, commentators, and fans" (Oracle's
  Elixir downloads page). DraftLens is a non-commercial hackathon project
  and credits Oracle's Elixir in the app.
- **No fabrication:** every record is derived mechanically from Oracle's
  Elixir rows. No match result, pick, ban, player, or score was invented.
  The only derived field is `series_id` (see §2.3).

### 2.2 Scope of the sample (n = 2,666 games)

| Dimension | Coverage |
|---|---|
| Games | 2,666 professional games, 14 Jan 2026 – 14 Nov 2026 |
| Leagues | LPL 672, LCK 502, LEC 382, LCP 301, CBLOL 299, LCS 282, Worlds (WLDs) 110, MSI 71, First Stand (FST) 45, Worlds Regional Qualifier (WLRQ) 2 |
| Playoffs | 585 of 2,666 games (21.9%) |
| Patches | 16.01–16.22 (game patches 26.01–26.22); most common 16.17 (263 games), rarest 16.22 (18 games). Patches 16.12, 16.18, 16.19, 16.21 have no games in the sample. |
| Series | 1,061 derived series; 907 multi-game series covering 2,512 games |
| Champions picked | 156 distinct champions (of 173 in the live roster at patch 26.23); 157 appear in the aggregates — one was banned but never picked |
| Outcomes | Blue won 1,494 of 2,666 games (56.0%); red won 1,172 |
| File | `data/matches-sample.json`, 3,206,158 bytes (~3.06 MB), one compact JSON object per game |

Worlds 2026 was played on patch 16.20 (98 of the 110 Worlds games).
The live roster patch at build time was 26.23 (released 17–18 Nov 2026;
Data Dragon `16.23.1`, verified 1 Dec 2026).

**Curation.** Oracle's Elixir publishes 12 rows per game (10 player rows
+ 2 team rows, participantid 100/200). Picks (`pick1`–`pick5`) exist only
on the team rows; bans (`ban1`–`ban5`) exist on all rows. Picks and bans
were taken from the team rows, players from the player rows, the winner
from the team rows' `result`. Each game object carries `game_id`,
`series_id`, `date`, `league`, `split`, `playoffs`, `game_in_series`,
`patch`, `blue_team` / `red_team` (name, picks[5], bans[5], players with
position, player, champion), `winner`, `game_length_seconds`, `kills`
(blue/red), `data_completeness`, and `source_url`.

### 2.3 Derived field: `series_id`

Oracle's Elixir has no native series/match id. `series_id` is derived as
`league | date (YYYY-MM-DD) | team A | team B` (teams alphabetically
sorted, since sides swap between games). It is a heuristic: it correctly
groups the normal case (one series per team-pair per day), but **31 of
the 1,061 derived series (2.9%) have non-sequential game numbers** (e.g.
games numbered [2, 3] with no game 1 under that key) — because a series
can span midnight or because a game was excluded (§2.4) — and a series
spanning two calendar dates is split into two ids. Anyone needing exact
series grouping should re-derive it from the raw Oracle's Elixir CSV
instead of trusting this key blindly.

### 2.4 Exclusions

1. **8 games excluded** out of 2,674 in-scope games: their Oracle's
   Elixir rows had empty pick/ban fields (1 LPL 9 Feb 2026, 1 LEC
   12 Apr 2026, 1 LPL 24 Jul 2026, 1 LCS 16 Aug 2026, 4 WLRQ 26–27 Aug
   2026, all partial). Consequence: WLRQ is nearly absent (2 of 6 games
   kept).
2. **EWC (Esports World Cup, 232 games in the 2026 file) deliberately
   excluded.** Third-party event; its use of Fearless Draft was not
   verified against a primary source in this pass.
3. **Tier-2 / academy / regional leagues excluded** (LCKC, NACL, LFL,
   etc.). Tier-1 + Riot internationals only.
4. **Date coverage ends 14 Nov 2026** (last game: the Worlds 2026 final
   day). The raw file runs to 29 Nov 2026, but no in-scope league played
   after 14 Nov. December 2026 games are not in this sample.
5. **No Bo1/Bo3/Bo5 label is stored** — infer series length from
   `game_in_series` and the games sharing a `series_id`.
6. **127 of 2,666 games (4.8%) are flagged `partial`** by Oracle's
   Elixir (`data_completeness = "partial"`). Picks/bans/players/winner
   are present (that was the inclusion test), but some upstream stat
   columns were incomplete. This file only carries draft + outcome +
   kills + game length, so the impact is small — but `partial` games must
   not be treated as fully verified.

### 2.5 Validation performed (1 Dec 2026)

- **2,666 games, 0 duplicate `game_id`s** (asserted in the build).
- **Every game has 10 distinct champions picked** (asserted in the build).
- **Fearless consistency: 0 violations.** Across the 907 multi-game
  series (2,512 games), no champion was picked twice inside the same
  derived series — exactly what Hard Fearless predicts. (Caveat: the 31
  non-sequential series in §2.3 mean a small number of cross-date repeats
  could theoretically escape this check.)
- **Spot-check — Worlds 2026 final, 14 Nov 2026 (Gen.G vs Bilibili
  Gaming):** all 4 games present (G1 Gen.G blue win, G2–G3 BLG, G4 BLG
  blue win) — a 3–1 series win for Bilibili Gaming, consistent with the
  published final pairing and date. **Patch spot-check:** 98 of the 110
  Worlds games are on patch 16.20, the published Worlds 2026 patch.

---

## 3. Fearless Draft Rules

Researched 1–2 Dec 2026 from primary sources: Riot's "Looking Ahead:
LoL Esports 2025", "LoL Esports in 2025", and the LCS Rulebook V2.2
(April 2026, §2.1.5, §9.4, §9.4.1, §11.1.9, §11.5–11.7).

### 3.1 The rule in one paragraph

**2026 uses Full (Hard) Fearless Draft in every tier-1 league and every
Riot international event.** Once a champion is picked by *either* team
in a game of a best-of series, that champion is unavailable to *both*
teams for the rest of that series. Bans do **not** carry over — each game
still has 10 fresh bans. The lock applies to Bo3 and Bo5 only; Bo1 games
use standard draft. Riot's own wording (LoL Esports, "Looking Ahead: LoL
Esports 2025"): *"Once a champion is selected, it becomes unavailable
for both teams for the remainder of the series."*

### 3.2 How the lock accumulates (Bo3 / Bo5)

| Game | Fresh bans (5 per team) | Champions locked by Fearless | Total unavailable |
|------|------------------------|------------------------------|-------------------|
| 1 | 10 | 0 | 10 |
| 2 | 10 | 10 (Game 1 picks) | 20 |
| 3 | 10 | 20 (Games 1–2 picks) | 30 |
| 4 | 10 | 30 (Games 1–3 picks) | 40 |
| 5 | 10 | 40 (Games 1–4 picks) | 50 |

With a 173-champion roster, a full Bo5 locks 40 champions (23%) via
Fearless, and 50 (29%) are unavailable in Game 5 including bans.

### 3.3 Soft vs Hard — what DraftLens implements

Soft Fearless (lock applies only to the team that picked the champion)
was used only by the LPL group stage in Summer 2024 (plus tier-2 leagues
LCK Challengers and NACL); Fearless debuted in the LDL in Summer 2022.
**Full / Hard Fearless has applied to all tier-1 leagues since Split 1
2025** (LCK, LPL, LEC, LTA/LCS, LCP, CBLOL) plus First Stand, MSI, and
Worlds, and continues through the 2026 season.

**DraftLens models one rule for all 2025–2026 pro data: Hard Fearless.**
Soft Fearless is a historical footnote (LPL Summer 2024) kept only as a
"what-if" toggle in the draft engine, not as a live variant. The dataset
corroborates Hard Fearless: 0 repeat picks inside any of the 907
multi-game series (§2.5).

### 3.4 Rules the engine follows

- **Picks only.** A champion only *banned* in Game 1 can be picked in
  Game 2. A champion *picked* is gone for the rest of the series even if
  its team lost. (LCS Rulebook §9.4.1: *"Champions banned via this
  process are available for Teams to select in following Games."*)
- **Reset per series.** The lock ends when the match ends; the next
  opponent starts from the full roster.
- **Bo1 exempt.** Fearless needs a series. At Worlds 2025/2026 the
  Swiss-stage Bo1 games used standard draft; Fearless applied to Swiss
  Bo3s (rounds 3+), quarterfinals, semifinals, and the final.
- **Side / pick order is separate.** In 2026 some leagues (e.g. LCK)
  added a "First Selection" rule: the team with First Selection chooses
  side *or* draft order, not both. This does not change the Fearless lock.
- **Illegal pick (§9.4):** picking a Fearless-banned champion triggers an
  immediate remake of champion select, and the team may be penalised.
- **Remakes:** the rulebook has no Fearless-specific carve-out. Modelling
  note (interpretation, not a quoted rule): only *completed* games (Game
  of Record) are treated as creating Fearless locks. A voided/remade
  game's picks never became picks of a completed game, and a pre-Game-of-
  Record remake that preserves picks/bans replays the same picks anyway.

---

## 4. Tendency Analytics

Pure-function analytics over the curated sample
(`data/matches-sample.json`). No new dependencies, no I/O in the library
code. The raw dataset (~3.06 MB) is never imported by client code — only
the precomputed `src/lib/analytics/aggregates.json` (~340 KB) is.
Regenerate it with `node scripts/build-analytics.mjs` (pure Node, no
dependencies). The suite `src/lib/analytics/analytics.test.ts` recomputes
everything from the raw JSON and compares it against the precompute.

### 4.1 Metric definitions

All rates use the **game** as the unit (a champion can be picked or
banned at most once per game, so counts are also game counts).

| Metric | Definition | Sample size shown |
|---|---|---|
| `pick_rate` | games champion picked / `n_games` | `n_games` = games in population |
| `ban_rate` | games champion banned / `n_games` | `n_games` |
| `win_rate` | games won while picked / `picks` | `n_picks` = picks (null if picks = 0) |
| `first_picks` / `first_bans` | times in slot 1 (`picks[0]` / `bans[0]`) | `n` = games in population |
| `pool_depth` | distinct champions picked | `n` = games the team/player appears in |
| `most_played` | champion(s) a player picked most (ties included) | `n` = games the player appears in |

**Rule: no rate is ever returned without its `n`.** Small samples
(n < 5) are shown as-is with their `n` — never hidden, never inflated.
Champion ids (slugs, shared across the project): display name lowercased,
all non-alphanumeric characters stripped — "Kai'Sa" → `kaisa`,
"K'Sante" → `ksante`, "Xin Zhao" → `xinzhao`, "Dr. Mundo" → `drmundo`,
"Nunu & Willump" → `nunuwillump`.

### 4.2 What is computed

Pick/ban rate and win rate when picked per champion; champion-pool depth
per team and per player (distinct champions + the pool list); first-pick /
first-ban tendencies (champions in slot 1); per-role aggregates (pool depth
+ top picks per role); per-patch aggregates (game count + top picks/bans);
blue-side wins; and everything at once (`aggregateAll()` — the shape of
`aggregates.json`).

Every aggregation accepts an optional `{ patch?, league?, team? }` filter
(AND of the given fields): `patch` is an exact patch string (e.g.
`"16.20"`), `league` an exact league code (e.g. `"LCK"`), `team` an exact
team name (keeps games where that team played on either side; in
first-slot tendencies a `team` filter counts only that team's own slot-1
choices).

### 4.3 Example numbers (whole sample, n = 2,666 games)

- Total picks 26,660; total bans 26,660; blue won 1,494 (56.0%).
- 156 distinct champions picked (157 appear in `aggregates.json` — one
  champion was banned but never picked).
- Most picked: Ryze 706 (26.5%, n = 2,666), win rate 51.1% (n = 706);
  Jarvan IV 681 (25.5%); Rumble 674 (25.3%).
- Most banned: Orianna 1,433 (53.8% ban rate, n = 2,666).
- Widest team pool: Bilibili Gaming, 101 distinct champions (n = 191 games).
- Most games by one player: Knight, 191 games, pool 25, most-played
  Ryze ×22.
- Role pools: top 69, jng 52, mid 57, bot 47, sup 48 distinct champions.

### 4.4 Limitations of the analytics

- **Small samples per player / per patch.** A player with n = 12 games
  or a patch with n = 18 games (patch 16.22) cannot support a strong
  claim — check the `n` on every figure.
- **Patches 16.01–16.22 only.** The meta did not stay still: do not
  compare a champion's rate across the whole sample with its rate on one
  patch.
- **127 of 2,666 games (4.8%) are flagged `partial`** (§2.4) — do not
  treat them as fully verified.
- **Coverage:** tier-1 leagues + Riot internationals, 14 Jan–14 Nov 2026.
  Tier-2/academy leagues and EWC 2026 are excluded; 8 games were excluded
  upstream for empty pick/ban fields.
- **Player identity is by display name as recorded in the data.**
  Same-name players across regions would be merged; none is known in
  this sample, but the key is a name, not an ID.
- **Win rate when picked is not a strength measure on its own:** it mixes
  team strength, side (blue wins 56.0% overall), patch, and draft
  context. Always show it next to its `n` and never alone.

---

## 5. Win-Rate Model

Training script: `scripts/train_winrate.py` (reproducible,
`random_state = 42` everywhere). Inference: `src/lib/winrate/predict.ts`
reads only `src/lib/winrate/model.json` — no Python at runtime.

### 5.1 Features (157 total)

| Feature | Encoding |
|---|---|
| Champion composition | Signed one-hot, one column per champion: **+1** if blue picked it, **−1** if red picked it, 0 otherwise. Blue is always the reference side, so the side effect is absorbed into the intercept. |
| Patch | **Single numeric feature**: minor patch number (16.01 → 1 … 16.22 → 22), centered by subtracting the dataset mean (9.8016, stored as `patchMean`). Chosen over one-hot to keep the feature count low; it can only capture a monotone drift trend, not per-patch jumps. |

Bans are deliberately excluded (they would double the feature count on
the same small n). No in-game features (gold, kills, objectives), no
player/team/league features — **the model sees the draft only, never
execution.** The exported model: `intercept = 0.2610` (sigmoid = 56.49%,
i.e. the empty-draft probability ≈ the observed blue-win share), 156
champion coefficients, `patchCoefficient = 0.0254` (a small upward drift
of the blue edge across patches), `patchMean = 9.8016`.

### 5.2 Model

Logistic regression (scikit-learn 1.9.1), L2 penalty (default),
**C = 1.0** (default), solver lbfgs, `max_iter = 1000`. **No
hyperparameter search:** with n = 2,666 and 157 features, tuning would
mostly fit noise.

### 5.3 Evaluation — honest numbers

| Metric | Value |
|---|---|
| Train accuracy (n = 2,132) | **64.45%** |
| Test accuracy (stratified 80/20, n = 534) | **56.74%** |
| Test log-loss | 0.6894 |
| 5-fold stratified CV accuracy | **57.58% ± 1.56%** |
| Majority baseline (always predict blue) | **56.04%** |
| Time-based split accuracy (train ≤ 20 Aug 2026, test ≥ 21 Aug 2026, n = 534) | **56.18%** vs baseline **57.68%** |

**Read this plainly: the model is weak and barely beats the baseline.**
Test accuracy is only +0.70 points above "always predict blue"; CV is
+1.54 points. On the time-based split — the check that matters for a
model that will face future patches — it scores **below** the baseline
(56.18% vs 57.68%). Train accuracy (64.45%) is far above test, i.e. the
model overfits the training games. Draft composition alone, at this
sample size, carries very little predictive signal about who wins a pro
game; execution, players, and in-game events dominate. **Do not present
this model as predicting winners accurately, do not quote the 56.74%
test figure without the 56.04% baseline next to it, and do not present
the 64.45% train figure as performance at all.**

### 5.4 Limitations of the model

1. **n too small for the feature count.** 2,666 games for 157 features
   (~17 games per feature). The largest coefficients are noise from rare
   picks: Mordekaiser −1.13 (8 picks), Vel'Koz +1.12 (4 picks),
   Ivern +1.02 (3 picks), Sett +0.97 (3 picks), Garen +0.83 (3 picks),
   Hecarim −0.71 (2 picks). Do not quote individual champion coefficients
   as "this champion wins games" — with 2–8 picks the confidence interval
   swallows the estimate.
2. **Patch drift.** Patches 16.01–16.22 span 11 months of balance
   changes; a single linear patch term cannot capture per-patch meta
   shifts, and the time-split result (below baseline) shows the model
   does not generalise forward in time. A patch newer than 16.22 is
   extrapolation.
3. **Draft only, no execution.** No gold, kills, objectives, player form,
   or team strength. Two teams can play the same draft to very different
   results; this model cannot see that.
4. **Champion coverage.** 17 of the 173 live-roster champions were never
   picked in the sample and get coefficient 0; a champion's coefficient
   is undefined outside this dataset's meta.
5. **Blue-side confounding.** The 56% blue edge is a property of this
   dataset (and of pro play in 2026); the model cannot say *why* blue
   wins more, only that it does.

---

## 6. Counter-Strategy Cards & Macro Panel

### 6.1 Design principle (the rule that governs both features)

**Counter-strategy cards and the macro panel are built from tendency
analytics (§4), never from win-rate model coefficients (§5).** The
model's coefficients are too noisy to support per-champion advice
(Mordekaiser −1.13 on 8 picks, Vel'Koz +1.12 on 4 picks — see §5.4), so
no card ever says "pick X because the model likes it" or "ban Y because
its coefficient is negative". A card is justified only by observable
tendencies with their `n` attached: a champion's pick/ban rate, a
player's pool depth and most-played champions, a team's first-pick
habits, or a role's pool on a given patch.

### 6.2 Counter-strategy cards

A counter card answers, for a specific opponent and series state: *which
champions is this opponent likely to want, and what is left for us?* Each
card is assembled from opponent pool depth and most-played champions (a
narrow pool is more exposed to targeted bans in a Fearless series, where
every game removes 10 more champions, §3.2); first-pick / first-ban
tendencies; pick/ban rates on the current patch (filter `patch`, §4.2 —
a champion's whole-season rate is not a substitute for its rate on the
patch being played); and Fearless availability — the card is always
computed against the champions still available in the current series,
after removing picks from earlier games and the current game's bans. A
recommendation for a champion that is already Fearless-locked is a bug,
not a suggestion. Every figure on a card carries its `n`, and cards built
on small samples (a player with n = 12 games, a patch with n = 18 games)
are labelled as such rather than presented as confident reads.

### 6.3 Macro panel — what it can and cannot show

The macro panel summarises **series-level and game-level context that
the dataset actually contains**: game length, team kills, side win
rates, and per-patch trends. It is a scouting summary, not a live-game
tracker. It **cannot** show objectives, first blood, towers, or jungle
pathing: **the dataset does not contain them.** No dragon/baron/herald
timing, no first-blood record, no tower count, and no jungle-route data
exist in `data/matches-sample.json`, and the panel does not pretend
otherwise. Any macro claim in the product is traceable to game length,
kills, side, patch, or the tendency aggregates — nothing else.

---

## 7. Limitations

Consolidated from §§2–6. Nothing here is new; it is the full list in one
place so a reader does not have to hunt for it.

1. **The win-rate model is weak.** Test 56.74% vs baseline 56.04%;
   time-split 56.18% vs baseline 57.68% (below baseline); train 64.45%
   is overfit. Draft alone carries very little predictive signal at this
   sample size (§5.3).
2. **n too small for the feature count.** 2,666 games for 157 model
   features (~17 games per feature); the largest coefficients are noise
   from 2–8 picks (§5.4).
3. **Patch drift.** 11 months of balance changes (16.01–16.22) under a
   single linear patch term; the model does not generalise forward in
   time, and a patch newer than 16.22 is extrapolation (§5.4).
4. **Draft only, no execution.** No gold, kills, objectives, player
   form, or team strength in the model; no objectives, first blood,
   towers, or jungle pathing anywhere in the dataset (§5.4, §6.3).
5. **127 of 2,666 games (4.8%) are flagged `partial`** by Oracle's
   Elixir — picks/bans/players/winner present, but some upstream stat
   columns incomplete (§2.4).
6. **`series_id` is a heuristic** (league | date | team A | team B):
   31 of 1,061 derived series (2.9%) have non-sequential game numbers,
   and a series spanning midnight is split into two ids (§2.3).
7. **Coverage gaps.** EWC 2026 (232 games) and tier-2/academy leagues
   deliberately excluded; WLRQ nearly absent (2 of 6 games kept after
   the 8-game exclusion); date coverage ends 14 Nov 2026; no December
   2026 games (§2.4).
8. **Small samples per player / per patch, and name-keyed identity.**
   A player with n = 12 games or a patch with n = 18 games cannot support
   a strong claim — every figure must be read with its `n` (§4.4).
   Player identity is by display name, not an ID; same-name players
   across regions would be merged (none known in this sample).
9. **Champion coverage.** 17 of the 173 live-roster champions were
   never picked in the sample (model coefficient 0); one champion was
   banned but never picked (§2.2, §5.4).
10. **Blue-side confounding.** The 56% blue edge is a property of this
    dataset and of pro play in 2026; neither the model nor the analytics
    can say *why* blue wins more (§5.4).
11. **Win rate when picked is not a strength measure on its own** — it
    mixes team strength, side, patch, and draft context (§4.4).

### GRID access — actual status

**No GRID account was created, no API key was generated, and no GRID
data is used anywhere in DraftLens.** The assessment in
`docs/grid-access.md` (researched 1–2 Dec 2026, from public pages only)
found that Riot Games Open Access powered by GRID (announced 12 Nov
2026, sign-ups from 14 Nov 2026) offers a genuinely free, self-serve
tier — "Sign in. Get a key. Build." — for students, academics,
hobbyists, and early-stage projects, covering the Central Data Feed and
Series State API for LoL and VALORANT Esports under one key,
non-commercial only, with live data delayed 5 minutes. But it is a
**live-feed API whose announced coverage starts with Worlds 2026 only**
— it is not a historical bulk dataset, so it cannot supply the offline
training data this project needs. Coverage beyond Worlds 2026, rate
limits, quotas, and key-expiry terms were not published on the pages
checked, and the docs site could not be read by a text fetcher in that
pass. GRID therefore remains an **optional stretch, not a data source**:
the bundled Oracle's Elixir dataset is the primary and only data source,
the app works fully offline on it, and any future GRID integration would
require the user to create the account themself and a live-browser read
of docs.grid.gg first. **Do not claim GRID access, a GRID key, or live
GRID data for this submission.**

---

## 8. Reproducibility

### 8.1 Regenerate the tendency aggregates

```bash
node scripts/build-analytics.mjs
```

Pure Node, no dependencies. Regenerates
`src/lib/analytics/aggregates.json` from `data/matches-sample.json`.
Verify with `npx vitest run src/lib/analytics/analytics.test.ts` — the
suite recomputes everything from the raw JSON and compares it against
the precompute.

### 8.2 Retrain the win-rate model

```bash
pip install --user --break-system-packages scikit-learn pandas numpy
PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages \
  python3 scripts/train_winrate.py
```

Re-running regenerates `src/lib/winrate/model.json` with identical
metrics (all randomness fixed at `random_state = 42`). Then
`npx vitest run src/lib/winrate/predict.test.ts`.

### 8.3 Rebuild the dataset from the raw source

1. Download the 2026 Oracle's Elixir CSV from the Drive link in §2.1.
2. Keep rows whose `league` is in {LCK, LPL, LEC, LCS, LCP, CBLOL, FST,
   MSI, WLDs, WLRQ}.
3. Group by `gameid` (12 rows per game: 10 players + 2 team rows). Take
   picks/bans from the team rows (participantid 100/200), players from
   the player rows, winner from the team rows' `result`.
4. Drop games with any empty pick/ban field (8 games in this build).
5. Sort by (date, league, series_id, game_in_series) and dump compact JSON.

### 8.4 Run all tests

```bash
npx vitest run
```

### 8.5 Sources

- Oracle's Elixir — Match Data Downloads: https://oracleselixir.com/tools/downloads
- Riot Games — "Looking Ahead: LoL Esports 2025": https://lolesports.com/en-US/news/looking-ahead-lol-esports-2025 · "LoL Esports in 2025": https://lolesports.com/en-AU/news/lol-esports-in-2025
- Riot Games — LCS Rulebook V2.2 (April 2026): https://cdn.sanity.io/files/dsfx7636/news_live/0064217ac83ff739c294fd98b1a20caf094a4688.pdf
- Riot Games — "Build with Official League of Legends Esports Data" (GRID Open Access, 12 Nov 2026): https://lolesports.com/en-US/news/build-with-official-league-of-legends-esports-data
- GRID — "Riot Games Open Access powered by GRID": https://grid.gg/riot-open-access/ · Riot Data Dragon: https://ddragon.leagueoflegends.com/api/versions.json
- Riot Games — Patch 26.23 Notes (17 Nov 2026): https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-23-notes/
