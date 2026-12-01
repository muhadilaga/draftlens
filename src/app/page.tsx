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
import { SAMPLE_CHAMPIONS } from '@/lib/draft-engine/champions';

/**
 * M1 demo page — a minimal, functional draft board wired straight to the
 * draft engine. No polish yet (that's M2): the point is to prove the
 * engine runs in the browser, enforces turn order + Fearless locks, and
 * surfaces validation errors.
 */
export default function Home() {
  const [format, setFormat] = useState<SeriesFormat>('BO3');
  const [fearlessMode, setFearlessMode] = useState<FearlessMode>('hard');
  const [series, setSeries] = useState<SeriesState>(() => createSeries('BO3', 'hard'));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    <main className="mx-auto min-h-screen max-w-5xl p-6 font-sans dark:bg-zinc-950 dark:text-zinc-100">
      <header className="mb-6">
        <h1 className="text-3xl font-bold">DraftLens — M1 Draft Board</h1>
        <p className="mt-1 text-sm text-zinc-500">
          LoL Macro Scouting &amp; Fearless Draft Command Center · Cloud9 x JetBrains 2026,
          Category 2 · Engine demo (UI polish lands in M2)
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
      <section className="mb-6 grid grid-cols-3 gap-4 text-center">
        <div className="rounded-lg bg-blue-600 p-4 text-white">
          <div className="text-xs uppercase tracking-wide">Blue</div>
          <div className="text-4xl font-bold">{series.seriesScore.blue}</div>
        </div>
        <div className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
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
        <div className="rounded-lg bg-red-600 p-4 text-white">
          <div className="text-xs uppercase tracking-wide">Red</div>
          <div className="text-4xl font-bold">{series.seriesScore.red}</div>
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

      {/* Boards */}
      <section className="mb-6 grid grid-cols-2 gap-4">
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

      {/* Champion picker */}
      <section className="mb-6">
        <h2 className="mb-2 font-semibold">
          Champion pool (sample roster, M1) — click to{' '}
          {phase.startsWith('ban') ? 'ban' : phase === 'done' ? '—' : 'pick'}
        </h2>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_CHAMPIONS.map((c) => {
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
        <p className="mt-2 text-xs text-zinc-500">
          🔒 = Fearless-locked from an earlier game (B = Blue only, R = Red only, no suffix = both).
          Struck-through champions are already picked/banned in this game.
        </p>
      </section>

      {/* Series history */}
      <section>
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
    </main>
  );
}
