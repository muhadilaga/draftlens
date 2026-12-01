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
// file is ~200 KB vs the 3.06 MB raw dataset — the raw dataset is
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
      let e = byTeam.get(team.name);
      if (!e) {
        e = {
          pool: new Set(),
          n: 0,
          picks: new Map(),
          bans: new Map(),
        };
        byTeam.set(team.name, e);
      }
      e.n += 1;
      for (const name of team.picks) {
        const id = slug(name);
        e.pool.add(id);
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
  const teams = [...byTeam.entries()]
    .map(([name, e]) => ({
      name,
      kind: 'team',
      pool_depth: e.pool.size,
      pool: [...e.pool].sort(),
      n: e.n,
      top_picks: topCounts(e.picks, 5),
      top_bans: topCounts(e.bans, 5),
    }))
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
  };

  writeFileSync(OUTPUT, JSON.stringify(aggregates) + '\n');
  const bytes = Buffer.byteLength(JSON.stringify(aggregates));
  console.log(
    `wrote ${OUTPUT}\n  games=${n} champions=${champions.length} teams=${teams.length} ` +
      `players=${players.length} patches=${patches.length} size=${bytes} bytes`,
  );
}

main();
