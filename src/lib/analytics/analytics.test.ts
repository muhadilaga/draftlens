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
  fearlessPoolNarrowing,
  filterGames,
  firstSlotTendencies,
  macroByGameInSeries,
  macroOverall,
  patchStats,
  playerPoolDepth,
  roleStats,
  teamChampionCounters,
  teamMacro,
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

describe('teamChampionCounters (M3 counter cards)', () => {
  it('sums to 5 picks, 5 bans, 1 first-pick and 1 first-ban per game the team played', () => {
    for (const team of ['Gen.G', 'T1', 'Bilibili Gaming']) {
      const tg = filterGames(games, { team });
      const rows = teamChampionCounters(games, team);
      expect(rows.reduce((a, r) => a + r.picks, 0)).toBe(5 * tg.length);
      expect(rows.reduce((a, r) => a + r.bans, 0)).toBe(5 * tg.length);
      expect(rows.reduce((a, r) => a + r.first_picks, 0)).toBe(tg.length);
      expect(rows.reduce((a, r) => a + r.first_bans, 0)).toBe(tg.length);
      expect(rows.every((r) => r.n === tg.length)).toBe(true);
      expect(rows.every((r) => r.n_picks === r.picks)).toBe(true);
      for (const r of rows) {
        if (r.picks > 0) expect(r.win_rate).toBeCloseTo(r.wins / r.picks, 10);
        else expect(r.win_rate).toBeNull();
      }
    }
  });

  it('spot-check: Gen.G counters match direct counts from raw data', () => {
    const team = 'Gen.G';
    const rows = teamChampionCounters(games, team);
    for (const name of ['Seraphine', 'Orianna', 'Karma', 'Ryze']) {
      const direct = { picks: 0, wins: 0, bans: 0, first_picks: 0, first_bans: 0 };
      for (const g of filterGames(games, { team })) {
        const side = g.blue_team.name === team ? 'blue' : 'red';
        const own = side === 'blue' ? g.blue_team : g.red_team;
        const won = g.winner === side;
        own.picks.forEach((c, i) => {
          if (c !== name) return;
          direct.picks += 1;
          if (won) direct.wins += 1;
          if (i === 0) direct.first_picks += 1;
        });
        own.bans.forEach((c, i) => {
          if (c !== name) return;
          direct.bans += 1;
          if (i === 0) direct.first_bans += 1;
        });
      }
      const row = rows.find((r) => r.name === name);
      expect(row, `${name} must be in Gen.G counters`).toBeDefined();
      expect(row!.picks).toBe(direct.picks);
      expect(row!.wins).toBe(direct.wins);
      expect(row!.bans).toBe(direct.bans);
      expect(row!.first_picks).toBe(direct.first_picks);
      expect(row!.first_bans).toBe(direct.first_bans);
    }
    // Gen.G's most-picked champion is Seraphine (21 picks).
    expect(rows[0].name).toBe('Seraphine');
    expect(rows[0].picks).toBe(21);
  });

  it('counts only the team itself, not its opponents in the same games', () => {
    // In Gen.G games, the opponent also picked champions — those must
    // not leak into Gen.G's counters. Total Gen.G picks = 5 x 124.
    const rows = teamChampionCounters(games, 'Gen.G');
    expect(rows.reduce((a, r) => a + r.picks, 0)).toBe(5 * 124);
    expect(rows.find((r) => r.name === 'Seraphine')!.picks).toBe(21);
  });
});

describe('teamMacro (M3 macro panel, per team)', () => {
  it('matches direct kills / duration counts for several teams', () => {
    for (const team of ['Gen.G', 'T1', 'Bilibili Gaming']) {
      const tg = filterGames(games, { team });
      let kills = 0;
      let conceded = 0;
      let duration = 0;
      for (const g of tg) {
        const side = g.blue_team.name === team ? 'blue' : 'red';
        const other = side === 'blue' ? 'red' : 'blue';
        kills += g.kills[side];
        conceded += g.kills[other];
        duration += g.game_length_seconds;
      }
      const m = teamMacro(games, team);
      expect(m.n).toBe(tg.length);
      expect(m.avg_kills).toBeCloseTo(kills / tg.length, 10);
      expect(m.avg_kills_conceded).toBeCloseTo(conceded / tg.length, 10);
      expect(m.avg_duration_seconds).toBeCloseTo(duration / tg.length, 10);
    }
  });
});

describe('macroOverall (M3 macro panel, whole sample)', () => {
  it('matches direct duration / kills means from raw data', () => {
    const m = macroOverall(games);
    expect(m.n).toBe(2666);
    const duration = games.reduce((a, g) => a + g.game_length_seconds, 0) / 2666;
    const kills = games.reduce((a, g) => a + g.kills.blue + g.kills.red, 0) / 2666;
    expect(m.avg_duration_seconds).toBeCloseTo(duration, 10);
    expect(m.avg_kills_per_game).toBeCloseTo(kills, 10);
    // Sanity: ~32.6 minutes and ~28.6 kills per game.
    expect(m.avg_duration_seconds).toBeGreaterThan(1900);
    expect(m.avg_duration_seconds).toBeLessThan(2000);
    expect(m.avg_kills_per_game).toBeGreaterThan(28);
    expect(m.avg_kills_per_game).toBeLessThan(29);
  });
});

describe('macroByGameInSeries (M3 macro panel)', () => {
  it('covers games 1-5, game counts sum to 2,666, blue wins sum to 1,494', () => {
    const rows = macroByGameInSeries(games);
    expect(rows.map((r) => r.game_in_series)).toEqual([1, 2, 3, 4, 5]);
    expect(rows.reduce((a, r) => a + r.games, 0)).toBe(2666);
    expect(rows.reduce((a, r) => a + r.blue_wins, 0)).toBe(1494);
    expect(rows.map((r) => r.games)).toEqual([1031, 913, 517, 145, 60]);
  });

  it('spot-check: game 1 matches direct counts from raw data', () => {
    const g1 = games.filter((g) => g.game_in_series === 1);
    const row = macroByGameInSeries(games).find((r) => r.game_in_series === 1)!;
    expect(row.games).toBe(g1.length);
    expect(row.blue_wins).toBe(g1.filter((g) => g.winner === 'blue').length);
    expect(row.blue_win_rate).toBeCloseTo(row.blue_wins / row.games, 10);
    expect(row.avg_duration_seconds).toBeCloseTo(
      g1.reduce((a, g) => a + g.game_length_seconds, 0) / g1.length,
      10,
    );
    expect(row.avg_kills_per_game).toBeCloseTo(
      g1.reduce((a, g) => a + g.kills.blue + g.kills.red, 0) / g1.length,
      10,
    );
  });
});

describe('fearlessPoolNarrowing (M3 macro panel)', () => {
  it('one row per game number, n_series = series reaching that game', () => {
    const rows = fearlessPoolNarrowing(games);
    expect(rows.map((r) => r.game_in_series)).toEqual([1, 2, 3, 4, 5]);
    expect(rows.map((r) => r.n_series)).toEqual([1031, 913, 517, 145, 60]);
    expect(rows.map((r) => r.max_possible)).toEqual([10, 20, 30, 40, 50]);
  });

  it('observed cumulative distinct champions sit just under the Hard Fearless maximum', () => {
    for (const r of fearlessPoolNarrowing(games)) {
      expect(r.avg_cumulative_champions_used).toBeLessThanOrEqual(r.max_possible);
      // No repeats inside a series under Hard Fearless, so the mean
      // stays within 2 champions of the maximum (small shortfall from
      // the 31 non-sequential derived series; game 5 sits exactly at
      // max - 2 with n = 60 series).
      expect(r.avg_cumulative_champions_used).toBeGreaterThanOrEqual(r.max_possible - 2);
    }
  });

  it('spot-check: game 2 mean matches an independent recomputation', () => {
    const bySeries = new Map<string, MatchGame[]>();
    for (const g of games) {
      const list = bySeries.get(g.series_id) ?? [];
      list.push(g);
      bySeries.set(g.series_id, list);
    }
    const vals: number[] = [];
    for (const sg of bySeries.values()) {
      const sorted = [...sg].sort((a, b) => a.game_in_series - b.game_in_series);
      if (!sorted.some((g) => g.game_in_series === 2)) continue;
      const seen = new Set<string>();
      for (const g of sorted) {
        if (g.game_in_series > 2) break;
        g.blue_team.picks.forEach((p) => seen.add(p));
        g.red_team.picks.forEach((p) => seen.add(p));
      }
      vals.push(seen.size);
    }
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const row = fearlessPoolNarrowing(games).find((r) => r.game_in_series === 2)!;
    expect(row.n_series).toBe(vals.length);
    expect(row.avg_cumulative_champions_used).toBeCloseTo(mean, 10);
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

  it('M3 aggregates are present and match fresh computations', () => {
    expect(aggregates.macro_overall).toEqual(macroOverall(games));
    expect(aggregates.macro_by_game_in_series).toEqual(macroByGameInSeries(games));
    expect(aggregates.fearless_pool).toEqual(fearlessPoolNarrowing(games));
    expect(aggregates.teams).toHaveLength(77);
    for (const t of aggregates.teams) {
      expect(t.champion_counters.length).toBeGreaterThan(0);
      expect(t.champion_counters.length).toBeLessThanOrEqual(20);
      expect(t.avg_kills).toBeCloseTo(teamMacro(games, t.name).avg_kills, 10);
      expect(t.avg_kills_conceded).toBeCloseTo(teamMacro(games, t.name).avg_kills_conceded, 10);
      expect(t.avg_duration_seconds).toBeCloseTo(teamMacro(games, t.name).avg_duration_seconds, 10);
    }
  });
});
