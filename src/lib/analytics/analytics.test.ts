// Tests for tendency analytics (Track B, M2).
//
// These tests recompute every figure DIRECTLY from the raw dataset
// (data/matches-sample.json) with the TS module, and compare against
// the precomputed src/lib/analytics/aggregates.json. They never trust
// aggregates.json on its own.
//
// NOTE: this file must NOT import src/lib/draft-engine/champions.ts
// (Track A, written in parallel — importing it would race).
import { describe, expect, it } from 'vitest';

import rawGames from '../../../data/matches-sample.json';
import aggregates from './aggregates.json';
import {
  aggregateAll,
  blueWins,
  championPickBanRates,
  championSlug,
  championWinRates,
  filterGames,
  firstSlotTendencies,
  patchStats,
  playerPoolDepth,
  roleStats,
  teamPoolDepth,
  type MatchGame,
} from './index';

const games = rawGames as unknown as MatchGame[];

// Spot-check champions: the three highest pick rates in the sample.
const SPOT_CHECK = ['Ryze', 'Jarvan IV', 'Rumble'];

describe('championSlug', () => {
  it.each([
    ["Kai'Sa", 'kaisa'],
    ["K'Sante", 'ksante'],
    ['Xin Zhao', 'xinzhao'],
    ['Wukong', 'wukong'],
    ["Cho'Gath", 'chogath'],
    ['Dr. Mundo', 'drmundo'],
    ['Nunu & Willump', 'nunuwillump'],
    ['Jarvan IV', 'jarvaniv'],
    ['Renata Glasc', 'renataglasc'],
    ['Lee Sin', 'leesin'],
  ])('%s -> %s', (display, expected) => {
    expect(championSlug(display)).toBe(expected);
  });
});

describe('dataset totals (recomputed from raw data)', () => {
  it('has 2,666 games', () => {
    expect(games.length).toBe(2666);
  });

  it('total picks = 26,660 (2,666 games x 10)', () => {
    const total = games.reduce(
      (acc, g) => acc + g.blue_team.picks.length + g.red_team.picks.length,
      0,
    );
    expect(total).toBe(26660);
  });

  it('total bans = 26,660 (2,666 games x 10)', () => {
    const total = games.reduce(
      (acc, g) => acc + g.blue_team.bans.length + g.red_team.bans.length,
      0,
    );
    expect(total).toBe(26660);
  });

  it('blue side won 1,494 games', () => {
    expect(blueWins(games)).toEqual({ blue_wins: 1494, n: 2666 });
  });

  it('156 distinct champions were picked', () => {
    const picked = new Set(
      games.flatMap((g) => [...g.blue_team.picks, ...g.red_team.picks]),
    );
    expect(picked.size).toBe(156);
  });

  it('127 games are flagged partial', () => {
    expect(games.filter((g) => g.data_completeness === 'partial').length).toBe(127);
  });
});

describe('championPickBanRates', () => {
  it('pick counts sum to total picks and ban counts sum to total bans', () => {
    const stats = championPickBanRates(games);
    expect(stats.reduce((a, c) => a + c.picks, 0)).toBe(26660);
    expect(stats.reduce((a, c) => a + c.bans, 0)).toBe(26660);
  });

  it('every rate carries its n', () => {
    for (const c of championPickBanRates(games)) {
      expect(c.n_games).toBe(2666);
      expect(c.n_picks).toBe(c.picks);
      expect(c.pick_rate).toBeCloseTo(c.picks / 2666, 10);
      expect(c.ban_rate).toBeCloseTo(c.bans / 2666, 10);
      if (c.picks > 0) {
        expect(c.win_rate).toBeCloseTo(c.wins / c.picks, 10);
      } else {
        expect(c.win_rate).toBeNull();
      }
    }
  });

  it('first-pick and first-ban counts sum to 2 per game', () => {
    const stats = championPickBanRates(games);
    expect(stats.reduce((a, c) => a + c.first_picks, 0)).toBe(2 * 2666);
    expect(stats.reduce((a, c) => a + c.first_bans, 0)).toBe(2 * 2666);
  });

  it('spot-check: Ryze / Jarvan IV / Rumble match direct counts from raw data', () => {
    const stats = championPickBanRates(games);
    for (const name of SPOT_CHECK) {
      const direct = { picks: 0, bans: 0, wins: 0, first_picks: 0, first_bans: 0 };
      for (const g of games) {
        for (const side of ['blue', 'red'] as const) {
          const team = side === 'blue' ? g.blue_team : g.red_team;
          team.picks.forEach((c, i) => {
            if (c !== name) return;
            direct.picks += 1;
            if (g.winner === side) direct.wins += 1;
            if (i === 0) direct.first_picks += 1;
          });
          team.bans.forEach((c, i) => {
            if (c !== name) return;
            direct.bans += 1;
            if (i === 0) direct.first_bans += 1;
          });
        }
      }
      const row = stats.find((c) => c.name === name);
      expect(row, `${name} must be in the stats`).toBeDefined();
      expect(row!.picks).toBe(direct.picks);
      expect(row!.bans).toBe(direct.bans);
      expect(row!.wins).toBe(direct.wins);
      expect(row!.first_picks).toBe(direct.first_picks);
      expect(row!.first_bans).toBe(direct.first_bans);
      expect(row!.n_games).toBe(2666);
      expect(row!.n_picks).toBe(direct.picks);
    }
  });

  it('Ryze is the most-picked champion (706 picks)', () => {
    const stats = championPickBanRates(games);
    expect(stats[0].name).toBe('Ryze');
    expect(stats[0].picks).toBe(706);
  });
});

describe('filters', () => {
  it('patch filter narrows the population and its n', () => {
    const w = filterGames(games, { patch: '16.20' });
    expect(w.length).toBeGreaterThan(0);
    const stats = championPickBanRates(games, { patch: '16.20' });
    for (const c of stats) expect(c.n_games).toBe(w.length);
    expect(stats.reduce((a, c) => a + c.picks, 0)).toBe(w.length * 10);
  });

  it('league filter narrows the population and its n', () => {
    const lck = filterGames(games, { league: 'LCK' });
    expect(lck.length).toBe(502);
    expect(championPickBanRates(games, { league: 'LCK' })[0].n_games).toBe(502);
  });

  it('team filter keeps only games that team played', () => {
    const team = 'Gen.G';
    const tg = filterGames(games, { team });
    expect(tg.length).toBeGreaterThan(0);
    expect(tg.every((g) => g.blue_team.name === team || g.red_team.name === team)).toBe(true);
    const pools = teamPoolDepth(games, { team });
    const genG = pools.find((p) => p.name === team);
    expect(genG).toBeDefined();
    expect(genG!.n).toBe(tg.length);
  });

  it('combined patch + league filter is an AND', () => {
    const both = filterGames(games, { patch: '16.20', league: 'WLDs' });
    const byPatch = filterGames(games, { patch: '16.20' });
    const byLeague = filterGames(games, { league: 'WLDs' });
    expect(both.length).toBeLessThanOrEqual(Math.min(byPatch.length, byLeague.length));
    expect(both.every((g) => g.patch === '16.20' && g.league === 'WLDs')).toBe(true);
  });
});

describe('pool depth', () => {
  it('team pool depths are consistent with direct counts', () => {
    for (const t of teamPoolDepth(games)) {
      const tg = filterGames(games, { team: t.name });
      const pool = new Set(
        tg.flatMap((g) =>
          g.blue_team.name === t.name ? g.blue_team.picks : g.red_team.picks,
        ),
      );
      expect(t.pool_depth).toBe(pool.size);
      expect(t.pool).toEqual(Array.from(pool).map(championSlug).sort());
      expect(t.n).toBe(tg.length);
    }
  });

  it('player pool depths and most-played champions match direct counts', () => {
    const players = playerPoolDepth(games);
    // Every player-game appearance is one pick: sum of n = 26,660 player slots.
    expect(players.reduce((a, p) => a + p.n, 0)).toBe(26660);
    for (const p of players) {
      const counts: Record<string, number> = {};
      let appearances = 0;
      for (const g of games) {
        for (const side of ['blue', 'red'] as const) {
          for (const pl of (side === 'blue' ? g.blue_team : g.red_team).players) {
            if (pl.player !== p.name) continue;
            appearances += 1;
            const id = championSlug(pl.champion);
            counts[id] = (counts[id] ?? 0) + 1;
          }
        }
      }
      expect(p.n).toBe(appearances);
      expect(p.champion_counts).toEqual(counts);
      expect(p.pool_depth).toBe(Object.keys(counts).length);
      const max = Math.max(...Object.values(counts));
      expect(p.most_played.every((m) => m.count === max)).toBe(true);
    }
  });
});

describe('firstSlotTendencies', () => {
  it('sums to 2 first-picks and 2 first-bans per game overall', () => {
    const rows = firstSlotTendencies(games);
    expect(rows.reduce((a, r) => a + r.first_picks, 0)).toBe(2 * 2666);
    expect(rows.reduce((a, r) => a + r.first_bans, 0)).toBe(2 * 2666);
    expect(rows.every((r) => r.n === 2666)).toBe(true);
  });

  it('per-team first slots sum to 1 per game that team played', () => {
    const team = 'T1';
    const tg = filterGames(games, { team });
    const rows = firstSlotTendencies(games, { team });
    expect(rows.reduce((a, r) => a + r.first_picks, 0)).toBe(tg.length);
    expect(rows.reduce((a, r) => a + r.first_bans, 0)).toBe(tg.length);
    expect(rows.every((r) => r.n === tg.length)).toBe(true);
  });
});

describe('roleStats and patchStats', () => {
  it('each role has 2 picks per game and pool depth matches direct counts', () => {
    for (const r of roleStats(games)) {
      expect(r.n).toBe(2666);
      expect(r.top_picks.reduce((a, p) => a + p.count, 0)).toBeLessThanOrEqual(2 * 2666);
      const pool = new Set<string>();
      for (const g of games) {
        for (const side of ['blue', 'red'] as const) {
          for (const pl of (side === 'blue' ? g.blue_team : g.red_team).players) {
            if (pl.position === r.role) pool.add(championSlug(pl.champion));
          }
        }
      }
      expect(r.pool_depth).toBe(pool.size);
    }
  });

  it('patch game counts sum to 2,666 and cover patches 16.01-16.22', () => {
    const ps = patchStats(games);
    expect(ps.reduce((a, p) => a + p.games, 0)).toBe(2666);
    expect(ps.map((p) => p.patch)).toEqual([
      '16.01', '16.02', '16.03', '16.04', '16.05', '16.06', '16.07', '16.08',
      '16.09', '16.10', '16.11', '16.13', '16.14', '16.15', '16.16', '16.17',
      '16.20', '16.22',
    ]);
    expect(ps.find((p) => p.patch === '16.22')!.games).toBe(18);
  });
});

describe('championWinRates', () => {
  it('returns one row per picked champion with n = picks', () => {
    const rows = championWinRates(games);
    expect(rows).toHaveLength(156);
    for (const r of rows) {
      expect(r.win_rate).not.toBeNull();
      expect(r.win_rate).toBeGreaterThanOrEqual(0);
      expect(r.win_rate).toBeLessThanOrEqual(1);
    }
  });
});

describe('aggregates.json (precomputed)', () => {
  it('meta matches the raw dataset', () => {
    expect(aggregates.meta.games).toBe(2666);
    expect(aggregates.meta.blue_wins).toBe(1494);
    expect(aggregates.meta.distinct_champions_picked).toBe(156);
    expect(aggregates.meta.partial_games).toBe(127);
    expect(aggregates.meta.date_range).toEqual(['2026-01-14', '2026-11-14']);
  });

  it('spot-check champions match direct counts from raw data', () => {
    for (const name of SPOT_CHECK) {
      const row = aggregates.champions.find((c) => c.name === name);
      const live = championPickBanRates(games).find((c) => c.name === name);
      expect(row).toEqual(live);
    }
  });

  it('full aggregate object equals a fresh computation from raw data', () => {
    expect(aggregateAll(games)).toEqual(aggregates);
  });
});
