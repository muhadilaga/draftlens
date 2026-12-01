# Fearless Draft — Rules Research (DraftLens M1)

Researched 1–2 Dec 2026. All rule statements below are grounded in the primary
sources listed at the end; secondary sources are marked as such.

## Verdict (one paragraph)

**2026 uses Full (Hard) Fearless Draft in every tier-1 league and every Riot
international event.** Once a champion is picked by *either* team in a game of
a best-of series, that champion is unavailable to *both* teams for the rest of
that series. Bans do **not** carry over — each game still has 10 fresh bans.
The lock applies to Bo3 and Bo5 only; Bo1 games use standard draft. The only
variant that ever locked picks for just the team that played them (Soft
Fearless) was the LPL's Summer 2024 group stage; no tier-1 league has used
Soft Fearless since Split 1 2025.

## The exact mechanism (Bo3 / Bo5)

| Game | Fresh bans (5 per team) | Champions locked by Fearless | Total unavailable |
|------|------------------------|------------------------------|-------------------|
| 1 | 10 | 0 | 10 |
| 2 | 10 | 10 (Game 1 picks) | 20 |
| 3 | 10 | 20 (Games 1–2 picks) | 30 |
| 4 | 10 | 30 (Games 1–3 picks) | 40 |
| 5 | 10 | 40 (Games 1–4 picks) | 50 |

Riot's own wording (LoL Esports, "Looking Ahead: LoL Esports 2025"):

> "Once a champion is selected, it becomes unavailable for both teams for
> the remainder of the series."

LCS Rulebook V2.2, §9.4 (April 2026, official Riot league rulebook):

> "In Fearless, Champions that are picked by a Team may not be used again in
> the duration of that Match for either Team. For example, if A Team selects
> Aatrox, Sejuani, Orianna, Xayah and Rakan in their pick ban of Game 1 of the
> Bo3 (or Bo5) Match, Team A and Team B will not be able to use any of the
> previously selected Champions for the remainder of the Match, regardless of
> win or loss each Game."

And §9.4.1:

> "Picks and Bans will follow the standard Snake Draft Mode. Champions banned
> via this process are available for Teams to select in following Games
> (unless otherwise banned via Fearless)."

And §2.1.5: "All Matches in the LCS will be played as a Fearless Draft."

Rules that follow from the above:

- **Picks only.** A champion that was only *banned* in Game 1 can be picked in
  Game 2. A champion that was *picked* is gone for the rest of the series
  even if its team lost that game.
- **Reset per series.** The lock ends when the match ends; the next opponent
  starts from the full roster.
- **Bo1 exempt.** Fearless needs a series. At Worlds 2025/2026 the Swiss-stage
  Bo1 games used standard draft; Fearless applied to Swiss Bo3s (rounds 3+),
  quarterfinals, semifinals and the final.
- **Side / pick order is separate.** In 2026 some leagues (e.g. LCK) added a
  "First Selection" rule: the team with First Selection chooses side *or*
  draft order, not both. This does not change the Fearless lock itself.
  (Secondary source: clip.dor.gg Fearless guide, Nov 2026.)

## Soft vs Hard — which league used which, when

| Period | Variant | Where | Source |
|--------|---------|-------|--------|
| Summer 2022 | (origin) Fearless debuts | LDL (China developmental league) | esports.gg / Dignitas |
| Summer 2024 | **Soft** Fearless (lock applies only to the team that picked the champion; the enemy may still pick it once) | **LPL group stage only** (first tier-1 use); also LCK Challengers & NACL (tier 2) | esports.gg; Dignitas; Esports Insider (LPL format change, Apr 2024) |
| Split 1 2025 → present | **Full / Hard** Fearless (lock applies to both teams) | **All tier-1 leagues**: LCK, LPL, LEC, LTA (Americas), LCP — plus First Stand 2025, MSI 2025, Worlds 2025 | lolesports.com "Looking Ahead: LoL Esports 2025"; lolesports.com "LoL Esports in 2025" ("Full Fearless Draft in Split 1"); Riot announcement Mar 2025 (Fearless extended for remainder of 2025, all regions + MSI + Worlds) |
| 2026 season | **Full / Hard** Fearless | All tier-1 leagues (LCK, LPL, LEC, LCS, LCP, CBLOL — note LTA was discontinued; LCS and CBLOL returned as independent leagues in 2026), First Stand 2026 (São Paulo, 16–22 Mar), MSI 2026, Worlds 2026 | Announced at Worlds 2025 by Chris Greeley (Global Head of LoL Esports) — Esports Insider, Nov 2025; Hotspawn interview Nov 2025; Worlds 2026 format coverage (Full Fearless in every Bo3/Bo5) |
| 2027 | **Full / Hard** Fearless | LEC 2027 already confirmed (Winter Split starts 15 Jan 2027) | RiftDaily, Nov 2026 |

So for DraftLens: **model one rule only — Hard Fearless — for all 2025–2026
pro data.** Soft Fearless is a historical footnote (LPL Summer 2024) and a
possible "what-if" toggle, not a live variant.

## Exceptions and edge cases (LCS Rulebook V2.2, April 2026)

- **Picking a Fearless-banned champion (§9.4):** "In the event a Player
  picks a champion that was banned via Fearless, the Champion select will be
  immediately remade and the associated Team who made the error may be
  penalized." (Third-party draft tools may be used to run Fearless, §9.4.2.)
- **Bans do not carry over (§9.4.1).** A ban in Game 1 never blocks a pick in
  Game 2.
- **Remakes — no Fearless-specific carve-out exists in the rulebook.** What
  the rulebook does say:
  - *Before Game of Record (GOR)* a game may be remade for a rune/GUI bug,
    technical difficulties, or any circumstance that would permit a restart
    after GOR (§11.5).
  - *After GOR* a restart needs a Terminal Situation or unfair environmental
    conditions (§11.6).
  - A remade game keeps the same runes, skins and summoner spells (§11.7.1).
  - A pre-GOR remake **may preserve picks/bans** ("Controlled Environment",
    §11.7.4); a post-GOR remake retains no settings. If the remake was caused
    by a champion bug, no settings are retained and the champion may be
    disabled for the rest of the day (§11.7.5).
  - Summoner-spell/rune errors: a remake is only available if caused by a
    bug, only before GOR, and "All Champion selections … will remain the
    same" (§11.1.9).
  - Chronobreak (§11.1–11.4) rolls a game back to a dead-ball state after a
    bug; it does not by itself change draft locks.
  - **Modelling note (interpretation, not a quoted rule):** treat only
    *completed* (GOR) games as creating Fearless locks. A voided/remade
    game's picks never became picks of a completed game, and a pre-GOR
    remake that preserves picks/bans replays the same picks anyway.
- **New champions / competitive patch (§2.7):** leagues play on a fixed
  competitive patch; a patch can land mid-series and the games already played
  stand (general tournament policy; confirmed in third-party policies, not in
  the quoted LCS sections — treat as background, not a cited rule).

## Empirical cross-check from the bundled dataset

The M1 sample (`dataset/matches-sample.json`, 2,666 real pro games, 2026)
was checked for Fearless consistency: across **907 multi-game series
(2,512 games) there are 0 cases of a champion being picked twice inside one
series**. This is exactly what Hard Fearless predicts, and it is independent
confirmation from match data rather than from rule text.

## Patch & champion roster (verified 1 Dec 2026)

- **Live patch at build time: 26.23** (released 17–18 Nov 2026; notes on
  leagueoflegends.com). Verified via Data Dragon:
  `https://ddragon.leagueoflegends.com/api/versions.json` lists `16.23.1`
  first on 1 Dec 2026 (Data Dragon versions are `16.x` = game patch `26.x`).
- **Patch 26.24** was previewed on 1 Dec 2026 as the last patch of 2026
  (Insider Gaming) but was **not yet live** at research time — Data Dragon
  still listed 16.23.1 as latest. Do not hard-code 26.24 as current.
- **Worlds 2026 was played on patch 26.20** (Data Dragon 16.20): 98 of the
  110 Worlds games in the M1 sample are on patch 16.20.
- **Champion roster: 173 champions** (counted from Data Dragon 16.23.1
  `champion.json`, 1 Dec 2026; includes the newest champions Yunara, Zaahen,
  Mel, Ambessa, Aurora). With 173 champions, a full Bo5 locks 40 of them
  (23%) via Fearless, and 50 (29%) are unavailable in Game 5 including bans.

## Sources

Primary (Riot / official league):

1. Riot Games — "Looking Ahead: LoL Esports 2025" (Fearless Draft
   announcement, Split 1 all regions + First Stand):
   https://lolesports.com/en-US/news/looking-ahead-lol-esports-2025
2. Riot Games — "LoL Esports in 2025" (Full Fearless Draft in Split 1):
   https://lolesports.com/en-AU/news/lol-esports-in-2025
3. Riot Games — LCS Rulebook V2.2 (April 2026), §2.1.5, §9.4, §9.4.1,
   §11.1.9, §11.5–11.7 (official PDF via Riot's CDN):
   https://cdn.sanity.io/files/dsfx7636/news_live/0064217ac83ff739c294fd98b1a20caf094a4688.pdf
4. Riot Games — "Build with Official League of Legends Esports Data"
   (GRID Open Access announcement, 12 Nov 2026):
   https://lolesports.com/en-US/news/build-with-official-league-of-legends-esports-data
5. Riot Games — League of Legends Patch 26.23 Notes (17 Nov 2026):
   https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-23-notes/
6. Riot Data Dragon — versions + champion data (live check 1 Dec 2026):
   https://ddragon.leagueoflegends.com/api/versions.json
   https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/champion.json

Secondary / trade press (used only where marked):

7. Esports Insider — "Fearless Draft returns in the League of Legends 2026
   season" (Nov 2025, Greeley confirmation at Worlds 2025):
   https://esportsinsider.com/2025/11/fearless-draft-returns-league-of-legends-2026
8. Dot Esports — "Fearless Draft is here to stay" (Greeley interview, 2025
   extension to all regions + MSI + Worlds):
   https://dotesports.com/league-of-legends/news/fearless-draft-is-here-to-stay-overwhelmingly-positive-feedback-says-riots-global-head-of-lol-esports
9. esports.gg — "Fearless Draft explained" (Soft vs Hard; LPL Summer 2024
   Soft; LDL 2022 origin):
   https://esports.gg/news/league-of-legends/fearless-draft-in-lol-esports-explained/
10. Dignitas — "Is Fearless the Future?" (LPL Soft Fearless, 2024):
    https://dignitas.gg/articles/is-fearless-the-future-league-s-newest-competitive-format
11. Esports Insider — "LPL undergoes significant format change for 2024
    Summer Split" (Apr 2024):
    https://esportsinsider.com/2024/04/lpl-format-change-2024-summer-split
12. Hotspawn — "Worlds 2026 Heads To Texas And New York" + Greeley interview
    (Fearless returns for 2026):
    https://www.hotspawn.com/league-of-legends/news/worlds-2026-texas-new-york
13. clip.dor.gg — "What Is Fearless Draft in LoL? Rules Explained (2026)"
    (Worlds 2026 Bo3/Bo5 scope, First Selection 2026):
    https://clip.dor.gg/en/blog/lol-fearless-draft
14. Insider Gaming — "LoL Patch 26.24 Preview: The Last Patch of 2026"
    (1 Dec 2026): https://insider-gaming.com/lol-patch-26-24-preview-the-last-patch-of-2026/
15. Racoon.gg — "LoL Worlds 2026 Meta: Patch 26.20 Tier List & Fearless
    Draft": https://racoon.gg/league-of-legends/blog/worlds-2026-meta-patch-26-20-tier-list-fearless-draft

## Open questions for M2+ (not blockers)

- Does the 2027 season keep the same rulebook wording (LEC 2027 already
  confirms Fearless + First Selection return; other leagues' 2027 rulebooks
  were not yet published at research time)?
- Exact per-league 2026 rulebook PDFs (LCK/LPL/LEC) were not pulled — the LCS
  rulebook + Riot's global announcements agree with each other, and the
  dataset check (0 repeats in 907 series) corroborates them, so this is a
  documentation gap, not a rule uncertainty.
