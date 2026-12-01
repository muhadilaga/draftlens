# DraftLens — LoL Macro Scouting & Fearless Draft Command Center

**Hackathon:** Cloud9 x JetBrains 2026 — **Category 2: LoL Macro Scouting & Draft Management**
**Devpost submission deadline:** 13 January 2027, 02:00 WIB
**Author:** Muhammad Adilaga ([@muhadilaga](https://github.com/muhadilaga))

DraftLens is a draft command center for League of Legends Fearless series
(BO3 / BO5). It tracks picks and bans game by game, enforces the Fearless
rule — champions picked in earlier games of the series can't be picked again —
and keeps the series score and game history in one place, so coaches and
analysts can focus on macro decisions instead of spreadsheets.

## Status: M1 — scaffolding + draft engine ✅

- [x] Next.js 14 + TypeScript + Tailwind scaffold, Vercel-ready
- [x] Pure-function draft engine (`src/lib/draft-engine/`) with unit tests
- [x] Minimal working draft board page (`src/app/page.tsx`)
- [ ] M2 — UI polish, full champion roster (Data Dragon sync), scouting data
- [ ] M3 — macro analytics (win-rate predictor, tendency cards), video, Devpost submit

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
npm test         # vitest — draft engine unit tests
npm run build    # production build (must pass before pushing)
```

Requires Node 18+ (developed on Node 24). No environment variables are needed
for M1.

## Deploy

Vercel-ready: import the repo at [vercel.com/new](https://vercel.com/new) —
no custom build settings needed (`npm run build`).

## Repo structure

```
draftlens/
├── .idea/                          # JetBrains project skeleton (WebStorm)
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Root layout + metadata
│   │   └── page.tsx                # M1 draft board (client component)
│   └── lib/
│       └── draft-engine/
│           ├── types.ts            # Series/Game state, FearlessMode, Champion
│           ├── engine.ts           # Pure functions: createSeries, pick/ban,
│           │                       #   recordGameWinner, locks, win conditions
│           ├── champions.ts        # Sample champion roster (M1 subset)
│           ├── index.ts            # Barrel export
│           └── engine.test.ts      # Vitest suite (19 tests)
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
VM used for M1, so WebStorm integration was not verified here — the project
owner will open and verify it in WebStorm on their own PC once the JetBrains
trial code arrives by email (~8 Dec 2026).

## License

MIT — see [LICENSE](LICENSE).
