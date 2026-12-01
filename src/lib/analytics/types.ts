// Types for DraftLens tendency analytics (Track B, M2).
//
// These types mirror the game objects in data/matches-sample.json
// (Oracle's Elixir 2026, see data/README.md). They are intentionally
// self-contained: this module must NOT import champions.ts (Track A)
// or any ML model file (Track C).

/** One side of a game: picks/bans in OE pick/ban order (slot 1..5). */
export interface TeamDraft {
  name: string;
  picks: string[]; // 5 display names, pick1..pick5
  bans: string[]; // 5 display names, ban1..ban5
  players: PlayerDraft[];
}

export interface PlayerDraft {
  position: Role;
  player: string;
  champion: string; // display name
}

export type Role = 'top' | 'jng' | 'mid' | 'bot' | 'sup';

export type Side = 'blue' | 'red';

/** One professional game, as stored in data/matches-sample.json. */
export interface MatchGame {
  game_id: string;
  series_id: string;
  date: string;
  league: string;
  split: string;
  playoffs: boolean;
  game_in_series: number;
  patch: string; // e.g. "16.01" (game patch 26.01)
  blue_team: TeamDraft;
  red_team: TeamDraft;
  winner: Side;
  game_length_seconds: number;
  kills: { blue: number; red: number };
  data_completeness: 'complete' | 'partial';
}

/**
 * Optional filter applied before aggregating.
 * - `patch`: exact patch string, e.g. "16.20".
 * - `league`: exact league code, e.g. "LCK".
 * - `team`: exact team name; keeps games where that team played on
 *   either side.
 * All three may be combined (AND).
 */
export interface AnalyticsFilter {
  patch?: string;
  league?: string;
  team?: string;
}

/**
 * Rule: every aggregate number carries its sample size `n`.
 * `n` is the number of games the figure is based on, unless the
 * field name says otherwise (e.g. `n_picks` for a win rate computed
 * over picks). Rates are NEVER returned without their `n`.
 * Small samples (n < 5) are shown as-is with their n — never hidden
 * and never inflated.
 */

/** Pick / ban / win / first-pick / first-ban figures for one champion. */
export interface ChampionStats {
  /** Slug id, see championSlug(): display name lowercased, non-alphanumerics removed. */
  id: string;
  /** Display name as it appears in the data, e.g. "Kai'Sa". */
  name: string;
  /** Games in which the champion was picked (counted once per game). */
  picks: number;
  /** picks / n_games. */
  pick_rate: number;
  /** Games in which the champion was banned. */
  bans: number;
  /** bans / n_games. */
  ban_rate: number;
  /** Games won while the champion was picked. */
  wins: number;
  /** wins / picks. null when picks === 0 (no games to rate). */
  win_rate: number | null;
  /** Times the champion was the first pick of its team (picks[0]). */
  first_picks: number;
  /** Times the champion was the first ban of its team (bans[0]). */
  first_bans: number;
  /** Sample size: games in the (filtered) population. Denominator of pick_rate / ban_rate. */
  n_games: number;
  /** Sample size for win_rate: equals picks. */
  n_picks: number;
}

/** Champion-pool depth for one team or one player. */
export interface PoolDepth {
  /** Team name, or player name (see `kind`). */
  name: string;
  /** 'team' | 'player'. */
  kind: 'team' | 'player';
  /** Number of distinct champions picked. */
  pool_depth: number;
  /** Slug ids of the distinct champions picked. */
  pool: string[];
  /** Sample size: games the team/player appears in. */
  n: number;
}

/** Most-played champion(s) for one player. */
export interface PlayerStats extends PoolDepth {
  kind: 'player';
  /** Roles the player appeared in (usually one). */
  roles: Role[];
  /** The champion(s) the player picked most often (ties included). */
  most_played: { id: string; name: string; count: number }[];
  /** Per-champion pick counts for this player, slug id -> count. */
  champion_counts: Record<string, number>;
}

/** First-pick / first-ban tendency for one champion, optionally per team. */
export interface FirstSlotStats {
  id: string;
  name: string;
  /** Times picked in slot 1 (picks[0]) by the (filtered) team(s). */
  first_picks: number;
  /** Times banned in slot 1 (bans[0]) by the (filtered) team(s). */
  first_bans: number;
  /** Sample size: games in the (filtered) population. */
  n: number;
}

/** Per-role aggregate (role = position on the team). */
export interface RoleStats {
  role: Role;
  /** Distinct champions picked in this role. */
  pool_depth: number;
  /** Top picked champions in this role, slug id -> count, sorted desc. */
  top_picks: { id: string; name: string; count: number }[];
  /** Sample size: games in the (filtered) population (each game has one pick per role per team). */
  n: number;
}

/** Per-patch aggregate. */
export interface PatchStats {
  patch: string;
  /** Games on this patch. */
  games: number;
  top_picks: { id: string; name: string; count: number }[];
  top_bans: { id: string; name: string; count: number }[];
}

/** Per-champion counter figures for ONE team: that team's OWN picks/bans.
 *
 * Unlike ChampionStats (which counts a champion across both teams in
 * the filtered population), this counts only what the team itself did:
 * its own picks, its own wins while picking the champion, its own bans
 * and its own slot-1 choices. Used by the counter-strategy cards.
 */
export interface TeamChampionCounter {
  /** Slug id, see championSlug(). */
  id: string;
  /** Display name as it appears in the data. */
  name: string;
  /** Times the team picked the champion. */
  picks: number;
  /** Times the team won while picking the champion. */
  wins: number;
  /** wins / picks. null when picks === 0 (never picked, only banned). */
  win_rate: number | null;
  /** Times the team banned the champion. */
  bans: number;
  /** Times the champion was the team's first pick (picks[0]). */
  first_picks: number;
  /** Times the champion was the team's first ban (bans[0]). */
  first_bans: number;
  /** Sample size: games the team played. Denominator of first-pick / first-ban shares. */
  n: number;
  /** Sample size for win_rate: equals picks. */
  n_picks: number;
}

/** Whole-sample macro context: game length and kills. */
export interface MacroOverall {
  /** Mean game_length_seconds across the (filtered) games. */
  avg_duration_seconds: number;
  /** Mean (blue kills + red kills) per game. */
  avg_kills_per_game: number;
  /** Sample size: games in the (filtered) population. */
  n: number;
}

/** Macro context per game number inside a series (game_in_series 1–5). */
export interface MacroByGameInSeries {
  game_in_series: number;
  /** Games played at this game number. */
  games: number;
  /** Games at this game number won by the blue side. */
  blue_wins: number;
  /** blue_wins / games. */
  blue_win_rate: number;
  /** Mean game_length_seconds at this game number. */
  avg_duration_seconds: number;
  /** Mean (blue kills + red kills) per game at this game number. */
  avg_kills_per_game: number;
}

/**
 * Fearless pool narrowing: cumulative distinct champions used in a
 * series. Under Hard Fearless a champion picked in an earlier game of
 * the same series cannot be picked again, so the pool of still-usable
 * champions shrinks as the series goes on. This measures the
 * *observed* cumulative distinct champions picked (both teams) up to
 * and including each game number — not a model of anything else.
 */
export interface FearlessPoolStep {
  game_in_series: number;
  /** Mean cumulative distinct champions picked up to and including this game. */
  avg_cumulative_champions_used: number;
  /** Maximum possible distinct champions after this many games (10 per game). */
  max_possible: number;
  /** Sample size: series that reached this game number. */
  n_series: number;
}

/** Whole-dataset aggregate object — the shape written to aggregates.json. */
export interface AnalyticsAggregates {
  meta: {
    generated_from: string;
    games: number;
    date_range: [string, string];
    patches: string[];
    leagues: string[];
    blue_wins: number;
    distinct_champions_picked: number;
    partial_games: number;
  };
  champions: ChampionStats[];
  teams: (PoolDepth & {
    top_picks: { id: string; name: string; count: number }[];
    top_bans: { id: string; name: string; count: number }[];
    /** Mean kills scored by the team itself per game (n = games the team played). */
    avg_kills: number;
    /** Mean kills conceded by the team per game (opponent kills). */
    avg_kills_conceded: number;
    /** Mean game_length_seconds across the team's games. */
    avg_duration_seconds: number;
    /**
     * Per-champion counter figures for this team (own picks/bans only).
     * Union of the team's top 5 by picks, top 5 by bans, top 5 by
     * first-picks and top 5 by first-bans (deduplicated), sorted by
     * picks desc. Powers the counter-strategy cards.
     */
    champion_counters: TeamChampionCounter[];
  })[];
  players: PlayerStats[];
  roles: RoleStats[];
  patches: PatchStats[];
  /** Whole-sample macro context: mean duration + mean kills per game. */
  macro_overall: MacroOverall;
  /** Macro context per game number inside a series (game_in_series 1–5). */
  macro_by_game_in_series: MacroByGameInSeries[];
  /** Fearless pool narrowing: cumulative distinct champions used per series. */
  fearless_pool: FearlessPoolStep[];
}
