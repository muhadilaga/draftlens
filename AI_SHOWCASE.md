# DraftLens — AI-Powered Workflow Story

**Project:** DraftLens — LoL Macro Scouting & Fearless Draft Command Center
**Hackathon:** Cloud9 x JetBrains 2026 — Category 2: LoL Macro Scouting & Draft Management
**Author:** Muhammad Adilaga (solo entry) — [github.com/muhadilaga](https://github.com/muhadilaga)
**Repository:** https://github.com/muhadilaga/draftlens
**Live demo:** https://draftlens-virid.vercel.app/
**Submission deadline:** 13 January 2027, 02:00 WIB

This document tells the story of how DraftLens was built — not by a human
typing every line, and not by an AI working unsupervised, but by an
AI-agent workflow with a human making the decisions and checking every
milestone. Every claim below is traceable to a commit in the repository
history; the commit hashes are given in §7.

---

## 1. What DraftLens is

DraftLens is a draft command center for professional League of Legends
Fearless series (BO3 / BO5). It tracks picks and bans game by game and
enforces the Fearless rule — champions picked in earlier games of a series
cannot be picked again — so a coach stops tracking locks on a spreadsheet
and starts thinking about macro. On top of the draft board it adds
scouting computed from 2,666 real professional matches (Oracle's Elixir
2026): per-team tendency analytics, tendency-based counter-strategy
cards, a macro context panel, and a live win-rate predictor. Every number
in the app carries its sample size (n). The stack is Next.js 14 +
TypeScript + Tailwind on the front end, with a scikit-learn logistic
regression model whose coefficients are exported to JSON and run as pure
TypeScript inference in the browser — no Python at runtime, no live data
feed, no API key. The app works fully offline on its bundled dataset and
is deployed on Vercel.

---

## 2. How the AI workflow ran: M1–M4

The build was organised as four milestones, each delivered by a main
agent (Muse) coordinating milestone-scoped subagents, with the human
reviewing and approving each milestone before the next one started. The
agent did the research, scaffolding, implementation, testing and
documentation; the human made the decisions and verified the result.
Nothing was committed without a review gate.

### M1 — Scaffold + draft engine + research (1 Dec 2026)

- **Agent:** scaffolded the Next.js 14 + TypeScript + Tailwind app and
  wrote the Fearless draft engine as pure functions
  (`src/lib/draft-engine/`): series creation, pick/ban validation,
  game-winner recording, lock accumulation, and BO3/BO5 win conditions —
  with 19 unit tests, all green.
- **Agent research:** read the Fearless Draft rules from primary sources
  — Riot's "Looking Ahead: LoL Esports 2025" and "LoL Esports in 2025"
  on lolesports.com, and the LCS Rulebook V2.2 (April 2026). The research
  established that 2026 uses **Full (Hard) Fearless** in every tier-1
  league and Riot international event: once a champion is picked by
  *either* team, it is unavailable to *both* teams for the rest of the
  series, while bans never carry over. Soft Fearless (lock applies only
  to the team that picked) was a historical variant used only by the LPL
  group stage in Summer 2024. The engine therefore defaults to Hard
  Fearless and keeps Soft only as a "what-if" toggle.
- **Agent data curation:** downloaded the 2026 Oracle's Elixir match CSV
  (79,888,679 bytes; 119,484 rows; 9,957 games) and curated a sample of
  2,666 tier-1 + Riot-international games, 14 Jan – 14 Nov 2026
  (`data/matches-sample.json`, ~3.06 MB). Eight games were excluded for
  empty pick/ban fields; EWC 2026 and tier-2/academy leagues were
  deliberately excluded and the exclusions documented.
- **Human:** chose the Cloud9 x JetBrains hackathon (Category 2) after
  the agent researched three hackathons, and approved the DraftLens
  concept. Reviewed M1 before M2 started.
- **Commits:** `dc50377` (scaffold + engine), `1513053` (dataset +
  research docs, default Fearless mode set to hard).

### M2 — Roster, tendency analytics, win-rate model, dashboard v1 (1 Dec 2026)

- **Agent:** built the full 173-champion roster from Riot Data Dragon
  patch 26.23.1 (verified 1 Dec 2026); computed tendency aggregates from
  the 2,666 games with a pure-Node build script
  (`scripts/build-analytics.mjs`) and a test suite that recomputes every
  aggregate from the raw JSON and compares it against the precompute;
  trained the win-rate model (see §4); and assembled dashboard v1.
  Test count grew to 84, all green.
- **Human:** reviewed the M2 dashboard and the model numbers before M3.
- **Commit:** `2d79b46`.

### M3 — Counter-strategy cards, macro panel, methodology (1–2 Dec 2026)

- **Agent:** built tendency-based counter-strategy cards and the macro
  context panel, and wrote the consolidated 535-line methodology
  (`docs/methodology.md`) covering data provenance, the Fearless rules,
  analytics definitions, the model, its limits, and reproducibility.
  The counter cards were deliberately built from observed tendencies
  only — never from the win-rate model (see §4).
- **Human:** reviewed M3, including the honest model disclosure.
- **Commit:** `e638b2d`.

### M4 — Judge-flow verification, final README, demo video (2 Dec 2026)

- **Agent:** verified the judge flow end to end on the live Vercel site
  (draft board, tendency dashboard, counter cards, macro panel, win-rate
  panel with its "Model lemah" label), finalised the README, and recorded
  the demo video: a real BO3 Game 1 draft plus a Game 2 Fearless-lock
  demonstration, driven by Playwright against the live site, with
  Indonesian captions — 102 seconds (1:42), within the 3-minute limit.
  The video file lives in the workspace (`draftlens-demo/
  draftlens-demo.mp4`) and is uploaded to YouTube for the Devpost
  submission; it is not committed to the repository.
- **Human:** deployed the site to Vercel himself via dashboard import
  (the agent's CLI was not authenticated on the build VM), reviewed the
  video, and owns the Devpost submission.
- **Commits:** `1eddaf9` (live demo URL), `7ae5a53` (final README +
  judge-flow verification).

---

## 3. Tools and what each one actually did

| Tool | Role in this build |
|---|---|
| **Muse (main agent) + milestone subagents** | Planned each milestone, wrote the code, tests and docs, ran the verification passes, and reported results for human review. Subagents were scoped per milestone so each handoff carried a one-sentence done-criteria and a read-back of real status, not a progress spinner. |
| **Playwright (Python)** | Drove the live site for verification and for the demo recording: a smoke script (`draftlens-demo/smoke.py`) asserted the live page's title, panels and champion buttons, and a recording script (`draftlens-demo/record.py`) performed the real BO3 draft interaction while logging caption timestamps. |
| **scikit-learn 1.9.1** | Trained the logistic-regression win-rate model (`scripts/train_winrate.py`, `random_state = 42` throughout, reproducible). No hyperparameter search — with n = 2,666 and 157 features, tuning would mostly fit noise. |
| **Data Dragon 16.23.1** | Source of the 173-champion roster and patch 26.23 reference data. |
| **Oracle's Elixir** | Source of all match data: the 2026 CSV, free for analysts, commentators and fans. The only data source; no GRID account or key was created and no GRID data is used anywhere. |
| **Next.js 14 + TypeScript + Tailwind** | The application itself; the model runs as exported JSON coefficients read by pure TypeScript inference (`src/lib/winrate/predict.ts`). |
| **vitest** | Test runner: 84 tests across 4 suites (draft engine 19, roster 7, analytics 46, win-rate 12), all green at the final run. |
| **Vercel** | Hosting. Deployed by the human via dashboard import; the live URL is https://draftlens-virid.vercel.app/. |

---

## 4. The honest finding: the win-rate model is weak — and that is part of the story

The win-rate model was trained on draft composition only (signed one-hot
champion features + a single linear patch term, 157 features total) over
2,666 games. Its results, reported by the agent without softening:

| Split | Model | Majority baseline ("always blue") |
|---|---|---|
| Test (stratified 80/20, n = 534) | **56.74%** | **56.04%** |
| Time-based split (train ≤ 20 Aug 2026, test ≥ 21 Aug 2026, n = 534) | **56.18%** | **57.68%** |
| Train (n = 2,132) | 64.45% | — |

Read plainly: the model beats "always predict blue" by only +0.70
points on a random split, and scores **below** the baseline on the
time-based split — the split that matters for future patches. Train
accuracy (64.45%) is far above test, i.e. the model overfits. Draft
composition alone, at this sample size, carries very little predictive
signal; execution, players and in-game events dominate. The largest
coefficients are noise from rare picks (e.g. Mordekaiser −1.13 on 8
picks, Vel'Koz +1.12 on 4 picks).

This is where the agent-plus-human workflow earned its keep. The agent
reported the numbers as they were instead of presenting 56.74% as a
success, the UI labels the model "Model lemah" next to its baseline at
all times, and the M3 counter-strategy cards were deliberately built on
observed tendencies with large n — not on model coefficients. The
methodology documents the failure modes in full
(`docs/methodology.md` §5–§7, `docs/methodology-winrate.md`), including
the instruction never to quote the 56.74% test figure without the 56.04%
baseline beside it, and never to present the 64.45% train figure as
performance at all. An agent workflow that hides a weak model would have
produced a shinier submission; this one produced an honest one.

---

## 5. JetBrains — an honest note

WebStorm was **not** available on the build VM, so the code in this
repository was written by the agent in that VM — not inside WebStorm.
What is true, and what this submission claims, is narrower: the repo
ships a `.idea/` project skeleton (committed in `dc50377`) so the project
is recognised by WebStorm out of the box, and the author opens and
verifies the project in WebStorm on his own PC once the JetBrains trial
code (All Products Pack + AI Ultimate) arrives by email (~8 Dec 2026).
No claim is made here that WebStorm was used to write the code.

---

## 6. What the human did vs. what the agent did

| | Human (Muhammad Adilaga) | Agent (Muse + subagents) |
|---|---|---|
| Decisions | Chose Cloud9 x JetBrains after a 3-hackathon comparison; approved the DraftLens concept | Researched the options and presented them |
| Rules & data | — | Read Riot primary sources; curated the Oracle's Elixir dataset; documented every exclusion |
| Code | Writes his own code on his own projects by rule; here he reviewed every milestone and owns the submission | Scaffolded, implemented, tested and documented M1–M4 |
| Model | Reviewed and accepted the honest "weak model" disclosure | Trained, evaluated, and reported the weak result without inflating it |
| Deploy | Deployed to Vercel via dashboard import; owns the Devpost submission | Verified the live site end to end (Playwright smoke + judge-flow pass) |
| Video | Reviewed the final video | Recorded it with Playwright against the live site, captioned it |
| JetBrains | Opens and verifies the project in WebStorm on his PC after the trial code arrives (~8 Dec) | Committed the `.idea/` skeleton |

---

## 7. Verifiable evidence

Every claim in this document maps to a commit or a file. Clone the repo
and check:

- `dc50377` — M1: Next.js 14 scaffold + Fearless draft engine (soft/hard
  modes) + 19 tests + `.idea/` skeleton.
- `1513053` — M1: curated dataset (2,666 pro matches, Oracle's Elixir
  2026) + Fearless research docs; default Fearless mode set to hard.
- `2d79b46` — M2: full 173-champion roster (Data Dragon 26.23) +
  tendency analytics + win-rate model + dashboard v1.
- `e638b2d` — M3: tendency-based counter-strategy cards + macro context
  panel + final 535-line methodology.
- `1eddaf9` — Live demo URL filled in (draftlens-virid.vercel.app).
- `7ae5a53` — M4: final README + judge-flow verification.

Key files:

- `src/lib/draft-engine/` — pure-function Fearless engine + tests
  (`engine.ts`, `champions.ts`, `engine.test.ts`, `champions.test.ts`).
- `src/lib/analytics/` — tendency aggregates + tests
  (`index.ts`, `aggregates.json`, `analytics.test.ts`).
- `src/lib/winrate/` — logistic-regression model + inference + tests
  (`model.json`, `predict.ts`, `predict.test.ts`).
- `docs/methodology.md` — full methodology, including the honest model
  evaluation and all limitations.
- `docs/methodology-winrate.md` — win-rate model detail.
- `data/README.md` — dataset provenance, scope, exclusions.
- `docs/fearless-draft-rules.md` — Fearless rule research from Riot
  primary sources.
- `scripts/train_winrate.py` — reproducible training
  (`random_state = 42`); `scripts/build-analytics.mjs` — aggregate
  rebuild (pure Node, no dependencies).

Reproduce it yourself:

```bash
npm install
npm test          # vitest — 84 tests
npm run build     # production build (must pass before pushing)
node scripts/build-analytics.mjs   # regenerate aggregates from the dataset
```

---

*DraftLens was built in two days (1–2 Dec 2026) by one human and an
AI-agent workflow. The agent did the bulk of the work; the human made
the decisions, reviewed every milestone, deployed the site, and kept the
claims honest — including the one claim that would have been easiest to
inflate.*
