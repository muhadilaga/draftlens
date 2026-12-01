export type Team = 'blue' | 'red';
export type FearlessMode = 'soft' | 'hard';
export type SeriesFormat = 'BO3' | 'BO5';

/**
 * Fearless Draft variants, as an explicit series configuration.
 *
 * - 'soft': a champion picked in an earlier game is locked only for the
 *   team that picked it. The opposing team may still pick it later.
 * - 'hard': a champion picked in an earlier game is locked for BOTH teams.
 *
 * DraftLens deliberately supports both via `fearlessMode` and does not
 * assume one variant is the "true" Fearless rule — tournament rulebooks
 * differ (e.g. LPL/LCK usage vs. community "hard fearless" variants).
 */
export interface Champion {
  id: string;
  name: string;
  /** Primary role(s), informational only — not used by validation. */
  roles: string[];
}

export interface GameState {
  /** Picks in the order they were made, per team. */
  picks: Record<Team, string[]>;
  /** Bans in the order they were made, per team. */
  bans: Record<Team, string[]>;
  /** Winner of this game, once recorded. */
  winner: Team | null;
}

export interface SeriesState {
  format: SeriesFormat;
  fearlessMode: FearlessMode;
  /** All games in the series; only the current one is mutable in play. */
  games: GameState[];
  currentGameIndex: number;
  seriesScore: Record<Team, number>;
  /**
   * Champions picked in COMPLETED games, mapped to the team that picked
   * them. Bans never lock a champion in Fearless — only picks do.
   * Interpretation depends on `fearlessMode` (see `isChampionLocked`).
   */
  lockedPicks: Record<string, Team>;
  /** Winner of the series, once decided. */
  winner: Team | null;
}

export type DraftResult =
  | { ok: true; state: SeriesState }
  | { ok: false; error: string; state: SeriesState };

/** Number of wins needed to take the series. BO3 -> 2, BO5 -> 3. */
export function winsToTakeSeries(format: SeriesFormat): number {
  return format === 'BO3' ? 2 : 3;
}

export function maxGames(format: SeriesFormat): number {
  return format === 'BO3' ? 3 : 5;
}

export function otherTeam(team: Team): Team {
  return team === 'blue' ? 'red' : 'blue';
}
