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
  })[];
  players: PlayerStats[];
  roles: RoleStats[];
  patches: PatchStats[];
}
