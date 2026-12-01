# Dataset README — DraftLens M1 sample (`matches-sample.json`)

## Provenance (honest, checkable)

- **Source:** Oracle's Elixir (Tim Sevenhuysen), "Match Data Downloads" —
  free CSVs of professional LoL match data, updated once per day.
  https://oracleselixir.com/tools/downloads
- **Exact file downloaded:** `2026_LoL_esports_match_data_from_OraclesElixir.csv`
  from Oracle's Elixir's public Google Drive folder
  (`https://drive.google.com/drive/folders/1gLSw0RLjBbtaNy0dgnGQDAZOHIgCe-HH`,
  file id `1hnpbrUpBMS1TZI7IovfpKeZfWJH1Aptm`), via
  `https://drive.google.com/uc?export=download&id=1hnpbrUpBMS1TZI7IovfpKeZfWJH1Aptm`.
- **Download date:** 1 Dec 2026 (file: 79,888,679 bytes raw; 119,484 rows;
  9,957 games; overall range 1 Jan–29 Nov 2026).
- **Download notes:** the direct S3 URL pattern
  (`oracleselixir-downloadable-match-data.s3-us-west-2.amazonaws.com/<YEAR>_LoL_esports_match_data_from_OraclesElixir.csv`)
  returned **404** on 1 Dec 2026, and the OE downloads page is JS-driven so
  its links could not be scraped by a text fetch — the Google Drive file id
  above (corroborated by three independent public scrapers) was used instead.
  The 2026 Drive file was last updated by OE at the end of Nov 2026; it does
  **not** contain December 2026 games.
- **No fabrication:** every record is derived mechanically from OE rows. No
  match result, pick, ban, player, or score was invented. The only derived
  field is `series_id` (see "Derived field" below).
- **Licence/terms:** OE data is "provided free of charge, and is intended for
  use by analysts, commentators, and fans" (OE downloads page). DraftLens is
  a non-commercial hackathon project; credit Oracle's Elixir in the app.

## Scope of this sample (all numbers refer to this file, n = 2,666 games)

- **Coverage:** 2,666 professional games, **14 Jan 2026 – 14 Nov 2026**.
- **Leagues (tier-1 + Riot internationals):** LPL 672, LCK 502, LEC 382,
  LCP 301, CBLOL 299, LCS 282, Worlds (WLDs) 110, MSI 71, First Stand (FST)
  45, Worlds Regional Qualifier (WLRQ) 2. Total = 2,666 games.
- **Playoffs:** 585 of 2,666 games (21.9%) are playoff games.
- **Patches:** 16.01–16.22 (game patches 26.01–26.22). Worlds 2026 games are
  on patch 16.20 (98 of the 110 WLDs games). Latest patch in the sample is
  16.22 (18 games).
- **Series:** 1,061 derived series, of which 907 are multi-game series
  covering 2,512 games.
- **Roster:** 156 distinct champions were picked across the 2,666 games (of
  173 champions in the live roster at patch 26.23).
- **Outcomes:** blue side won 1,494 of 2,666 games (56.0%); red side 1,172.
- **File size:** 3,206,158 bytes (~3.06 MB), compact JSON, one object per
  game. Under the 5 MB target.

## Columns (one JSON object per game)

| Field | Meaning | Source |
|-------|---------|--------|
| `game_id` | Oracle's Elixir game id (e.g. `LOLTMNT03_337058`) | OE `gameid` |
| `series_id` | Derived series key (see below) | derived |
| `date` | Match date/time as published by OE (`YYYY-MM-DD HH:MM:SS`) | OE `date` |
| `league` | League code: LCK / LPL / LEC / LCS / LCP / CBLOL / FST / MSI / WLDs / WLRQ | OE `league` |
| `split` | Split name as published by OE (e.g. `Split 1`, `Spring`, `Summer`, `Rounds 1-2`, `Cup`; empty for internationals) | OE `split` |
| `playoffs` | `true` if a playoff game | OE `playoffs` = 1 |
| `game_in_series` | Game number inside the match (1–5) | OE `game` |
| `patch` | Patch as published by OE, Data Dragon style (`16.20` = game patch 26.20) | OE `patch` |
| `blue_team` / `red_team` | `{name, picks[5], bans[5], players[{position, player, champion} × 5]}`. `picks`/`bans` are in OE's pick/ban order (pick1–pick5, ban1–ban5). Positions: top / jng / mid / bot / sup. | OE player rows (participantid 1–10) + team rows (100/200) |
| `winner` | `"blue"` or `"red"` | OE team-row `result` |
| `game_length_seconds` | Game duration in seconds | OE `gamelength` (team row) |
| `kills` | `{blue, red}` team kills | OE `teamkills` (team rows) |
| `data_completeness` | OE flag: `complete` or `partial` | OE `datacompleteness` |
| `source_url` | Per-match URL as published by OE | OE `url` |

Note on OE structure (found while building): each OE game has **12 rows**
(10 player rows + 2 team rows, participantid 100/200). `pick1`–`pick5`
exist **only** on the team rows; `ban1`–`ban5` exist on all rows. Picks and
bans in this file were taken from the team rows.

## Derived field: `series_id`

Oracle's Elixir has **no native series/match id**. `series_id` is derived as
`league | date (YYYY-MM-DD) | team A | team B` (teams alphabetically sorted,
since sides swap between games). It is a heuristic:

- It correctly groups the normal case (one series per team-pair per day).
- **31 of the 1,061 derived series (2.9%) have non-sequential game numbers**
  (e.g. games numbered [2, 3] with no game 1 under that key) — because a
  series can span midnight (games fall on two dates) or because a game was
  excluded (see below). If DraftLens needs exact series grouping, re-derive
  it from the raw OE CSV instead of trusting this key blindly.
- A series that spans two calendar dates is split into two `series_id`s by
  this key.

## Exclusions & limitations (read before modelling)

1. **8 games excluded** out of 2,674 in-scope games: their OE rows had empty
   pick/ban fields, so no trustworthy draft could be built. They are: 1 LPL
   game (9 Feb 2026, partial), 1 LEC game (12 Apr 2026), 1 LPL game
   (24 Jul 2026), 1 LCS game (16 Aug 2026), and 4 WLRQ games (26–27 Aug 2026,
   all partial). Consequence: WLRQ is nearly absent from the sample (2 of 6
   games kept).
2. **127 of the 2,666 games (4.8%) are flagged `partial`** by OE
   (`data_completeness = "partial"`). Their picks/bans/players/winner are
   present (that was the inclusion test), but some OE stat columns were
   incomplete upstream. This file only carries draft + outcome + kills +
   game length, so the impact is small — but do not treat `partial` games as
   fully verified.
3. **EWC (Esports World Cup, 232 games in the 2026 file) was deliberately
   excluded.** It is a third-party event and its use of Fearless Draft was
   not verified against a primary source in this pass. Re-adding it is a
   one-line change if M1 verifies EWC 2026's draft rules.
4. **Tier-2 / academy / regional leagues excluded** (LCKC, NACL, LFL, etc.).
   The sample is tier-1 + Riot internationals only.
5. **Date coverage ends 14 Nov 2026** for the leagues in scope (last game:
   the Worlds 2026 final day). The raw OE file runs to 29 Nov 2026, but no
   in-scope league played after 14 Nov 2026. December 2026 games (offseason
   cups, KeSPA Cup) are not in this sample.
6. **No Bo1/Bo3/Bo5 label is stored** — infer series length from
   `game_in_series` and the number of games sharing a `series_id`.

## Validation performed on this file (1 Dec 2026)

- **2,666 games, 0 duplicate `game_id`s** (asserted in the build).
- **Every game has 10 distinct champions picked** (no duplicate pick inside
  a game; asserted in the build).
- **Fearless consistency: 0 violations.** Across the 907 multi-game series
  (2,512 games), no champion was picked twice inside the same derived
  series. This matches the Hard Fearless rule exactly. (Caveat: the 31
  non-sequential series in point 1 of "Derived field" mean a small number of
  cross-date repeats could theoretically escape this check.)
- **Spot-check — Worlds 2026 final, 14 Nov 2026 (Gen.G vs Bilibili Gaming):**
  the sample contains all 4 games: G1 Gen.G (blue) win, G2 BLG win, G3 BLG
  win, G4 BLG (blue) win — i.e. a 3–1 series win for Bilibili Gaming,
  consistent with the published final pairing and date.
- **Patch spot-check:** 98 of the 110 Worlds games are on patch 16.20, the
  published Worlds 2026 patch.

## Reproduction

1. Download the 2026 OE CSV from the Drive link in "Provenance" above.
2. Keep rows whose `league` is in
   {LCK, LPL, LEC, LCS, LCP, CBLOL, FST, MSI, WLDs, WLRQ}.
3. Group by `gameid` (12 rows per game: 10 players + 2 team rows).
   Take picks/bans from the team rows (participantid 100/200), players from
   the player rows, winner from the team rows' `result`.
4. Drop games with any empty pick/ban field (8 games in this build).
5. Sort by (date, league, series_id, game_in_series) and dump compact JSON.
