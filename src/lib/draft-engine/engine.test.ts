import { describe, expect, it } from 'vitest';
import {
  banChampion,
  createSeries,
  currentGame,
  currentPhase,
  currentTurn,
  isChampionLocked,
  isSeriesOver,
  lockedChampionsFor,
  pickChampion,
  recordGameWinner,
  seriesWinner,
} from './engine';
import type { SeriesState, Team } from './types';

/**
 * Play a full draft for the current game.
 * `bans` and `picks` are champion ids in the order the draft consumes them;
 * the engine itself decides whose turn each slot belongs to.
 */
function playFullGame(
  state: SeriesState,
  bans: string[],
  picks: string[],
): SeriesState {
  let s = state;
  expect(bans).toHaveLength(10);
  expect(picks).toHaveLength(10);
  // Real draft order: ban phase 1 (6) -> pick phase 1 (6) ->
  // ban phase 2 (4) -> pick phase 2 (4).
  const banOrder1: Team[] = ['blue', 'red', 'blue', 'red', 'blue', 'red'];
  const pickOrder1: Team[] = ['blue', 'red', 'red', 'blue', 'blue', 'red'];
  const banOrder2: Team[] = ['red', 'blue', 'red', 'blue'];
  const pickOrder2: Team[] = ['blue', 'red', 'blue', 'red'];
  const steps: { kind: 'ban' | 'pick'; team: Team; champ: string }[] = [
    ...banOrder1.map((team, i) => ({ kind: 'ban' as const, team, champ: bans[i] })),
    ...pickOrder1.map((team, i) => ({ kind: 'pick' as const, team, champ: picks[i] })),
    ...banOrder2.map((team, i) => ({ kind: 'ban' as const, team, champ: bans[6 + i] })),
    ...pickOrder2.map((team, i) => ({ kind: 'pick' as const, team, champ: picks[6 + i] })),
  ];
  for (const step of steps) {
    const r =
      step.kind === 'ban'
        ? banChampion(s, step.team, step.champ)
        : pickChampion(s, step.team, step.champ);
    expect(r.ok, `${step.kind} (${step.team} ${step.champ}): ${(r as { error?: string }).error ?? ''}`).toBe(true);
    s = r.state;
  }
  expect(currentPhase(s)).toBe('done');
  return s;
}

const GAME1_BANS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const GAME1_PICKS = ['ahri', 'azir', 'camille', 'corki', 'ezreal', 'gnar', 'gwen', 'jinx', 'kaisa', 'kalista'];
const G2_BANS = ['k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't'];
const G2_PICKS = ['ksante', 'leona', 'lucian', 'maokai', 'nautilus', 'orianna', 'rakan', 'renekton', 'rumble', 'sejuani'];
const G3_BANS = ['u', 'v', 'w', 'x', 'y', 'z', 'aa', 'ab', 'ac', 'ad'];
const G3_PICKS = ['skarner', 'syndra', 'varus', 'vi', 'xayah', 'xinzhao', 'zed', 'ahri2', 'azir2', 'camille2'];

/** Play only ban phase 1 (6 bans) and stop at the start of pick phase 1. */
function playBanPhase1(state: SeriesState, bans6: string[]): SeriesState {
  let s = state;
  const banOrder: Team[] = ['blue', 'red', 'blue', 'red', 'blue', 'red'];
  expect(bans6).toHaveLength(6);
  for (let i = 0; i < 6; i++) {
    const r = banChampion(s, banOrder[i], bans6[i]);
    expect(r.ok, `ban ${i}: ${(r as { error?: string }).error ?? ''}`).toBe(true);
    s = r.state;
  }
  expect(currentPhase(s)).toBe('pick1');
  return s;
}

function finishGame(state: SeriesState, winner: Team): SeriesState {
  const r = recordGameWinner(state, winner);
  expect(r.ok, (r as { error?: string }).error).toBe(true);
  return r.state;
}

describe('createSeries', () => {
  it('starts empty: game 1, 0-0, no locks, no winner', () => {
    const s = createSeries('BO3', 'soft');
    expect(s.currentGameIndex).toBe(0);
    expect(s.seriesScore).toEqual({ blue: 0, red: 0 });
    expect(s.lockedPicks).toEqual({});
    expect(s.winner).toBeNull();
    expect(currentPhase(s)).toBe('ban1');
    expect(currentTurn(s)).toBe('blue');
  });
});

describe('pick validation', () => {
  it('accepts a legal pick on the correct turn', () => {
    let s = createSeries('BO3', 'soft');
    // Bans first: blue, red, blue, red, blue, red
    for (const [team, champ] of [
      ['blue', 'a'],
      ['red', 'b'],
      ['blue', 'c'],
      ['red', 'd'],
      ['blue', 'e'],
      ['red', 'f'],
    ] as [Team, string][]) {
      const r = banChampion(s, team, champ);
      expect(r.ok).toBe(true);
      s = r.state;
    }
    const r = pickChampion(s, 'blue', 'ahri');
    expect(r.ok).toBe(true);
    expect(currentGame(r.state).picks.blue).toContain('ahri');
  });

  it('rejects a pick on the wrong turn', () => {
    let s = createSeries('BO3', 'soft');
    const r = pickChampion(s, 'blue', 'ahri');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/ban time/i);
  });

  it('rejects picking a banned champion', () => {
    let s = createSeries('BO3', 'soft');
    const ban = banChampion(s, 'blue', 'ahri');
    expect(ban.ok).toBe(true);
    s = ban.state;
    // finish ban phase 1 with other champs
    for (const [team, champ] of [
      ['red', 'b'],
      ['blue', 'c'],
      ['red', 'd'],
      ['blue', 'e'],
      ['red', 'f'],
    ] as [Team, string][]) {
      s = banChampion(s, team, champ).state;
    }
    const r = pickChampion(s, 'blue', 'ahri');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/banned/i);
  });

  it('rejects picking a champion already picked in the same game', () => {
    let s2 = createSeries('BO3', 'soft');
    for (const [team, champ] of [
      ['blue', 'a'],
      ['red', 'b'],
      ['blue', 'c'],
      ['red', 'd'],
      ['blue', 'e'],
      ['red', 'f'],
    ] as [Team, string][]) {
      s2 = banChampion(s2, team, champ).state;
    }
    s2 = pickChampion(s2, 'blue', 'ahri').state;
    // red's turn (pick1 order: B R R ...); red tries ahri
    const dup = pickChampion(s2, 'red', 'ahri');
    expect(dup.ok).toBe(false);
    expect((dup as { error: string }).error).toMatch(/already picked/i);
  });
});

describe('ban handling', () => {
  it('rejects a duplicate ban', () => {
    let s = createSeries('BO3', 'soft');
    s = banChampion(s, 'blue', 'ahri').state;
    // red's turn; red bans ahri again
    const r = banChampion(s, 'red', 'ahri');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/already banned/i);
  });

  it('rejects a ban on the wrong turn', () => {
    const s = createSeries('BO3', 'soft');
    const r = banChampion(s, 'red', 'ahri');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/turn to ban/i);
  });

  it('rejects a ban after the ban phases are over', () => {
    let s = createSeries('BO3', 'soft');
    s = playFullGame(s, GAME1_BANS, GAME1_PICKS);
    const r = banChampion(s, 'blue', 'zed');
    expect(r.ok).toBe(false);
  });
});

describe('Fearless locks', () => {
  function seriesAfterGame1(mode: 'soft' | 'hard'): SeriesState {
    let s = createSeries('BO3', mode);
    s = playFullGame(s, GAME1_BANS, GAME1_PICKS);
    return finishGame(s, 'blue');
  }

  it('soft: a champion is locked only for the team that picked it', () => {
    const s = seriesAfterGame1('soft');
    // Game 1 picks: blue picked ahri, corki, ezreal, gwen, kaisa (slots 0,3,4,6,8)
    expect(isChampionLocked(s, 'ahri', 'blue')).toBe(true);
    expect(isChampionLocked(s, 'ahri', 'red')).toBe(false);
    expect(lockedChampionsFor(s, 'blue')).toEqual(
      expect.arrayContaining(['ahri', 'corki', 'ezreal', 'gwen', 'kaisa']),
    );
    expect(lockedChampionsFor(s, 'red')).toEqual(
      expect.arrayContaining(['azir', 'camille', 'gnar', 'jinx', 'kalista']),
    );
  });

  it('soft: rejects the same team re-picking its own champion in game 2', () => {
    let s = seriesAfterGame1('soft');
    // Game 2 bans: use fresh champs so ahri stays available
    s = playBanPhase1(s, ['k', 'l', 'm', 'n', 'o', 'p']);
    // Blue's first pick: ahri -> must be rejected (soft lock, blue picked it in game 1)
    const r = pickChampion(s, 'blue', 'ahri');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/locked.*soft Fearless/i);
  });

  it('soft: allows the OTHER team to pick a champion locked for its opponent', () => {
    let s = seriesAfterGame1('soft');
    s = playBanPhase1(s, ['k', 'l', 'm', 'n', 'o', 'p']);
    // Blue picks something else first, then red picks ahri (blue's game-1 pick)
    s = pickChampion(s, 'blue', 'ksante').state;
    const r = pickChampion(s, 'red', 'ahri');
    expect(r.ok, (r as { error?: string }).error).toBe(true);
  });

  it('hard: rejects the pick for BOTH teams', () => {
    let s = seriesAfterGame1('hard');
    expect(isChampionLocked(s, 'ahri', 'blue')).toBe(true);
    expect(isChampionLocked(s, 'ahri', 'red')).toBe(true);
    expect(lockedChampionsFor(s, 'red')).toEqual(expect.arrayContaining(['ahri']));

    s = playBanPhase1(s, ['k', 'l', 'm', 'n', 'o', 'p']);
    const rBlue = pickChampion(s, 'blue', 'ahri');
    expect(rBlue.ok).toBe(false);
    expect((rBlue as { error: string }).error).toMatch(/hard Fearless/i);
    // Blue picks something else, then red tries ahri too
    s = pickChampion(s, 'blue', 'ksante').state;
    const rRed = pickChampion(s, 'red', 'ahri');
    expect(rRed.ok).toBe(false);
    expect((rRed as { error: string }).error).toMatch(/hard Fearless/i);
  });

  it('bans do NOT lock champions for later games', () => {
    const s = seriesAfterGame1('soft');
    // 'a' was banned in game 1, never picked
    expect(isChampionLocked(s, 'a', 'blue')).toBe(false);
    expect(isChampionLocked(s, 'a', 'red')).toBe(false);
  });
});

describe('series score & win conditions', () => {
  it('BO3: series ends at 2 wins; score progresses 1-0 then 2-0', () => {
    let s = createSeries('BO3', 'hard');
    s = playFullGame(s, GAME1_BANS, GAME1_PICKS);
    s = finishGame(s, 'blue');
    expect(s.seriesScore).toEqual({ blue: 1, red: 0 });
    expect(seriesWinner(s)).toBeNull();
    expect(isSeriesOver(s)).toBe(false);

    s = playFullGame(s, G2_BANS, G2_PICKS);
    s = finishGame(s, 'blue');
    expect(s.seriesScore).toEqual({ blue: 2, red: 0 });
    expect(seriesWinner(s)).toBe('blue');
    expect(isSeriesOver(s)).toBe(true);

    // No further actions once the series is over
    const r = pickChampion(s, 'blue', 'zed');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/already over/i);
  });

  it('BO3: a 1-1 series goes to game 3', () => {
    let s = createSeries('BO3', 'soft');
    s = playFullGame(s, GAME1_BANS, GAME1_PICKS);
    s = finishGame(s, 'blue');
    s = playFullGame(s, G2_BANS, G2_PICKS);
    s = finishGame(s, 'red');
    expect(s.seriesScore).toEqual({ blue: 1, red: 1 });
    expect(seriesWinner(s)).toBeNull();
    expect(s.currentGameIndex).toBe(2);
    s = playFullGame(s, G3_BANS, G3_PICKS);
    s = finishGame(s, 'red');
    expect(seriesWinner(s)).toBe('red');
  });

  it('BO5: series does NOT end at 2 wins; it ends at 3', () => {
    let s = createSeries('BO5', 'hard');
    s = playFullGame(s, GAME1_BANS, GAME1_PICKS);
    s = finishGame(s, 'blue');
    s = playFullGame(s, G2_BANS, G2_PICKS);
    s = finishGame(s, 'blue');
    expect(s.seriesScore).toEqual({ blue: 2, red: 0 });
    expect(seriesWinner(s)).toBeNull();
    expect(isSeriesOver(s)).toBe(false);
    expect(s.currentGameIndex).toBe(2);
  });
});

describe('game transition', () => {
  it('resets the pick/ban board for the next game but keeps Fearless locks', () => {
    let s = createSeries('BO3', 'hard');
    s = playFullGame(s, GAME1_BANS, GAME1_PICKS);
    s = finishGame(s, 'blue');
    expect(s.currentGameIndex).toBe(1);
    const game2 = currentGame(s);
    expect(game2.picks).toEqual({ blue: [], red: [] });
    expect(game2.bans).toEqual({ blue: [], red: [] });
    expect(game2.winner).toBeNull();
    // Locks from game 1 survive the transition
    expect(Object.keys(s.lockedPicks)).toHaveLength(10);
    expect(s.games[0].winner).toBe('blue');
  });

  it('rejects recording a winner before the draft is complete', () => {
    const s = createSeries('BO3', 'soft');
    const r = recordGameWinner(s, 'blue');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/draft is complete/i);
  });

  it('rejects recording a winner after the series is over', () => {
    let s = createSeries('BO3', 'soft');
    s = playFullGame(s, GAME1_BANS, GAME1_PICKS);
    s = finishGame(s, 'blue');
    s = playFullGame(s, G2_BANS, G2_PICKS);
    s = finishGame(s, 'blue');
    expect(isSeriesOver(s)).toBe(true);
    const r = recordGameWinner(s, 'red');
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/already over/i);
  });
});
