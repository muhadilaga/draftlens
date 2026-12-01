// Tendency analytics for DraftLens (Track B, M2).
//
// Pure functions over the curated match sample (data/matches-sample.json).
// No new dependencies, no I/O, no imports from champions.ts (Track A),
// page.tsx (Track D), or any ML model file (Track C).
//
// RULE (hard): every aggregate number carries its sample size `n`.
// Rates are never returned without `n`. Small samples (n < 5) are
// shown as-is with their n — never hidden, never inflated.

import type {
  AnalyticsAggregates,
  AnalyticsFilter,
  ChampionStats,
  FearlessPoolStep,
  FirstSlotStats,
  MacroByGameInSeries,
  MacroOverall,
  MatchGame,
  PatchStats,
  PlayerStats,
  PoolDepth,
  Role,
  RoleStats,
  TeamChampionCounter,
  TeamDraft,
} from './types';

export type {
  AnalyticsAggregates,
  AnalyticsFilter,
  ChampionStats,
  FearlessPoolStep,
  FirstSlotStats,
  MacroByGameInSeries,
  MacroOverall,
  MatchGame,
  PatchStats,
  PlayerStats,
  PoolDepth,
  Role,
  RoleStats,
  TeamChampionCounter,
  TeamDraft,
} from './types';

/**
 * Champion slug id: display name lowercased, all non-alphanumeric
 * characters removed. Shared convention across tracks.
 *   "Kai'Sa" -> "kaisa", "K'Sante" -> "ksante", "Xin Zhao" -> "xinzhao",
 *   "Wukong" -> "wukong", "Cho'Gath" -> "chogath",
 *   "Dr. Mundo" -> "drmundo", "Nunu & Willump" -> "nunuwillump".
 */
export function championSlug(displayName: string): string {
  return displayName.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Apply an optional filter to a list of games (AND of all given fields). */
export function filterGames(games: MatchGame[], filter: AnalyticsFilter = {}): MatchGame[] {
  return games.filter(
    (g) =>
      (filter.patch === undefined || g.patch === filter.patch) &&
      (filter.league === undefined || g.league === filter.league) &&
      (filter.team === undefined ||
        g.blue_team.name === filter.team ||
        g.red_team.name === filter.team),
  );
}

function teamOf(game: MatchGame, side: 'blue' | 'red'): TeamDraft {
  return side === 'blue' ? game.blue_team : game.red_team;
}

function rate(count: number, n: number): number {
  return n === 0 ? 0 : count / n;
}

interface CountEntry {
  id: string;
  name: string;
  count: number;
}

function topCounts(
  counts: Map<string, { name: string; count: number }>,
  limit: number,
): CountEntry[] {
  return Array.from(counts.entries())
    .map(([id, v]) => ({ id, name: v.name, count: v.count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/**
 * Pick rate & ban rate per champion (overall), plus win rate when
 * picked and first-pick / first-ban counts.
 *
 * Definitions:
 * - pick_rate = games in which the champion was picked / n_games.
 *   (A champion can be picked at most once per game, so this is also
 *   the share of games featuring the pick.)
 * - ban_rate = games in which the champion was banned / n_games.
 * - win_rate = games won while picked / picks (n_picks = picks).
 *   null when picks === 0.
 * - first_picks / first_bans count picks[0] / bans[0] (slot 1) only.
 * Returns one entry per champion that was picked OR banned at least
 * once in the filtered population, sorted by picks desc.
 */
export function championPickBanRates(
  games: MatchGame[],
  filter: AnalyticsFilter = {},
): ChampionStats[] {
  const filtered = filterGames(games, filter);
  const n = filtered.length;
  const byId = new Map<
    string,
    { name: string; picks: number; bans: number; wins: number; first_picks: number; first_bans: number }
  >();

  const bump = (name: string) => {
    const id = championSlug(name);
    let e = byId.get(id);
    if (!e) {
      e = { name, picks: 0, bans: 0, wins: 0, first_picks: 0, first_bans: 0 };
      byId.set(id, e);
    }
    return e;
  };

  for (const g of filtered) {
    for (const side of ['blue', 'red'] as const) {
      const team = teamOf(g, side);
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

  return Array.from(byId.entries())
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
}

/**
 * Win rate per champion when picked, with n (= picks).
 * Same figures as championPickBanRates, trimmed to the win-rate view
 * and sorted by picks desc. Champions never picked are excluded
 * (their win rate is undefined, not 0).
 */
export function championWinRates(
  games: MatchGame[],
  filter: AnalyticsFilter = {},
): Pick<ChampionStats, 'id' | 'name' | 'wins' | 'win_rate' | 'n_picks'>[] {
  return championPickBanRates(games, filter)
    .filter((c) => c.picks > 0)
    .map((c) => ({ id: c.id, name: c.name, wins: c.wins, win_rate: c.win_rate, n_picks: c.picks }));
}

/**
 * Champion-pool depth per team: number of distinct champions the
 * team picked, plus the pool (slug ids). `n` = games the team played
 * in the filtered population. The filter narrows the game population;
 * every team appearing in those games gets an entry (so with
 * `filter.team` set, the entry for that team sits alongside its
 * opponents' pools in the same games).
 */
export function teamPoolDepth(games: MatchGame[], filter: AnalyticsFilter = {}): PoolDepth[] {
  const filtered = filterGames(games, filter);
  const byTeam = new Map<string, { pool: Set<string>; n: number }>();

  for (const g of filtered) {
    for (const side of ['blue', 'red'] as const) {
      const team = teamOf(g, side);
      let e = byTeam.get(team.name);
      if (!e) {
        e = { pool: new Set(), n: 0 };
        byTeam.set(team.name, e);
      }
      e.n += 1;
      for (const name of team.picks) e.pool.add(championSlug(name));
    }
  }

  return Array.from(byTeam.entries())
    .map(([name, e]) => ({
      name,
      kind: 'team' as const,
      pool_depth: e.pool.size,
      pool: Array.from(e.pool).sort(),
      n: e.n,
    }))
    .sort((a, b) => b.pool_depth - a.pool_depth || a.name.localeCompare(b.name));
}

/**
 * Champion-pool depth per player, with roles played, per-champion
 * pick counts, and most-played champion(s) (ties included).
 * `n` = games the player appeared in. Players are keyed by display
 * name as recorded in the data.
 */
export function playerPoolDepth(games: MatchGame[], filter: AnalyticsFilter = {}): PlayerStats[] {
  const filtered = filterGames(games, filter);
  const byPlayer = new Map<
    string,
    { pool: Set<string>; n: number; roles: Set<Role>; counts: Map<string, { name: string; count: number }> }
  >();

  for (const g of filtered) {
    for (const side of ['blue', 'red'] as const) {
      for (const p of teamOf(g, side).players) {
        let e = byPlayer.get(p.player);
        if (!e) {
          e = { pool: new Set(), n: 0, roles: new Set(), counts: new Map() };
          byPlayer.set(p.player, e);
        }
        e.n += 1;
        e.roles.add(p.position);
        const id = championSlug(p.champion);
        e.pool.add(id);
        const c = e.counts.get(id) ?? { name: p.champion, count: 0 };
        c.count += 1;
        e.counts.set(id, c);
      }
    }
  }

  return Array.from(byPlayer.entries())
    .map(([name, e]) => {
      const champion_counts: Record<string, number> = {};
      let max = 0;
      for (const [id, c] of Array.from(e.counts)) {
        champion_counts[id] = c.count;
        if (c.count > max) max = c.count;
      }
      const most_played = Array.from(e.counts.entries())
        .filter(([, c]) => c.count === max)
        .map(([id, c]) => ({ id, name: c.name, count: c.count }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        name,
        kind: 'player' as const,
        pool_depth: e.pool.size,
        pool: Array.from(e.pool).sort(),
        n: e.n,
        roles: Array.from(e.roles).sort() as Role[],
        most_played,
        champion_counts,
      };
    })
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

/**
 * First-pick & first-ban tendencies: champions appearing in slot 1
 * (picks[0] / bans[0]).
 * - Without `filter.team`: counts across both teams (each game
 *   contributes 2 first-picks and 2 first-bans, so n = games and the
 *   two counts per champion sum to at most 2n across champions).
 * - With `filter.team`: only that team's own slot-1 choices.
 * Sorted by first_picks desc, then first_bans desc.
 */
export function firstSlotTendencies(
  games: MatchGame[],
  filter: AnalyticsFilter = {},
): FirstSlotStats[] {
  const filtered = filterGames(games, filter);
  const n = filtered.length;
  const byId = new Map<string, { name: string; first_picks: number; first_bans: number }>();

  const bump = (name: string) => {
    const id = championSlug(name);
    let e = byId.get(id);
    if (!e) {
      e = { name, first_picks: 0, first_bans: 0 };
      byId.set(id, e);
    }
    return e;
  };

  for (const g of filtered) {
    const sides: ('blue' | 'red')[] =
      filter.team === undefined
        ? ['blue', 'red']
        : g.blue_team.name === filter.team
          ? ['blue']
          : ['red'];
    for (const side of sides) {
      const team = teamOf(g, side);
      bump(team.picks[0]).first_picks += 1;
      bump(team.bans[0]).first_bans += 1;
    }
  }

  return Array.from(byId.entries())
    .map(([id, e]) => ({ id, name: e.name, first_picks: e.first_picks, first_bans: e.first_bans, n }))
    .sort((a, b) => b.first_picks - a.first_picks || b.first_bans - a.first_bans || a.name.localeCompare(b.name));
}

/**
 * Per-role aggregates: pool depth and top picks for each of the five
 * roles (top / jng / mid / bot / sup). `n` = games in the filtered
 * population; each game contributes 2 picks per role (one per team).
 */
export function roleStats(games: MatchGame[], filter: AnalyticsFilter = {}): RoleStats[] {
  const filtered = filterGames(games, filter);
  const n = filtered.length;
  const roles: Role[] = ['top', 'jng', 'mid', 'bot', 'sup'];
  return roles.map((role) => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const g of filtered) {
      for (const side of ['blue', 'red'] as const) {
        for (const p of teamOf(g, side).players) {
          if (p.position !== role) continue;
          const id = championSlug(p.champion);
          const c = counts.get(id) ?? { name: p.champion, count: 0 };
          c.count += 1;
          counts.set(id, c);
        }
      }
    }
    return {
      role,
      pool_depth: counts.size,
      top_picks: topCounts(counts, 10),
      n,
    };
  });
}

/** Per-patch aggregates: game count + top picks / top bans on that patch. */
export function patchStats(games: MatchGame[], filter: AnalyticsFilter = {}): PatchStats[] {
  const filtered = filterGames(games, filter);
  const byPatch = new Map<
    string,
    { games: number; picks: Map<string, { name: string; count: number }>; bans: Map<string, { name: string; count: number }> }
  >();

  for (const g of filtered) {
    let e = byPatch.get(g.patch);
    if (!e) {
      e = { games: 0, picks: new Map(), bans: new Map() };
      byPatch.set(g.patch, e);
    }
    e.games += 1;
    for (const side of ['blue', 'red'] as const) {
      const team = teamOf(g, side);
      for (const name of team.picks) {
        const id = championSlug(name);
        const c = e.picks.get(id) ?? { name, count: 0 };
        c.count += 1;
        e.picks.set(id, c);
      }
      for (const name of team.bans) {
        const id = championSlug(name);
        const c = e.bans.get(id) ?? { name, count: 0 };
        c.count += 1;
        e.bans.set(id, c);
      }
    }
  }

  return Array.from(byPatch.entries())
    .map(([patch, e]) => ({
      patch,
      games: e.games,
      top_picks: topCounts(e.picks, 5),
      top_bans: topCounts(e.bans, 5),
    }))
    .sort((a, b) => a.patch.localeCompare(b.patch));
}

/** Number of blue-side wins in the (filtered) games. */
export function blueWins(games: MatchGame[], filter: AnalyticsFilter = {}): { blue_wins: number; n: number } {
  const filtered = filterGames(games, filter);
  return { blue_wins: filtered.filter((g) => g.winner === 'blue').length, n: filtered.length };
}

/**
 * Per-champion counter figures for ONE team: that team's OWN picks,
 * wins while picking, bans, and slot-1 choices.
 *
 * `team` is an exact team name; only games that team played are used,
 * and only that team's own picks/bans are counted (the opponent's
 * picks/bans in the same games are ignored). Returns one entry per
 * champion the team picked OR banned at least once, sorted by picks
 * desc, then bans desc.
 *
 * Definitions mirror championPickBanRates, but scoped to the team:
 * - win_rate = games the team won while picking the champion / picks
 *   (n_picks = picks). null when picks === 0. This is an observed
 *   association in the team's games — it mixes opponent strength,
 *   side, patch and draft context, and must always be shown with n.
 * - first_picks / first_bans count the team's picks[0] / bans[0] only.
 */
export function teamChampionCounters(games: MatchGame[], team: string): TeamChampionCounter[] {
  const filtered = filterGames(games, { team });
  const n = filtered.length;
  const byId = new Map<
    string,
    { name: string; picks: number; wins: number; bans: number; first_picks: number; first_bans: number }
  >();

  const bump = (name: string) => {
    const id = championSlug(name);
    let e = byId.get(id);
    if (!e) {
      e = { name, picks: 0, wins: 0, bans: 0, first_picks: 0, first_bans: 0 };
      byId.set(id, e);
    }
    return e;
  };

  for (const g of filtered) {
    const side = g.blue_team.name === team ? 'blue' : 'red';
    const own = teamOf(g, side);
    const won = g.winner === side;
    own.picks.forEach((name, i) => {
      const e = bump(name);
      e.picks += 1;
      if (won) e.wins += 1;
      if (i === 0) e.first_picks += 1;
    });
    own.bans.forEach((name, i) => {
      const e = bump(name);
      e.bans += 1;
      if (i === 0) e.first_bans += 1;
    });
  }

  return Array.from(byId.entries())
    .map(([id, e]) => ({
      id,
      name: e.name,
      picks: e.picks,
      wins: e.wins,
      win_rate: e.picks === 0 ? null : e.wins / e.picks,
      bans: e.bans,
      first_picks: e.first_picks,
      first_bans: e.first_bans,
      n,
      n_picks: e.picks,
    }))
    .sort((a, b) => b.picks - a.picks || b.bans - a.bans || a.name.localeCompare(b.name));
}

/**
 * Macro context for one team: mean kills scored, mean kills conceded
 * and mean game duration across the team's games. `n` = games the
 * team played. Kills/duration come straight from the dataset columns
 * (kills.{blue,red}, game_length_seconds) — no objective, jungle or
 * first-blood data exists in this dataset and none is claimed here.
 */
export function teamMacro(
  games: MatchGame[],
  team: string,
): { avg_kills: number; avg_kills_conceded: number; avg_duration_seconds: number; n: number } {
  const filtered = filterGames(games, { team });
  const n = filtered.length;
  let kills = 0;
  let conceded = 0;
  let duration = 0;
  for (const g of filtered) {
    const side = g.blue_team.name === team ? 'blue' : 'red';
    const other = side === 'blue' ? 'red' : 'blue';
    kills += g.kills[side];
    conceded += g.kills[other];
    duration += g.game_length_seconds;
  }
  return {
    avg_kills: rate(kills, n),
    avg_kills_conceded: rate(conceded, n),
    avg_duration_seconds: rate(duration, n),
    n,
  };
}

/**
 * Whole-sample macro context: mean game duration and mean total kills
 * per game. Both figures come from dataset columns only
 * (game_length_seconds, kills.{blue,red}).
 */
export function macroOverall(games: MatchGame[], filter: AnalyticsFilter = {}): MacroOverall {
  const filtered = filterGames(games, filter);
  const n = filtered.length;
  let duration = 0;
  let kills = 0;
  for (const g of filtered) {
    duration += g.game_length_seconds;
    kills += g.kills.blue + g.kills.red;
  }
  return { avg_duration_seconds: rate(duration, n), avg_kills_per_game: rate(kills, n), n };
}

/**
 * Macro context per game number inside a series (game_in_series 1–5):
 * blue-side win rate, mean duration and mean total kills per game at
 * each game number. One row per game number present in the (filtered)
 * population, sorted ascending. `games` is the row's n.
 */
export function macroByGameInSeries(
  games: MatchGame[],
  filter: AnalyticsFilter = {},
): MacroByGameInSeries[] {
  const filtered = filterGames(games, filter);
  const byGame = new Map<number, { games: number; blue_wins: number; duration: number; kills: number }>();
  for (const g of filtered) {
    let e = byGame.get(g.game_in_series);
    if (!e) {
      e = { games: 0, blue_wins: 0, duration: 0, kills: 0 };
      byGame.set(g.game_in_series, e);
    }
    e.games += 1;
    if (g.winner === 'blue') e.blue_wins += 1;
    e.duration += g.game_length_seconds;
    e.kills += g.kills.blue + g.kills.red;
  }
  return Array.from(byGame.entries())
    .map(([game_in_series, e]) => ({
      game_in_series,
      games: e.games,
      blue_wins: e.blue_wins,
      blue_win_rate: rate(e.blue_wins, e.games),
      avg_duration_seconds: rate(e.duration, e.games),
      avg_kills_per_game: rate(e.kills, e.games),
    }))
    .sort((a, b) => a.game_in_series - b.game_in_series);
}

/**
 * Fearless pool narrowing: for each game number k (1–5), the mean
 * cumulative number of DISTINCT champions picked (both teams) in a
 * series up to and including game k, across the series that reached
 * game k. `max_possible` is 10 per game (10 champions picked per
 * game); under Hard Fearless no champion repeats inside a series, so
 * the observed mean sits just under the maximum.
 *
 * Grouping uses the derived `series_id` (see data/README.md): a series
 * spanning two calendar dates is split into two ids, and 31 of 1,061
 * series have non-sequential game numbers. Games are ordered by
 * game_in_series within each series; a series counts toward game k
 * only if it has a game numbered k.
 */
export function fearlessPoolNarrowing(
  games: MatchGame[],
  filter: AnalyticsFilter = {},
): FearlessPoolStep[] {
  const filtered = filterGames(games, filter);
  const bySeries = new Map<string, MatchGame[]>();
  for (const g of filtered) {
    const list = bySeries.get(g.series_id) ?? [];
    list.push(g);
    bySeries.set(g.series_id, list);
  }
  // cumulative distinct champions per series, keyed by game number
  const sums = new Map<number, { total: number; n_series: number }>();
  for (const seriesGames of Array.from(bySeries.values())) {
    const sorted = [...seriesGames].sort((a, b) => a.game_in_series - b.game_in_series);
    const seen = new Set<string>();
    for (const g of sorted) {
      for (const side of ['blue', 'red'] as const) {
        for (const name of teamOf(g, side).picks) seen.add(name);
      }
      const e = sums.get(g.game_in_series) ?? { total: 0, n_series: 0 };
      e.total += seen.size;
      e.n_series += 1;
      sums.set(g.game_in_series, e);
    }
  }
  return Array.from(sums.entries())
    .map(([game_in_series, e]) => ({
      game_in_series,
      avg_cumulative_champions_used: rate(e.total, e.n_series),
      max_possible: 10 * game_in_series,
      n_series: e.n_series,
    }))
    .sort((a, b) => a.game_in_series - b.game_in_series);
}

/**
 * Full precompute: every aggregate the dashboard needs, in the same
 * shape written to aggregates.json by scripts/build-analytics.mjs.
 * Team entries additionally carry top picks / top bans.
 */
export function aggregateAll(games: MatchGame[]): AnalyticsAggregates {
  const dates = games.map((g) => g.date.slice(0, 10)).sort();
  const champions = championPickBanRates(games);
  const teams = teamPoolDepth(games).map((t) => {
    const tg = filterGames(games, { team: t.name });
    const pickCounts = new Map<string, { name: string; count: number }>();
    const banCounts = new Map<string, { name: string; count: number }>();
    for (const g of tg) {
      const team = g.blue_team.name === t.name ? g.blue_team : g.red_team;
      for (const name of team.picks) {
        const id = championSlug(name);
        const c = pickCounts.get(id) ?? { name, count: 0 };
        c.count += 1;
        pickCounts.set(id, c);
      }
      for (const name of team.bans) {
        const id = championSlug(name);
        const c = banCounts.get(id) ?? { name, count: 0 };
        c.count += 1;
        banCounts.set(id, c);
      }
    }
    // Counter figures: union of the team's top 5 by picks, top 5 by
    // bans, top 5 by first-picks and top 5 by first-bans (deduplicated),
    // sorted by picks desc. Full per-champion figures come from
    // teamChampionCounters(); only this trimmed union is precomputed.
    const counters = teamChampionCounters(games, t.name);
    const keep = new Map<string, TeamChampionCounter>();
    const take = (rows: TeamChampionCounter[]) => {
      for (const r of rows.slice(0, 5)) keep.set(r.id, r);
    };
    // Every sort below ends with a name tie-break so the top-5 cut is
    // deterministic (identical to scripts/build-analytics.mjs, whose
    // input order differs — Map insertion order vs this sorted list).
    take([...counters].sort((a, b) => b.picks - a.picks || b.bans - a.bans || a.name.localeCompare(b.name)));
    take([...counters].sort((a, b) => b.bans - a.bans || b.picks - a.picks || a.name.localeCompare(b.name)));
    take([...counters].sort((a, b) => b.first_picks - a.first_picks || b.picks - a.picks || a.name.localeCompare(b.name)));
    take([...counters].sort((a, b) => b.first_bans - a.first_bans || b.bans - a.bans || a.name.localeCompare(b.name)));
    const champion_counters = Array.from(keep.values()).sort(
      (a, b) => b.picks - a.picks || b.bans - a.bans || a.name.localeCompare(b.name),
    );
    const macro = teamMacro(games, t.name);
    return {
      ...t,
      top_picks: topCounts(pickCounts, 5),
      top_bans: topCounts(banCounts, 5),
      avg_kills: macro.avg_kills,
      avg_kills_conceded: macro.avg_kills_conceded,
      avg_duration_seconds: macro.avg_duration_seconds,
      champion_counters,
    };
  });

  return {
    meta: {
      generated_from: 'data/matches-sample.json',
      games: games.length,
      date_range: [dates[0], dates[dates.length - 1]],
      patches: Array.from(new Set(games.map((g) => g.patch))).sort(),
      leagues: Array.from(new Set(games.map((g) => g.league))).sort(),
      blue_wins: games.filter((g) => g.winner === 'blue').length,
      distinct_champions_picked: new Set(
        games.flatMap((g) => [...g.blue_team.picks, ...g.red_team.picks]),
      ).size,
      partial_games: games.filter((g) => g.data_completeness === 'partial').length,
    },
    champions,
    teams,
    players: playerPoolDepth(games),
    roles: roleStats(games),
    patches: patchStats(games),
    macro_overall: macroOverall(games),
    macro_by_game_in_series: macroByGameInSeries(games),
    fearless_pool: fearlessPoolNarrowing(games),
  };
}
