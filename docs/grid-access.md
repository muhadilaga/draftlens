# GRID Access Assessment (DraftLens M1)

Researched 1–2 Dec 2026. **No account was created, no key was generated, no
money was spent.** Everything below is from public pages and announcements.

## Verdict

**LAYAK DICOBA di M1 sebagai jalur opsional (stretch), BUKAN sebagai sumber
data utama. Dataset ter-bundle (Oracle's Elixir, lihat `dataset/README.md`)
tetap menjadi sumber data primer.**

Reason in one line: as of Nov 2026 there is a genuinely free, self-serve
GRID tier, but it is a **live-feed API** (5-minute delay) whose announced
coverage starts with **Worlds 2026 only** — it is not a historical bulk
dataset, so it cannot supply the offline training data DraftLens needs for
M1. The app must work fully offline on the bundled data, with GRID as an
optional live-data upgrade later.

## What changed in November 2026

On 12 Nov 2026 Riot Games announced **Riot Games Open Access powered by
GRID**, with sign-ups opening 14 Nov 2026. This is new: before this, GRID's
official LoL data was effectively commercial-only (teams, betting, media
partners). Key facts from Riot's announcement and GRID's landing page:

- **Free tier exists, self-serve:** "Sign in. Get a key. Build." — create an
  account on GRID's portal, generate your own API key, follow the docs. No
  application form, no sales call, no payment for the Open Access tier.
- **Who qualifies:** students, academics/researchers, hobbyist developers,
  early-stage projects. You declare your category and intended use at
  registration. A hackathon project by a student/fresh graduate fits the
  stated audience.
- **What's inside:** Central Data Feed + Series State API (including
  Loopfeed), for **LoL Esports and VALORANT Esports**, under one key.
- **Live data is delayed 5 minutes** "to protect game integrity". Delay does
  not affect granularity.
- **Non-commercial only.** No use in a commercial product on this tier; no
  betting or gambling use (confirmed at registration). A commercial licence
  is custom-priced via GRID Sales, for broadcast-speed data.
- **Support is community-only:** documentation + GRID Developers Discord. No
  dedicated / 1-to-1 support, and Sales cannot help with Open Access sign-up
  or technical questions.
- **First event: Worlds 2026** ("Worlds 2026 will be the first event
  available through the portal", Riot). The announcement does **not** list
  which other leagues or events will be added, and does **not** publish rate
  limits.

## What we could NOT verify (gaps — do not assume)

- **No historical bulk data advertised.** Nothing in the announcement or the
  landing page promises a downloadable archive of past matches. The products
  named (Central Data Feed, Series State API, Loopfeed) are live/series-state
  feeds. Treat Open Access as **live-only unless the docs say otherwise**.
- **Coverage beyond Worlds 2026 is unlisted.** Whether LCK/LPL/LEC 2026
  splits, MSI, or 2027 leagues are/will be available is not published.
- **No rate limits, quotas, or key-expiry terms published** on the pages
  checked. The docs site (docs.grid.gg) could not be read by the text
  fetcher in this pass (page returned no extractable content) — the docs
  need a live-browser read in M1 before any integration decision.
- **Sign-up friction is untested** (by design — no account was created).
  Unknowns: email verification, identity/category declaration wording,
  whether the portal is fully open or wait-listed in practice.

## What M1 should do

1. **Primary: ship on the bundled Oracle's Elixir dataset.** It is real,
   complete for 2026 tier-1 + internationals, offline, and already curated
   (see `dataset/README.md`). Nothing in M1 depends on GRID.
2. **Optional stretch (needs the user's own action):** the user creates a
   Riot Games Open Access account themself at
   https://grid.gg/riot-open-access/ (link "Get your free API key" →
   riot.grid.gg), declares the hackathon/learning use, and generates a key.
   The agent must never create this account or hold the key in chat; the key
   belongs in the user's own credential flow if M1 ever wires it in.
3. **Before writing any GRID code:** read the docs at docs.grid.gg in a live
   browser, confirm (a) whether any historical/series-replay endpoint
   exists, (b) which events are actually available, (c) rate limits, and
   (d) the exact auth method. If any of (a)/(b) is "live Worlds 2026 only",
   GRID stays a demo-only live feed for the hackathon, not a data source.
4. **Do not design around broadcast-speed data.** The free tier is delayed
   5 minutes by design; the commercial licence is custom-priced and out of
   scope for a hackathon.

## Sources

- GRID — "Riot Games Open Access powered by GRID" (landing page, read
  1 Dec 2026): https://grid.gg/riot-open-access/
- Riot Games / LoL Esports — "Build with Official League of Legends Esports
  Data" (12 Nov 2026):
  https://lolesports.com/en-US/news/build-with-official-league-of-legends-esports-data
- Inven Global — "Riot Games and GRID open official LoL and VALORANT esports
  data to the community for free" (17 Nov 2026):
  https://www.invenglobal.com/articles/28744/riot-games-and-grid-open-official-lol-and-valorant-esports-data-to-the-community-for-free
- Universal Esports — "Riot Open Access: Free LoL & VALORANT Esports Data"
  (Nov 2026):
  https://universalesport.com/blog/riot-open-access-grid-free-esports-data-indian-developers
- GRID — "What is GRID Open Access? A Brief History" (background: the 2022
  programme covered historical CS2/Dota 2 data; the 2026 Riot programme is a
  separate, LoL/VALORANT live-feed offering):
  https://grid.gg/resources/newsroom/what-is-grid-open-access/
