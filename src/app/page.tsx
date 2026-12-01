'use client';

import { useMemo, useState } from 'react';
import {
  banChampion,
  championName,
  createSeries,
  currentGame,
  currentPhase,
  currentTurn,
  isChampionLocked,
  isSeriesOver,
  pickChampion,
  recordGameWinner,
  seriesWinner,
  type FearlessMode,
  type SeriesFormat,
  type SeriesState,
  type Team,
} from '@/lib/draft-engine';
import { CHAMPIONS } from '@/lib/draft-engine/champions';
import { predictWinRate } from '@/lib/winrate/predict';
import aggregatesJson from '@/lib/analytics/aggregates.json';
import type { AnalyticsAggregates } from '@/lib/analytics/types';

const AGGREGATES = aggregatesJson as unknown as AnalyticsAggregates;

/** Blue-side win share in the pro sample: 1,494 / 2,666 games. */
const BASELINE_BLUE_WIN = 1494 / 2666;
const BASELINE_LABEL = '56,0% (1.494/2.666)';

const ROLES = ['Semua', 'Top', 'Jungle', 'Mid', 'ADC', 'Support'] as const;
type RoleFilter = (typeof ROLES)[number];

function pct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

function pct1(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

/** Seconds -> "m:ss", e.g. 1956.8 -> "32:37". */
function fmtDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.round(totalSeconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * DraftLens dashboard v1 (M2, Track D).
 *
 * Keeps the full M1 draft board (series setup, scoreboard, pick/ban
 * boards, Fearless locks, winner recording, series history) and adds:
 * a live win-rate panel (Track C model, shown only with its baseline
 * and weak-model label) and tendency-analytics panels from the
 * precomputed aggregates (Track B, aggregates.json).
 *
 * Honesty rules applied throughout: every analytic number carries its
 * sample size n; filtered views only show breakdowns that exist in the
 * precompute (per-patch and per-team top 5); anything not precomputed
 * per filter is labelled whole-sample instead of being presented as
 * filtered.
 */
export default function Home() {
  const [format, setFormat] = useState<SeriesFormat>('BO3');
  const [fearlessMode, setFearlessMode] = useState<FearlessMode>('hard');
  const [series, setSeries] = useState<SeriesState>(() => createSeries('BO3', 'hard'));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Champion picker controls (full 173-champion roster).
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('Semua');

  // Tendency-analytics filters.
  const [patchFilter, setPatchFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');

  const game = currentGame(series);
  const phase = currentPhase(series);
  const turn = currentTurn(series);
  const over = isSeriesOver(series);
  const winner = seriesWinner(series);

  const usedInGame = useMemo(
    () =>
      new Set([
        ...game.picks.blue,
        ...game.picks.red,
        ...game.bans.blue,
        ...game.bans.red,
      ]),
    [game],
  );

  // Live win-rate prediction for the game in progress. Picks are
  // stored as slug ids; predictWinRate slugifies its inputs, so ids
  // pass through unchanged.
  const prediction = useMemo(
    () => predictWinRate(game.picks.blue, game.picks.red),
    [game],
  );
  const topContributions = useMemo(
    () => prediction.contributions.filter((c) => c.effect !== 0).slice(0, 3),
    [prediction],
  );
  const hasPicks = game.picks.blue.length + game.picks.red.length > 0;

  const filteredChampions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CHAMPIONS.filter(
      (c) =>
        (roleFilter === 'Semua' || c.roles.includes(roleFilter)) &&
        (q === '' || c.name.toLowerCase().includes(q)),
    );
  }, [search, roleFilter]);

  // --- Tendency analytics (whole sample, from aggregates.json) ---
  const topPicked = useMemo(
    () => [...AGGREGATES.champions].sort((a, b) => b.picks - a.picks).slice(0, 10),
    [],
  );
  const topBanned = useMemo(
    () => [...AGGREGATES.champions].sort((a, b) => b.bans - a.bans).slice(0, 10),
    [],
  );
  const topFirstPick = useMemo(
    () => [...AGGREGATES.champions].sort((a, b) => b.first_picks - a.first_picks).slice(0, 5),
    [],
  );
  const topFirstBan = useMemo(
    () => [...AGGREGATES.champions].sort((a, b) => b.first_bans - a.first_bans).slice(0, 5),
    [],
  );
  const topPoolDepth = useMemo(() => AGGREGATES.teams.slice(0, 5), []);

  // Filtered pick/ban views. The precompute stores, per patch and per
  // team, only the top 5 picks/bans — so a filtered view shows top 5,
  // never a fabricated top 10. Patch x team intersections are not
  // precomputed; when both filters are set, both single-filter views
  // are shown side by side, each with its own n.
  const patchView = useMemo(
    () =>
      patchFilter === ''
        ? null
        : AGGREGATES.patches.find((p) => p.patch === patchFilter) ?? null,
    [patchFilter],
  );
  const teamView = useMemo(
    () =>
      teamFilter === ''
        ? null
        : AGGREGATES.teams.find((t) => t.name === teamFilter) ?? null,
    [teamFilter],
  );
  const anyFilterActive = patchFilter !== '' || teamFilter !== '';

  // --- M3: counter-strategy cards (Track A) ---
  // A champion is "available" for a counter card only if it can still
  // be picked in the running series (methodology.md §6.2): not already
  // used in the current game (picked or banned by either side) and not
  // Fearless-locked for either side. In hard mode (the default) a lock
  // covers both sides; in soft mode this is conservative — a champion
  // locked for one side only is still treated as unavailable, because
  // the selected opponent team is not mapped to a side. A card never
  // recommends an unavailable champion: each ranking falls back to the
  // next available champion, and a card type with no available
  // champion is hidden.
  const isChampionAvailable = (id: string): boolean =>
    !usedInGame.has(id) &&
    !isChampionLocked(series, id, 'blue') &&
    !isChampionLocked(series, id, 'red');

  /** Top row of `rows` by `key`, skipping unavailable champions. */
  function topAvailable<T extends { id: string }>(rows: T[], key: (r: T) => number): T | null {
    const sorted = [...rows].sort((a, b) => key(b) - key(a));
    return sorted.find((r) => isChampionAvailable(r.id)) ?? null;
  }

  /** Unfiltered top row of `rows` by `key` (for the hidden-card note). */
  function topUnfiltered<T>(rows: T[], key: (r: T) => number): T | null {
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => key(b) - key(a))[0];
  }

  // Team cards: every figure comes from the selected team's own
  // champion_counters (own picks/bans only) — never from the win-rate
  // model. Win rates shown are observed win rates while the team
  // picked the champion, always with their n.
  const teamCounters = teamView?.champion_counters ?? [];
  const teamCardFirstPick = teamView ? topAvailable(teamCounters, (c) => c.first_picks) : null;
  const teamCardMostPicked = teamView ? topAvailable(teamCounters, (c) => c.picks) : null;
  const teamCardMostBanned = teamView ? topAvailable(teamCounters, (c) => c.bans) : null;
  const teamCardFirstBan = teamView ? topAvailable(teamCounters, (c) => c.first_bans) : null;
  const teamCardLowestWr = teamView
    ? (() => {
        const eligible = teamCounters.filter(
          (c) => c.picks >= 5 && c.win_rate !== null && isChampionAvailable(c.id),
        );
        if (eligible.length === 0) return null;
        return eligible.sort((a, b) => (a.win_rate as number) - (b.win_rate as number))[0];
      })()
    : null;
  // How many "top" recommendations were hidden because their champion
  // is unavailable in the running series.
  const teamHiddenTopCount = teamView
    ? (
        [
          (c: (typeof teamCounters)[number]) => c.first_picks,
          (c: (typeof teamCounters)[number]) => c.picks,
          (c: (typeof teamCounters)[number]) => c.bans,
          (c: (typeof teamCounters)[number]) => c.first_bans,
        ] as const
      ).filter((key) => {
        const top = topUnfiltered(teamCounters, key);
        return top !== null && !isChampionAvailable(top.id);
      }).length
    : 0;

  // Whole-sample cards (no opponent selected): same availability rule.
  const sampleCardMostBanned = topAvailable(AGGREGATES.champions, (c) => c.bans);
  const sampleCardMostPicked = topAvailable(AGGREGATES.champions, (c) => c.picks);
  const sampleCardFirstPick = topAvailable(AGGREGATES.champions, (c) => c.first_picks);
  const sampleCardFirstBan = topAvailable(AGGREGATES.champions, (c) => c.first_bans);
  const sampleHiddenTopCount = (
    [
      (c: (typeof AGGREGATES.champions)[number]) => c.bans,
      (c: (typeof AGGREGATES.champions)[number]) => c.picks,
      (c: (typeof AGGREGATES.champions)[number]) => c.first_picks,
      (c: (typeof AGGREGATES.champions)[number]) => c.first_bans,
    ] as const
  ).filter((key) => {
    const top = topUnfiltered(AGGREGATES.champions, key);
    return top !== null && !isChampionAvailable(top.id);
  }).length;

  function newSeries(f: SeriesFormat, m: FearlessMode) {
    setFormat(f);
    setFearlessMode(m);
    setSeries(createSeries(f, m));
    setError(null);
    setNotice(`New ${f} series created — ${m} Fearless.`);
  }

  function act(
    fn: (s: SeriesState) => { ok: boolean; state: SeriesState; error?: string },
    label: string,
  ) {
    const result = fn(series);
    if (!result.ok) {
      setError(result.error ?? 'Action rejected.');
      setNotice(null);
      return;
    }
    setSeries(result.state);
    setError(null);
    setNotice(label);
  }

  function handleChampionClick(championId: string) {
    if (over || !turn) return;
    if (phase === 'ban1' || phase === 'ban2') {
      act((s) => banChampion(s, turn, championId), `${championName(championId)} banned for ${turn}.`);
    } else {
      act((s) => pickChampion(s, turn, championId), `${championName(championId)} picked for ${turn}.`);
    }
  }

  function handleRecordWinner(team: Team) {
    act(
      (s) => recordGameWinner(s, team),
      `${team === 'blue' ? 'Blue' : 'Red'} takes game ${series.currentGameIndex + 1}.`,
    );
  }

  const phaseLabel: Record<string, string> = {
    ban1: 'Ban Phase 1 (3 bans each)',
    pick1: 'Pick Phase 1 (3 picks each)',
    ban2: 'Ban Phase 2 (2 bans each)',
    pick2: 'Pick Phase 2 (2 picks each)',
    done: 'Draft complete — record the game winner',
  };

  return (
    <main className="mx-auto min-h-screen max-w-5xl p-4 font-sans sm:p-6 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl">DraftLens</h1>
        <p className="mt-1 text-sm text-zinc-500">
          LoL Macro Scouting &amp; Fearless Draft Command Center · Cloud9 x JetBrains 2026,
          Kategori 2
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Data: 2.666 game pro Oracle&apos;s Elixir 2026 (14 Jan–14 Nov 2026), patch
          16.01–16.22; 127 game partial.
        </p>
      </header>

      {/* Series setup */}
      <section className="mb-6 flex flex-wrap items-end gap-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Series format
          </label>
          <div className="mt-1 flex gap-2">
            {(['BO3', 'BO5'] as SeriesFormat[]).map((f) => (
              <button
                key={f}
                onClick={() => newSeries(f, fearlessMode)}
                className={`rounded px-3 py-1 text-sm font-medium ${
                  format === f
                    ? 'bg-blue-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Fearless mode
          </label>
          <div className="mt-1 flex gap-2">
            {(['soft', 'hard'] as FearlessMode[]).map((m) => (
              <button
                key={m}
                onClick={() => newSeries(format, m)}
                className={`rounded px-3 py-1 text-sm font-medium ${
                  fearlessMode === m
                    ? 'bg-blue-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800'
                }`}
              >
                {m === 'soft' ? 'Soft (own team only)' : 'Hard (both teams)'}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={() => newSeries(format, fearlessMode)}
          className="rounded bg-zinc-800 px-3 py-1 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Reset series
        </button>
        <p className="w-full text-xs text-zinc-500">
          Fearless lock: champions picked in earlier games are unavailable — in soft mode only
          to the team that picked them, in hard mode to both teams. Bans never lock.
        </p>
      </section>

      {/* Scoreboard */}
      <section className="mb-6 grid grid-cols-3 gap-2 text-center sm:gap-4">
        <div className="rounded-lg bg-blue-600 p-3 text-white sm:p-4">
          <div className="text-xs uppercase tracking-wide">Blue</div>
          <div className="text-2xl font-bold sm:text-4xl">{series.seriesScore.blue}</div>
        </div>
        <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 p-2 sm:p-4 dark:border-zinc-800">
          <div className="text-sm font-semibold">Game {series.currentGameIndex + 1}</div>
          <div className="text-xs text-zinc-500">
            {over
              ? `${winner === 'blue' ? 'Blue' : 'Red'} wins the series`
              : phaseLabel[phase]}
          </div>
          {!over && turn && (
            <div className="mt-1 text-xs font-medium">
              Turn: <span className={turn === 'blue' ? 'text-blue-600' : 'text-red-600'}>{turn}</span>{' '}
              to {phase.startsWith('ban') ? 'ban' : 'pick'}
            </div>
          )}
        </div>
        <div className="rounded-lg bg-red-600 p-3 text-white sm:p-4">
          <div className="text-xs uppercase tracking-wide">Red</div>
          <div className="text-2xl font-bold sm:text-4xl">{series.seriesScore.red}</div>
        </div>
      </section>

      {/* Feedback */}
      {error && (
        <div className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          <strong>Rejected:</strong> {error}
        </div>
      )}
      {notice && !error && (
        <div className="mb-4 rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200">
          {notice}
        </div>
      )}

      {/* Live win-rate panel (Track C model) */}
      <section className="mb-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="font-semibold">Win-rate live — game berjalan</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Dihitung dari pick Blue vs Red saat ini (model regresi logistik, draft saja — tanpa
          pemain, tim, atau jalannya game). Diperbarui setiap kali pick berubah.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 text-center sm:grid-cols-2 sm:gap-4">
          <div className="rounded-lg bg-blue-600 p-4 text-white">
            <div className="text-xs uppercase tracking-wide">Model: Blue menang</div>
            <div className="text-3xl font-bold sm:text-4xl">{pct1(prediction.blueWinProbability)}</div>
            <div className="text-xs opacity-80">
              {hasPicks ? 'berdasarkan pick saat ini' : 'belum ada pick (draft kosong)'}
            </div>
          </div>
          <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="text-xs uppercase tracking-wide text-zinc-500">
              Baseline: selalu Blue
            </div>
            <div className="text-3xl font-bold sm:text-4xl">{pct1(BASELINE_BLUE_WIN)}</div>
            <div className="text-xs text-zinc-500">Blue menang {BASELINE_LABEL} game pro</div>
          </div>
        </div>
        <div className="mt-3">
          <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full bg-blue-600"
              style={{ width: `${(prediction.blueWinProbability * 100).toFixed(1)}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-xs text-zinc-500">
            <span>0% (Red)</span>
            <span>50%</span>
            <span>100% (Blue)</span>
          </div>
        </div>
        <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <strong>Model lemah:</strong> akurasi test 56,7% vs baseline {BASELINE_LABEL}; pada
          split waktu malah di bawah baseline — anggap sebagai sinyal kasar, bukan prediksi
          akurat.
        </p>
        <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
          3 kontribusi pick terbesar
        </h3>
        {topContributions.length === 0 ? (
          <p className="mt-1 text-sm text-zinc-500">
            Belum ada kontribusi — pick saat ini tidak punya koefisien model (belum pernah
            di-pick di 2.666 game latih, atau belum ada pick).
          </p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm">
            {topContributions.map((c) => (
              <li key={c.championId}>
                • {championName(c.championId)}: {c.effect > 0 ? '+' : ''}
                {c.effect.toFixed(2)} (efek logit) —{' '}
                {c.effect > 0 ? 'menaikkan peluang Blue' : 'menurunkan peluang Blue'}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-zinc-500">
          Kontribusi berasal dari koefisien model per champion. Champion yang jarang di-pick
          punya estimasi sangat tidak pasti — jangan dibaca sebagai &ldquo;champion ini
          memenangkan game&rdquo;.
        </p>
      </section>

      {/* Boards */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(['blue', 'red'] as Team[]).map((team) => (
          <div
            key={team}
            className={`rounded-lg border p-4 ${
              team === 'blue' ? 'border-blue-300 dark:border-blue-800' : 'border-red-300 dark:border-red-800'
            }`}
          >
            <h2 className={`font-semibold ${team === 'blue' ? 'text-blue-600' : 'text-red-600'}`}>
              {team === 'blue' ? 'Blue side' : 'Red side'}
            </h2>
            <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Picks ({game.picks[team].length}/5)
            </h3>
            <ul className="mt-1 space-y-1 text-sm">
              {game.picks[team].map((id) => (
                <li key={id}>• {championName(id)}</li>
              ))}
              {game.picks[team].length === 0 && <li className="text-zinc-400">—</li>}
            </ul>
            <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Bans ({game.bans[team].length}/5)
            </h3>
            <ul className="mt-1 space-y-1 text-sm">
              {game.bans[team].map((id) => (
                <li key={id}>• {championName(id)}</li>
              ))}
              {game.bans[team].length === 0 && <li className="text-zinc-400">—</li>}
            </ul>
            <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Fearless-locked for this team
            </h3>
            <ul className="mt-1 space-y-1 text-sm">
              {Object.keys(series.lockedPicks)
                .filter((id) => isChampionLocked(series, id, team))
                .map((id) => (
                  <li key={id}>• {championName(id)}</li>
                ))}
              {Object.keys(series.lockedPicks).filter((id) => isChampionLocked(series, id, team)).length === 0 && (
                <li className="text-zinc-400">—</li>
              )}
            </ul>
          </div>
        ))}
      </section>

      {/* Winner recording */}
      {phase === 'done' && !over && (
        <section className="mb-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <h2 className="font-semibold">Record game winner</h2>
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => handleRecordWinner('blue')}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
            >
              Blue wins game {series.currentGameIndex + 1}
            </button>
            <button
              onClick={() => handleRecordWinner('red')}
              className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white"
            >
              Red wins game {series.currentGameIndex + 1}
            </button>
          </div>
        </section>
      )}

      {/* Champion picker (full 173-champion roster) */}
      <section className="mb-6">
        <h2 className="mb-2 font-semibold">
          Champion pool — click to{' '}
          {phase.startsWith('ban') ? 'ban' : phase === 'done' ? '—' : 'pick'}
        </h2>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari champion…"
            aria-label="Cari champion"
            className="rounded border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="flex flex-wrap gap-1">
            {ROLES.map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`rounded px-2 py-1 text-xs font-medium ${
                  roleFilter === r
                    ? 'bg-blue-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-2 text-xs text-zinc-500">
          Menampilkan {filteredChampions.length} dari {CHAMPIONS.length} champion (patch
          26.23). Role mengikuti lane yang dimainkan di data pro; champion tanpa label lane
          hanya muncul di filter Semua.
        </p>
        {filteredChampions.length === 0 ? (
          <p className="text-sm text-zinc-500">Tidak ada champion yang cocok.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {filteredChampions.map((c) => {
              const lockedBlue = isChampionLocked(series, c.id, 'blue');
              const lockedRed = isChampionLocked(series, c.id, 'red');
              const used = usedInGame.has(c.id);
              const disabled = over || !turn || used;
              return (
                <button
                  key={c.id}
                  disabled={disabled}
                  onClick={() => handleChampionClick(c.id)}
                  title={
                    lockedBlue && lockedRed
                      ? 'Fearless-locked for both teams'
                      : lockedBlue
                        ? 'Fearless-locked for Blue'
                        : lockedRed
                          ? 'Fearless-locked for Red'
                          : used
                            ? 'Already used in this game'
                            : c.roles.join(', ')
                  }
                  className={`rounded border px-3 py-1 text-sm ${
                    disabled
                      ? 'cursor-not-allowed border-zinc-200 text-zinc-400 line-through dark:border-zinc-800'
                      : 'border-zinc-300 hover:border-blue-500 hover:bg-blue-50 dark:border-zinc-700 dark:hover:bg-zinc-800'
                  }`}
                >
                  {c.name}
                  {lockedBlue && lockedRed ? ' 🔒' : lockedBlue ? ' 🔒B' : lockedRed ? ' 🔒R' : ''}
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-2 text-xs text-zinc-500">
          🔒 = Fearless-locked from an earlier game (B = Blue only, R = Red only, no suffix = both).
          Struck-through champions are already picked/banned in this game.
        </p>
      </section>

      {/* Series history */}
      <section className="mb-6">
        <h2 className="mb-2 font-semibold">Series history</h2>
        <ol className="space-y-2 text-sm">
          {series.games.map((g, i) => (
            <li key={i} className="rounded border border-zinc-200 p-3 dark:border-zinc-800">
              <strong>Game {i + 1}</strong>
              {i === series.currentGameIndex && !over ? ' (current)' : ''} —{' '}
              {g.winner ? `${g.winner === 'blue' ? 'Blue' : 'Red'} won` : 'in progress'} · Blue
              picks: {g.picks.blue.map(championName).join(', ') || '—'} · Red picks:{' '}
              {g.picks.red.map(championName).join(', ') || '—'}
            </li>
          ))}
        </ol>
      </section>

      {/* Tendency analytics (Track B precompute) */}
      <section className="mb-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="font-semibold">Tendensi pro — Oracle&apos;s Elixir 2026</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Seluruh sampel: {AGGREGATES.meta.games.toLocaleString('id-ID')} game,{' '}
          {AGGREGATES.meta.distinct_champions_picked} champion berbeda di-pick, Blue menang{' '}
          {AGGREGATES.meta.blue_wins} ({pct(AGGREGATES.meta.blue_wins / AGGREGATES.meta.games)}
          ), {AGGREGATES.meta.partial_games} game partial. Setiap angka membawa n-nya.
        </p>

        <div className="mt-3 flex flex-wrap gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Filter patch
            </label>
            <select
              value={patchFilter}
              onChange={(e) => setPatchFilter(e.target.value)}
              className="mt-1 rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">Semua patch</option>
              {AGGREGATES.meta.patches.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Filter tim
            </label>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="mt-1 rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">Semua tim</option>
              {AGGREGATES.teams.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          {anyFilterActive && (
            <button
              onClick={() => {
                setPatchFilter('');
                setTeamFilter('');
              }}
              className="self-end rounded bg-zinc-100 px-3 py-1 text-sm font-medium dark:bg-zinc-800"
            >
              Reset filter
            </button>
          )}
        </div>
        {patchFilter !== '' && teamFilter !== '' && (
          <p className="mt-2 text-xs text-zinc-500">
            Kombinasi patch × tim tidak tersedia di precompute — di bawah ini tampil kedua
            tampilan terfilter (patch dan tim) masing-masing dengan n-nya, bukan
            irisannya.
          </p>
        )}

        {/* (a)/(b) whole-sample top 10, or filtered top 5 */}
        {!anyFilterActive && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold">
                10 champion paling sering di-pick (n = {AGGREGATES.meta.games} game)
              </h3>
              <ol className="mt-1 space-y-1 text-sm">
                {topPicked.map((c, i) => (
                  <li key={c.id}>
                    {i + 1}. {c.name} — {c.picks} game ({pct(c.pick_rate)}, n ={' '}
                    {c.n_games})
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h3 className="text-sm font-semibold">
                10 champion paling sering di-ban (n = {AGGREGATES.meta.games} game)
              </h3>
              <ol className="mt-1 space-y-1 text-sm">
                {topBanned.map((c, i) => (
                  <li key={c.id}>
                    {i + 1}. {c.name} — {c.bans} game ({pct(c.ban_rate)}, n ={' '}
                    {c.n_games})
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {patchView && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">
              Patch {patchView.patch} — top 5 pick &amp; ban (n = {patchView.games} game)
            </h3>
            <p className="text-xs text-zinc-500">
              Precompute hanya menyimpan top 5 per patch.
            </p>
            <div className="mt-1 grid gap-4 md:grid-cols-2">
              <ol className="space-y-1 text-sm">
                {patchView.top_picks.map((c, i) => (
                  <li key={c.id}>
                    {i + 1}. {c.name} — di-pick {c.count} kali (n = {patchView.games} game)
                  </li>
                ))}
              </ol>
              <ol className="space-y-1 text-sm">
                {patchView.top_bans.map((c, i) => (
                  <li key={c.id}>
                    {i + 1}. {c.name} — di-ban {c.count} kali (n = {patchView.games} game)
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {teamView && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">
              {teamView.name} — top 5 pick &amp; ban (n = {teamView.n} game)
            </h3>
            <p className="text-xs text-zinc-500">
              Precompute hanya menyimpan top 5 per tim. Kedalaman pool tim ini:{' '}
              {teamView.pool_depth} champion berbeda (n = {teamView.n} game).
            </p>
            <div className="mt-1 grid gap-4 md:grid-cols-2">
              <ol className="space-y-1 text-sm">
                {teamView.top_picks.map((c, i) => (
                  <li key={c.id}>
                    {i + 1}. {c.name} — di-pick {c.count} kali (n = {teamView.n} game)
                  </li>
                ))}
              </ol>
              <ol className="space-y-1 text-sm">
                {teamView.top_bans.map((c, i) => (
                  <li key={c.id}>
                    {i + 1}. {c.name} — di-ban {c.count} kali (n = {teamView.n} game)
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {/* (c) first-pick / first-ban — whole sample only */}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold">
              First-pick teratas (n = {AGGREGATES.meta.games} game)
            </h3>
            <ol className="mt-1 space-y-1 text-sm">
              {topFirstPick.map((c, i) => (
                <li key={c.id}>
                  {i + 1}. {c.name} — first-pick {c.first_picks} kali
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="text-sm font-semibold">
              First-ban teratas (n = {AGGREGATES.meta.games} game)
            </h3>
            <ol className="mt-1 space-y-1 text-sm">
              {topFirstBan.map((c, i) => (
                <li key={c.id}>
                  {i + 1}. {c.name} — first-ban {c.first_bans} kali
                </li>
              ))}
            </ol>
          </div>
        </div>
        {anyFilterActive && (
          <p className="mt-2 text-xs text-zinc-500">
            First-pick / first-ban di atas adalah seluruh sampel — rincian per patch / per tim
            tidak tersedia di precompute.
          </p>
        )}

        {/* (d) pool depth per team */}
        <div className="mt-4">
          <h3 className="text-sm font-semibold">
            Kedalaman pool champion per tim — top 5 (seluruh sampel)
          </h3>
          <ol className="mt-1 space-y-1 text-sm">
            {topPoolDepth.map((t, i) => (
              <li key={t.name}>
                {i + 1}. {t.name} — {t.pool_depth} champion berbeda (n = {t.n} game)
              </li>
            ))}
          </ol>
          {patchFilter !== '' && (
            <p className="mt-2 text-xs text-zinc-500">
              Kedalaman pool per patch tidak tersedia di precompute — angka di atas adalah
              seluruh sampel.
            </p>
          )}
        </div>
      </section>

      {/* Counter-strategy cards (M3, Track A) */}
      <section className="mb-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="font-semibold">Kartu counter-strategy</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Tendensi lawan dari data pro — observasi, bukan prediksi. Setiap angka membawa n-nya.
          Kartu hanya menampilkan champion yang masih tersedia di seri berjalan: yang sudah
          Fearless-locked atau sudah dipakai di game ini tidak ditampilkan (methodology §6.2).
          Angka di kartu ini adalah seluruh sampel, bukan per patch — irisan patch × tim tidak
          tersedia di precompute. Win rate di kartu adalah win rate teramati saat tim itu
          pick champion tersebut, bukan angka model.
        </p>
        <div className="mt-3">
          <label className="block text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Lawan (opponent team)
          </label>
          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="mt-1 rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">Seluruh sampel (tanpa lawan spesifik)</option>
            {AGGREGATES.teams.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        {teamView && teamView.n < 10 && (
          <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <strong>Sampel kecil:</strong> {teamView.name} hanya tampil di {teamView.n} game
            dalam sampel — semua tendensi di bawah belum kokoh, jangan dibaca sebagai bacaan
            yang pasti.
          </p>
        )}
        {teamView && teamHiddenTopCount > 0 && (
          <p className="mt-2 text-xs text-zinc-500">
            {teamHiddenTopCount} rekomendasi teratas disembunyikan karena championnya sudah tidak
            tersedia di seri berjalan (Fearless-locked / sudah dipakai di game ini) — kartu di
            bawah memakai champion tersedia berikutnya.
          </p>
        )}
        {!teamView && sampleHiddenTopCount > 0 && (
          <p className="mt-2 text-xs text-zinc-500">
            {sampleHiddenTopCount} rekomendasi teratas disembunyikan karena championnya sudah
            tidak tersedia di seri berjalan (Fearless-locked / sudah dipakai di game ini) — kartu
            di bawah memakai champion tersedia berikutnya.
          </p>
        )}
        {teamView ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {teamCardFirstPick && teamCardFirstPick.first_picks > 0 && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">First-pick andalan</h3>
                <p className="mt-1 text-sm">
                  {teamView.name} first-pick {teamCardFirstPick.name} di{' '}
                  {teamCardFirstPick.first_picks} dari {teamView.n} game mereka (
                  {pct(teamCardFirstPick.first_picks / teamView.n)}). Saat mereka pick{' '}
                  {teamCardFirstPick.name}, mereka teramati menang{' '}
                  {teamCardFirstPick.win_rate !== null
                    ? pct(teamCardFirstPick.win_rate)
                    : '—'}{' '}
                  (n = {teamCardFirstPick.picks} pick). Pertimbangkan ban{' '}
                  {teamCardFirstPick.name} di Game 1.
                </p>
              </div>
            )}
            {teamCardMostPicked && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Pick tersering</h3>
                <p className="mt-1 text-sm">
                  {teamView.name} paling sering pick {teamCardMostPicked.name}:{' '}
                  {teamCardMostPicked.picks} kali dalam {teamView.n} game (
                  {pct(teamCardMostPicked.picks / teamView.n)}). Saat mereka pick{' '}
                  {teamCardMostPicked.name}, mereka teramati menang{' '}
                  {teamCardMostPicked.win_rate !== null
                    ? pct(teamCardMostPicked.win_rate)
                    : '—'}{' '}
                  (n = {teamCardMostPicked.picks} pick).
                </p>
              </div>
            )}
            {teamCardMostBanned && teamCardMostBanned.bans > 0 && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Ban tersering</h3>
                <p className="mt-1 text-sm">
                  {teamView.name} paling sering ban {teamCardMostBanned.name}:{' '}
                  {teamCardMostBanned.bans} kali dalam {teamView.n} game (
                  {pct(teamCardMostBanned.bans / teamView.n)}) — {teamCardMostBanned.name}{' '}
                  cenderung jadi target ban utama mereka.
                </p>
              </div>
            )}
            {teamCardFirstBan && teamCardFirstBan.first_bans > 0 && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">First-ban andalan</h3>
                <p className="mt-1 text-sm">
                  {teamView.name} first-ban {teamCardFirstBan.name} di{' '}
                  {teamCardFirstBan.first_bans} dari {teamView.n} game mereka (
                  {pct(teamCardFirstBan.first_bans / teamView.n)}).
                </p>
              </div>
            )}
            {teamCardLowestWr && teamCardLowestWr.win_rate !== null && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">
                  Win rate teramati terendah saat di-pick
                </h3>
                <p className="mt-1 text-sm">
                  Di antara champion yang {teamView.name} pick ≥5 kali,{' '}
                  {teamCardLowestWr.name} punya win rate teramati terendah:{' '}
                  {pct(teamCardLowestWr.win_rate)} (n = {teamCardLowestWr.picks} pick). Ini
                  observasi, bukan bukti championnya lemah — lawan, side, dan patch ikut
                  memengaruhi.
                </p>
              </div>
            )}
            <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Kedalaman pool</h3>
              <p className="mt-1 text-sm">
                {teamView.name} memakai {teamView.pool_depth} champion berbeda dalam{' '}
                {teamView.n} game. Pool yang sempit lebih rentan terhadap ban terarah di seri
                Fearless, karena tiap game menghilangkan 10 champion lagi.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {sampleCardMostBanned && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Paling sering di-ban (seluruh sampel)</h3>
                <p className="mt-1 text-sm">
                  {sampleCardMostBanned.name} adalah champion paling sering di-ban: di-ban{' '}
                  {sampleCardMostBanned.bans.toLocaleString('id-ID')} dari{' '}
                  {AGGREGATES.meta.games.toLocaleString('id-ID')} game (
                  {pct(sampleCardMostBanned.ban_rate)}, n = {AGGREGATES.meta.games}).
                </p>
              </div>
            )}
            {sampleCardMostPicked && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Paling sering di-pick (seluruh sampel)</h3>
                <p className="mt-1 text-sm">
                  {sampleCardMostPicked.name} paling sering di-pick:{' '}
                  {sampleCardMostPicked.picks.toLocaleString('id-ID')} dari{' '}
                  {AGGREGATES.meta.games.toLocaleString('id-ID')} game (
                  {pct(sampleCardMostPicked.pick_rate)}, n = {AGGREGATES.meta.games}).
                </p>
              </div>
            )}
            {sampleCardFirstPick && sampleCardFirstPick.first_picks > 0 && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">First-pick teratas (seluruh sampel)</h3>
                <p className="mt-1 text-sm">
                  {sampleCardFirstPick.name} paling sering jadi first-pick:{' '}
                  {sampleCardFirstPick.first_picks.toLocaleString('id-ID')} kali (n ={' '}
                  {AGGREGATES.meta.games.toLocaleString('id-ID')} game).
                </p>
              </div>
            )}
            {sampleCardFirstBan && sampleCardFirstBan.first_bans > 0 && (
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">First-ban teratas (seluruh sampel)</h3>
                <p className="mt-1 text-sm">
                  {sampleCardFirstBan.name} paling sering jadi first-ban:{' '}
                  {sampleCardFirstBan.first_bans.toLocaleString('id-ID')} kali (n ={' '}
                  {AGGREGATES.meta.games.toLocaleString('id-ID')} game).
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Macro context (M3) — only claims the dataset supports */}
      <section className="mb-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="font-semibold">Konteks macro — dari kolom dataset saja</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Hanya durasi game, kills, pemenang, dan nomor game dalam seri. Dataset ini tidak punya
          kolom objective, first blood, tower, atau jungle pathing — jadi tidak ada klaim soal
          itu di sini.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <h3 className="text-sm font-semibold">Rata-rata durasi game</h3>
            <p className="mt-1 text-sm">
              {fmtDuration(AGGREGATES.macro_overall.avg_duration_seconds)} menit (
              {AGGREGATES.macro_overall.avg_duration_seconds.toFixed(0)} detik, n ={' '}
              {AGGREGATES.macro_overall.n.toLocaleString('id-ID')} game).
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <h3 className="text-sm font-semibold">Rata-rata kills per game</h3>
            <p className="mt-1 text-sm">
              {AGGREGATES.macro_overall.avg_kills_per_game.toFixed(1)} kills per game (kedua tim
              digabung, n = {AGGREGATES.macro_overall.n.toLocaleString('id-ID')} game).
            </p>
          </div>
        </div>
        <h3 className="mt-4 text-sm font-semibold">Per nomor game dalam seri</h3>
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-800">
                <th className="py-1 pr-2">Game ke-</th>
                <th className="py-1 pr-2">n game</th>
                <th className="py-1 pr-2">Blue menang</th>
                <th className="py-1 pr-2">Rata-rata durasi</th>
                <th className="py-1">Rata-rata kills</th>
              </tr>
            </thead>
            <tbody>
              {AGGREGATES.macro_by_game_in_series.map((r) => (
                <tr key={r.game_in_series} className="border-b border-zinc-100 dark:border-zinc-900">
                  <td className="py-1 pr-2">Game {r.game_in_series}</td>
                  <td className="py-1 pr-2">{r.games}</td>
                  <td className="py-1 pr-2">
                    {pct(r.blue_win_rate)} ({r.blue_wins}/{r.games})
                  </td>
                  <td className="py-1 pr-2">{fmtDuration(r.avg_duration_seconds)}</td>
                  <td className="py-1">{r.avg_kills_per_game.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 className="mt-4 text-sm font-semibold">
          Efek Fearless: pool menyempit seiring seri berjalan
        </h3>
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-800">
                <th className="py-1 pr-2">Sampai game ke-</th>
                <th className="py-1 pr-2">n seri</th>
                <th className="py-1 pr-2">Rata-rata champion berbeda terpakai (kumulatif)</th>
                <th className="py-1">Maksimum mungkin</th>
              </tr>
            </thead>
            <tbody>
              {AGGREGATES.fearless_pool.map((r) => (
                <tr key={r.game_in_series} className="border-b border-zinc-100 dark:border-zinc-900">
                  <td className="py-1 pr-2">Game {r.game_in_series}</td>
                  <td className="py-1 pr-2">{r.n_series}</td>
                  <td className="py-1 pr-2">{r.avg_cumulative_champions_used.toFixed(1)}</td>
                  <td className="py-1">{r.max_possible}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Di bawah Hard Fearless, champion yang sudah di-pick tidak bisa di-pick lagi di game
          berikutnya dalam seri yang sama — rata-rata teramati di atas hampir menyentuh maksimum
          yang mungkin (10 champion baru per game). Pengelompokan seri memakai series_id
          turunan (lihat data/README.md): 31 dari 1.061 seri punya nomor game tak berurutan.
        </p>
        {teamView && (
          <div className="mt-4 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <h3 className="text-sm font-semibold">
              {teamView.name} — kills &amp; durasi (n = {teamView.n} game)
            </h3>
            <p className="mt-1 text-sm">
              Rata-rata kills: {teamView.avg_kills.toFixed(1)} per game; rata-rata kills yang
              mereka biarkan lawan dapat: {teamView.avg_kills_conceded.toFixed(1)} per game;
              rata-rata durasi game mereka: {fmtDuration(teamView.avg_duration_seconds)} menit.
            </p>
          </div>
        )}
      </section>

      <footer className="text-xs text-zinc-500">
        Sumber data: Oracle&apos;s Elixir 2026 (2.666 game, 14 Jan–14 Nov 2026, patch
        16.01–16.22; 127 game partial). Model win-rate: regresi logistik draft-only —
        lihat docs/methodology.md untuk metodologi dan keterbatasannya.
      </footer>
    </main>
  );
}
