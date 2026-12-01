// Precompute DraftLens tendency aggregates (Track B, M2).
//
//   node scripts/build-analytics.mjs
//
// Reads data/matches-sample.json (raw, ~3.06 MB) and writes the
// compact aggregate file src/lib/analytics/aggregates.json.
//
// Pure Node, no new dependencies. The aggregation logic here mirrors
// src/lib/analytics/index.ts (aggregateAll); the vitest suite
// (src/lib/analytics/analytics.test.ts) recomputes the same figures
// from the raw JSON with the TS module and compares them against
// this file, so any drift between the two implementations is caught.
//
// Why src/lib/analytics/aggregates.json (not public/):
// the aggregates are a typed data module for the app, imported with
// `import aggregates from './aggregates.json'` (resolveJsonModule is
// on). Next.js bundles the JSON only if a page imports it, and the
// file is ~490 KB vs the 3.06 MB raw dataset — the raw dataset is
// NEVER imported by client code.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INPUT = path.join(root, 'data', 'matches-sample.json');
const OUTPUT = path.join(root, 'src', 'lib', 'analytics', 'aggregates.json');

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const rate = (count, n) => (n === 0 ? 0 : count / n);
const topCounts = (counts, limit) =>
  [...counts.entries()]
    .map(([id, v]) => ({ id, name: v.name, count: v.count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);

function main() {
  const games = JSON.parse(readFileSync(INPUT, 'utf8'));
  const n = games.length;

  // --- per-champion ---
  const byChamp = new Map();
  const bump = (name) => {
    const id = slug(name);
    let e = byChamp.get(id);
    if (!e) {
      e = { name, picks: 0, bans: 0, wins: 0, first_picks: 0, first_bans: 0 };
      byChamp.set(id, e);
    }
    return e;
  };
  for (const g of games) {
    for (const side of ['blue', 'red']) {
      const team = g[`${side}_team`];
      const won = g.winner === side;
      team.picks.forEach((name, i) => {
        const e = bump(name);
        e.picks += 1;
        if (won) e.wins += 1;
        if (i === 0) e.first_picks += 1;
      });
      team.bans.forEach((name, i) => {
        const e = bump(name);
        e.bans += 1;
        if (i === 0) e.first_bans += 1;
      });
    }
  }
  const champions = [...byChamp.entries()]
    .map(([id, e]) => ({
      id,
      name: e.name,
      picks: e.picks,
      pick_rate: rate(e.picks, n),
      bans: e.bans,
      ban_rate: rate(e.bans, n),
      wins: e.wins,
      win_rate: e.picks === 0 ? null : e.wins / e.picks,
      first_picks: e.first_picks,
      first_bans: e.first_bans,
      n_games: n,
      n_picks: e.picks,
    }))
    .sort((a, b) => b.picks - a.picks || a.name.localeCompare(b.name));

  // --- per-team ---
  const byTeam = new Map();
  for (const g of games) {
    for (const side of ['blue', 'red']) {
      const team = g[`${side}_team`];
      const other = side === 'blue' ? 'red' : 'blue';
      let e = byTeam.get(team.name);
      if (!e) {
        e = {
          pool: new Set(),
          n: 0,
          picks: new Map(),
          bans: new Map(),
          counters: new Map(),
          kills: 0,
          killsConceded: 0,
          duration: 0,
        };
        byTeam.set(team.name, e);
      }
      e.n += 1;
      e.kills += g.kills[side];
      e.killsConceded += g.kills[other];
      e.duration += g.game_length_seconds;
      const won = g.winner === side;
      const bump = (name) => {
        const id = slug(name);
        let c = e.counters.get(id);
        if (!c) {
          c = { id, name, picks: 0, wins: 0, bans: 0, first_picks: 0, first_bans: 0 };
          e.counters.set(id, c);
        }
        return c;
      };
      team.picks.forEach((name, i) => {
        const id = slug(name);
        e.pool.add(id);
        const c = e.picks.get(id) ?? { name, count: 0 };
        c.count += 1;
        e.picks.set(id, c);
        const cc = bump(name);
        cc.picks += 1;
        if (won) cc.wins += 1;
        if (i === 0) cc.first_picks += 1;
      });
      team.bans.forEach((name, i) => {
        const id = slug(name);
        const c = e.bans.get(id) ?? { name, count: 0 };
        c.count += 1;
        e.bans.set(id, c);
        const cc = bump(name);
        cc.bans += 1;
        if (i === 0) cc.first_bans += 1;
      });
    }
  }
  const teams = [...byTeam.entries()]
    .map(([name, e]) => {
      // Union of top 5 by picks / bans / first-picks / first-bans.
      const counters = [...e.counters.values()].map((c) => ({
        ...c,
        win_rate: c.picks === 0 ? null : c.wins / c.picks,
        n: e.n,
        n_picks: c.picks,
      }));
      const keep = new Map();
      const take = (rows) => {
        for (const r of rows.slice(0, 5)) keep.set(r.id, r);
      };
      // Every sort ends with a name tie-break so the top-5 cut is
      // deterministic (identical to src/lib/analytics/index.ts, whose
      // input order differs — sorted list vs this Map insertion order).
      take([...counters].sort((a, b) => b.picks - a.picks || b.bans - a.bans || a.name.localeCompare(b.name)));
      take([...counters].sort((a, b) => b.bans - a.bans || b.picks - a.picks || a.name.localeCompare(b.name)));
      take([...counters].sort((a, b) => b.first_picks - a.first_picks || b.picks - a.picks || a.name.localeCompare(b.name)));
      take([...counters].sort((a, b) => b.first_bans - a.first_bans || b.bans - a.bans || a.name.localeCompare(b.name)));
      const champion_counters = [...keep.values()].sort(
        (a, b) => b.picks - a.picks || b.bans - a.bans || a.name.localeCompare(b.name),
      );
      return {
        name,
        kind: 'team',
        pool_depth: e.pool.size,
        pool: [...e.pool].sort(),
        n: e.n,
        top_picks: topCounts(e.picks, 5),
        top_bans: topCounts(e.bans, 5),
        avg_kills: rate(e.kills, e.n),
        avg_kills_conceded: rate(e.killsConceded, e.n),
        avg_duration_seconds: rate(e.duration, e.n),
        champion_counters,
      };
    })
    .sort((a, b) => b.pool_depth - a.pool_depth || a.name.localeCompare(b.name));

  // --- per-player ---
  const byPlayer = new Map();
  for (const g of games) {
    for (const side of ['blue', 'red']) {
      for (const p of g[`${side}_team`].players) {
        let e = byPlayer.get(p.player);
        if (!e) {
          e = { pool: new Set(), n: 0, roles: new Set(), counts: new Map() };
          byPlayer.set(p.player, e);
        }
        e.n += 1;
        e.roles.add(p.position);
        const id = slug(p.champion);
        e.pool.add(id);
        const c = e.counts.get(id) ?? { name: p.champion, count: 0 };
        c.count += 1;
        e.counts.set(id, c);
      }
    }
  }
  const players = [...byPlayer.entries()]
    .map(([name, e]) => {
      const champion_counts = {};
      let max = 0;
      for (const [id, c] of e.counts) {
        champion_counts[id] = c.count;
        if (c.count > max) max = c.count;
      }
      return {
        name,
        kind: 'player',
        pool_depth: e.pool.size,
        pool: [...e.pool].sort(),
        n: e.n,
        roles: [...e.roles].sort(),
        most_played: [...e.counts.entries()]
          .filter(([, c]) => c.count === max)
          .map(([id, c]) => ({ id, name: c.name, count: c.count }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        champion_counts,
      };
    })
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

  // --- per-role ---
  const roles = ['top', 'jng', 'mid', 'bot', 'sup'].map((role) => {
    const counts = new Map();
    for (const g of games) {
      for (const side of ['blue', 'red']) {
        for (const p of g[`${side}_team`].players) {
          if (p.position !== role) continue;
          const id = slug(p.champion);
          const c = counts.get(id) ?? { name: p.champion, count: 0 };
          c.count += 1;
          counts.set(id, c);
        }
      }
    }
    return { role, pool_depth: counts.size, top_picks: topCounts(counts, 10), n };
  });

  // --- per-patch ---
  const byPatch = new Map();
  for (const g of games) {
    let e = byPatch.get(g.patch);
    if (!e) {
      e = { games: 0, picks: new Map(), bans: new Map() };
      byPatch.set(g.patch, e);
    }
    e.games += 1;
    for (const side of ['blue', 'red']) {
      const team = g[`${side}_team`];
      for (const name of team.picks) {
        const id = slug(name);
        const c = e.picks.get(id) ?? { name, count: 0 };
        c.count += 1;
        e.picks.set(id, c);
      }
      for (const name of team.bans) {
        const id = slug(name);
        const c = e.bans.get(id) ?? { name, count: 0 };
        c.count += 1;
        e.bans.set(id, c);
      }
    }
  }
  const patches = [...byPatch.entries()]
    .map(([patch, e]) => ({
      patch,
      games: e.games,
      top_picks: topCounts(e.picks, 5),
      top_bans: topCounts(e.bans, 5),
    }))
    .sort((a, b) => a.patch.localeCompare(b.patch));

  // --- macro context (whole sample) ---
  const macro_overall = {
    avg_duration_seconds: rate(
      games.reduce((a, g) => a + g.game_length_seconds, 0),
      n,
    ),
    avg_kills_per_game: rate(
      games.reduce((a, g) => a + g.kills.blue + g.kills.red, 0),
      n,
    ),
    n,
  };

  // --- macro per game number inside a series ---
  const byGameNo = new Map();
  for (const g of games) {
    let e = byGameNo.get(g.game_in_series);
    if (!e) {
      e = { games: 0, blue_wins: 0, duration: 0, kills: 0 };
      byGameNo.set(g.game_in_series, e);
    }
    e.games += 1;
    if (g.winner === 'blue') e.blue_wins += 1;
    e.duration += g.game_length_seconds;
    e.kills += g.kills.blue + g.kills.red;
  }
  const macro_by_game_in_series = [...byGameNo.entries()]
    .map(([game_in_series, e]) => ({
      game_in_series,
      games: e.games,
      blue_wins: e.blue_wins,
      blue_win_rate: rate(e.blue_wins, e.games),
      avg_duration_seconds: rate(e.duration, e.games),
      avg_kills_per_game: rate(e.kills, e.games),
    }))
    .sort((a, b) => a.game_in_series - b.game_in_series);

  // --- Fearless pool narrowing: cumulative distinct champions per series ---
  const bySeries = new Map();
  for (const g of games) {
    const list = bySeries.get(g.series_id) ?? [];
    list.push(g);
    bySeries.set(g.series_id, list);
  }
  const poolSums = new Map();
  for (const seriesGames of bySeries.values()) {
    const sorted = [...seriesGames].sort((a, b) => a.game_in_series - b.game_in_series);
    const seen = new Set();
    for (const g of sorted) {
      for (const side of ['blue', 'red']) {
        for (const name of g[`${side}_team`].picks) seen.add(name);
      }
      const e = poolSums.get(g.game_in_series) ?? { total: 0, n_series: 0 };
      e.total += seen.size;
      e.n_series += 1;
      poolSums.set(g.game_in_series, e);
    }
  }
  const fearless_pool = [...poolSums.entries()]
    .map(([game_in_series, e]) => ({
      game_in_series,
      avg_cumulative_champions_used: rate(e.total, e.n_series),
      max_possible: 10 * game_in_series,
      n_series: e.n_series,
    }))
    .sort((a, b) => a.game_in_series - b.game_in_series);

  const dates = games.map((g) => g.date.slice(0, 10)).sort();
  const aggregates = {
    meta: {
      generated_from: 'data/matches-sample.json',
      games: n,
      date_range: [dates[0], dates[dates.length - 1]],
      patches: [...new Set(games.map((g) => g.patch))].sort(),
      leagues: [...new Set(games.map((g) => g.league))].sort(),
      blue_wins: games.filter((g) => g.winner === 'blue').length,
      distinct_champions_picked: new Set(
        games.flatMap((g) => [...g.blue_team.picks, ...g.red_team.picks]),
      ).size,
      partial_games: games.filter((g) => g.data_completeness === 'partial').length,
    },
    champions,
    teams,
    players,
    roles,
    patches,
    macro_overall,
    macro_by_game_in_series,
    fearless_pool,
  };

  writeFileSync(OUTPUT, JSON.stringify(aggregates) + '\n');
  const bytes = Buffer.byteLength(JSON.stringify(aggregates));
  console.log(
    `wrote ${OUTPUT}\n  games=${n} champions=${champions.length} teams=${teams.length} ` +
      `players=${players.length} patches=${patches.length} size=${bytes} bytes`,
  );
}

main();
