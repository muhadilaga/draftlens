# DraftLens — LoL Macro Scouting & Fearless Draft Command Center

**Hackathon:** Cloud9 x JetBrains 2026 — **Category 2: LoL Macro Scouting & Draft Management**
**Live demo:** https://draftlens-virid.vercel.app/
**Devpost submission deadline:** 13 January 2027, 02:00 WIB
**Author:** Muhammad Adilaga ([@muhadilaga](https://github.com/muhadilaga))

DraftLens is a draft command center for League of Legends Fearless series
(BO3 / BO5). It tracks picks and bans game by game, enforces the Fearless
rule — champions picked in earlier games of the series can't be picked again —
and keeps the series score and game history in one place, so coaches and
analysts can focus on macro decisions instead of spreadsheets.

On top of the draft board, DraftLens adds scouting from real pro data:
tendency analytics, tendency-based counter-strategy cards, and a macro
context panel — all computed from 2,666 real professional matches
(Oracle's Elixir 2026). Every number carries its sample size (n).

## Status: M1–M3 ✅ — M4 in progress

- [x] **M1** — Next.js 14 + TypeScript + Tailwind scaffold, Vercel-ready;
  pure-function draft engine (`src/lib/draft-engine/`) with unit tests;
  minimal working draft board page
- [x] **M2** — Full 173-champion roster (Data Dragon patch 26.23) + tendency
  analytics from 2,666 pro matches + honest win-rate model + dashboard v1
  (84 tests green)
- [x] **M3** — Tendency-based counter-strategy cards + macro context panel +
  final methodology ([docs/methodology.md](docs/methodology.md))
- [ ] **M4** — Judge-flow verification on the live site, final README, demo
  video (≤ 3 min), Devpost submit

## Features

- **Fearless draft board (BO3 / BO5):** pick/ban tracking per game, series
  score, game history; soft and hard Fearless modes (see below).
- **Full champion roster:** 173 champions, Data Dragon patch 26.23, with
  search/filter on the board.
- **Tendency analytics:** pro pick/ban/first-pick/first-ban tendencies per
  team from 2,666 Oracle's Elixir 2026 matches — every figure shows its n.
- **Counter-strategy cards:** for each team, the most first-picked, most
  picked, most banned, and most first-banned champions — computed from
  observed tendencies only, never from the win-rate model, and only for
  champions still available in the running series (Fearless-locked or
  already-used champions are excluded).
- **Macro context panel:** game duration, kills per game, and per-game-in-
  series aggregates — only what the dataset's columns actually support.
- **Win-rate model (labelled weak — see below):** a logistic-regression
  model on draft features, shown with its baseline next to it at all times.

## The win-rate model is weak — read this first

The model is **not** accurate, and DraftLens says so in the UI itself
("Model lemah"). Full numbers and method:
[docs/methodology.md](docs/methodology.md) (§5, §6).

| Split | Model | Majority baseline |
| --- | --- | --- |
| Test (stratified 80/20, n = 534) | **56.74%** | **56.04%** |
| Time-based split (train ≤ 20 Aug 2026, test ≥ 21 Aug 2026, n = 534) | **56.18%** | **57.68%** |
| Train | 64.45% | — |

Plainly: the model barely beats the baseline on a random split and scores
**below** the baseline on the time split — the split that matters for future
patches. The UI shows the rounded figures (test 56,7% vs baseline 56,0%)
with the same "Model lemah" label and the warning to treat it as a rough
signal, not an accurate prediction. Counter-strategy cards deliberately do
**not** use this model; they use observed tendencies only. Do not quote the
56.74% test figure without the 56.04% baseline next to it.

## Fearless Draft — both variants supported

Tournament rulebooks differ on what "Fearless" locks, so DraftLens does **not**
assume one variant. The mode is an explicit series configuration
(`fearlessMode: 'soft' | 'hard'`):

| Mode | Rule |
| --- | --- |
| `soft` | A champion is locked only for the team that picked it in an earlier game. The opposing team may still pick it. |
| `hard` | A champion picked in an earlier game is locked for **both** teams. |

In both modes, only **picks** lock a champion — bans never carry over to the
next game. The pick/ban board resets every game; the lock pool and the series
score persist until the series ends (BO3: first to 2 wins, BO5: first to 3).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # vitest — 84 tests (draft engine, roster, win-rate, analytics)
npm run build    # production build (must pass before pushing)
```

Requires Node 18+ (developed on Node 24). No environment variables are needed.

## Deploy

Live at https://draftlens-virid.vercel.app/ (Vercel). Vercel-ready: import the
repo at [vercel.com/new](https://vercel.com/new) — no custom build settings
needed (`npm run build`).

## Repo structure

```
draftlens/
├── .idea/                          # JetBrains project skeleton (WebStorm)
├── data/
│   ├── matches-sample.json         # Curated sample of the 2,666 pro matches
│   └── README.md                   # Dataset notes (Oracle's Elixir 2026)
├── docs/
│   ├── methodology.md              # Full methodology (535 lines): data, model,
│   │                               #   evaluation, honest limits
│   ├── methodology-winrate.md      # Win-rate model detail
│   ├── fearless-draft-rules.md     # Fearless rule variants
│   └── grid-access.md              # GRID access notes (optional stretch)
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Root layout + metadata
│   │   └── page.tsx                # Draft board + dashboard (client component)
│   └── lib/
│       ├── draft-engine/           # Pure functions: createSeries, pick/ban,
│       │   │                       #   recordGameWinner, locks, win conditions
│       │   ├── types.ts            # Series/Game state, FearlessMode, Champion
│       │   ├── engine.ts
│       │   ├── champions.ts        # Full 173-champion roster (Data Dragon 26.23)
│       │   └── *.test.ts           # Vitest suites (19 + 7 tests)
│       ├── analytics/              # Tendency aggregates from 2,666 matches
│       │   ├── aggregates.json     # Precomputed aggregates (with n per figure)
│       │   └── analytics.test.ts   # 46 tests
│       └── winrate/                # Logistic-regression win-rate model
│           ├── model.json          # Trained coefficients
│           ├── predict.ts
│           └── predict.test.ts     # 12 tests
├── package.json
└── README.md
```

### Engine API (quick reference)

```ts
import { createSeries, pickChampion, banChampion, recordGameWinner } from '@/lib/draft-engine';

let series = createSeries('BO3', 'hard');          // BO3, hard Fearless
let r = banChampion(series, 'blue', 'ahri');       // { ok, state } | { ok: false, error, state }
if (r.ok) series = r.state;
r = pickChampion(series, 'blue', 'zed');
if (!r.ok) console.error(r.error);                 // validation errors are messages, not throws
series = recordGameWinner(series, 'blue').state;   // locks picks, advances or ends the series
```

Every engine function is pure: it returns a new state and never mutates its
input, so the UI can keep the series in React state and time-travel if needed.

## JetBrains / WebStorm

The repo ships a minimal `.idea/` skeleton so the project is recognised by
WebStorm out of the box. **Note:** no JetBrains IDE is installed on the build
VM used for M1–M3, so WebStorm integration was not verified here — the project
owner will open and verify it in WebStorm on their own PC once the JetBrains
trial code arrives by email (~8 Dec 2026).

## License

MIT — see [LICENSE](LICENSE).
