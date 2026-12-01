import {
  DraftResult,
  FearlessMode,
  GameState,
  SeriesFormat,
  SeriesState,
  Team,
  maxGames,
  otherTeam,
  winsToTakeSeries,
} from './types';

/**
 * Standard LoL draft order (10 picks / 10 bans), modelled as phases.
 *
 * Ban phase 1:  B R B R B R        (3 bans each)
 * Pick phase 1: B R R B B R        (3 picks each)
 * Ban phase 2:  R B R B            (2 bans each)
 * Pick phase 2: B R B R            (2 picks each)
 *
 * The engine enforces whose turn it is, so an out-of-order pick/ban is
 * rejected with an explanatory error instead of silently accepted.
 */
const BAN_PHASE_1: Team[] = ['blue', 'red', 'blue', 'red', 'blue', 'red'];
const PICK_PHASE_1: Team[] = ['blue', 'red', 'red', 'blue', 'blue', 'red'];
const BAN_PHASE_2: Team[] = ['red', 'blue', 'red', 'blue'];
const PICK_PHASE_2: Team[] = ['blue', 'red', 'blue', 'red'];

type Phase = 'ban1' | 'pick1' | 'ban2' | 'pick2' | 'done';

function emptyGame(): GameState {
  return {
    picks: { blue: [], red: [] },
    bans: { blue: [], red: [] },
    winner: null,
  };
}

/** Create a fresh series. Nothing is locked yet — locks only accrue from completed games. */
export function createSeries(format: SeriesFormat, fearlessMode: FearlessMode): SeriesState {
  return {
    format,
    fearlessMode,
    games: [emptyGame()],
    currentGameIndex: 0,
    seriesScore: { blue: 0, red: 0 },
    lockedPicks: {},
    winner: null,
  };
}

export function currentGame(state: SeriesState): GameState {
  return state.games[state.currentGameIndex];
}

/** Which draft phase the current game is in, derived from pick/ban counts. */
export function currentPhase(state: SeriesState): Phase {
  const game = currentGame(state);
  const bans = game.bans.blue.length + game.bans.red.length;
  const picks = game.picks.blue.length + game.picks.red.length;
  if (bans < 6) return 'ban1';
  if (picks < 6) return 'pick1';
  if (bans < 10) return 'ban2';
  if (picks < 10) return 'pick2';
  return 'done';
}

/** Whose turn it is to act in the current phase, or null when the draft is complete. */
export function currentTurn(state: SeriesState): Team | null {
  const game = currentGame(state);
  const bans = game.bans.blue.length + game.bans.red.length;
  const picks = game.picks.blue.length + game.picks.red.length;
  switch (currentPhase(state)) {
    case 'ban1':
      return BAN_PHASE_1[bans];
    case 'pick1':
      return PICK_PHASE_1[picks];
    case 'ban2':
      return BAN_PHASE_2[bans - 6];
    case 'pick2':
      return PICK_PHASE_2[picks - 6];
    default:
      return null;
  }
}

/**
 * Is `championId` unavailable to `team` because of Fearless locks from
 * earlier games in this series?
 *
 * - soft: locked only for the team that picked it before.
 * - hard: locked for both teams, whoever picked it before.
 */
export function isChampionLocked(
  state: SeriesState,
  championId: string,
  team: Team,
): boolean {
  const lockedBy = state.lockedPicks[championId];
  if (!lockedBy) return false;
  if (state.fearlessMode === 'hard') return true;
  return lockedBy === team;
}

/** Champion IDs locked for `team` right now (Fearless, from earlier games). */
export function lockedChampionsFor(state: SeriesState, team: Team): string[] {
  return Object.keys(state.lockedPicks).filter((id) => isChampionLocked(state, id, team));
}

function cloneState(state: SeriesState): SeriesState {
  return {
    ...state,
    games: state.games.map((g) => ({
      picks: { blue: [...g.picks.blue], red: [...g.picks.red] },
      bans: { blue: [...g.bans.blue], red: [...g.bans.red] },
      winner: g.winner,
    })),
    seriesScore: { ...state.seriesScore },
    lockedPicks: { ...state.lockedPicks },
  };
}

function fail(state: SeriesState, error: string): DraftResult {
  return { ok: false, error, state };
}

/** Ban a champion for `team` in the current game. */
export function banChampion(state: SeriesState, team: Team, championId: string): DraftResult {
  if (state.winner) return fail(state, 'Series is already over.');
  const game = currentGame(state);
  if (game.winner) return fail(state, 'This game already has a recorded winner.');
  const phase = currentPhase(state);
  if (phase !== 'ban1' && phase !== 'ban2') {
    return fail(state, `Cannot ban during the ${phase} phase — it is pick time.`);
  }
  const turn = currentTurn(state);
  if (turn !== team) {
    return fail(state, `It is ${turn === 'blue' ? 'Blue' : 'Red'} side's turn to ban, not ${team}.`);
  }
  if (game.bans.blue.includes(championId) || game.bans.red.includes(championId)) {
    return fail(state, `${championId} is already banned in this game.`);
  }
  if (game.picks.blue.includes(championId) || game.picks.red.includes(championId)) {
    return fail(state, `${championId} is already picked in this game and cannot be banned.`);
  }
  if (game.bans[team].length >= 5) {
    return fail(state, `${team} has already used all 5 bans.`);
  }
  const next = cloneState(state);
  currentGame(next).bans[team].push(championId);
  return { ok: true, state: next };
}

/** Pick a champion for `team` in the current game. */
export function pickChampion(state: SeriesState, team: Team, championId: string): DraftResult {
  if (state.winner) return fail(state, 'Series is already over.');
  const game = currentGame(state);
  if (game.winner) return fail(state, 'This game already has a recorded winner.');
  const phase = currentPhase(state);
  if (phase !== 'pick1' && phase !== 'pick2') {
    return fail(state, `Cannot pick during the ${phase} phase — it is ban time.`);
  }
  const turn = currentTurn(state);
  if (turn !== team) {
    return fail(state, `It is ${turn === 'blue' ? 'Blue' : 'Red'} side's turn to pick, not ${team}.`);
  }
  if (game.picks.blue.includes(championId) || game.picks.red.includes(championId)) {
    return fail(state, `${championId} is already picked in this game.`);
  }
  if (game.bans.blue.includes(championId) || game.bans.red.includes(championId)) {
    return fail(state, `${championId} is banned in this game and cannot be picked.`);
  }
  if (isChampionLocked(state, championId, team)) {
    const lockedBy = state.lockedPicks[championId];
    const scope =
      state.fearlessMode === 'hard'
        ? 'both teams (hard Fearless)'
        : `${lockedBy} side (soft Fearless — picked by ${lockedBy} in an earlier game)`;
    return fail(
      state,
      `${championId} is locked for ${team} under ${state.fearlessMode} Fearless: picked earlier in the series, unavailable to ${scope}.`,
    );
  }
  if (game.picks[team].length >= 5) {
    return fail(state, `${team} already has a full team of 5 picks.`);
  }
  const next = cloneState(state);
  currentGame(next).picks[team].push(championId);
  return { ok: true, state: next };
}

/**
 * Record the winner of the current game and transition the series.
 *
 * - Adds the game's picks to the Fearless lock pool (bans do not lock).
 * - Updates the series score.
 * - If a team reaches the wins needed (BO3: 2, BO5: 3), the series ends.
 * - Otherwise a fresh, empty board is opened for the next game; locks persist.
 */
export function recordGameWinner(state: SeriesState, winner: Team): DraftResult {
  if (state.winner) return fail(state, 'Series is already over.');
  const game = currentGame(state);
  if (game.winner) return fail(state, 'This game already has a recorded winner.');
  if (currentPhase(state) !== 'done') {
    return fail(state, 'Cannot record a winner before the draft is complete (10 picks, 10 bans).');
  }
  const next = cloneState(state);
  const current = currentGame(next);
  current.winner = winner;
  next.seriesScore[winner] += 1;
  // Fearless: picks from this game lock for the rest of the series.
  for (const team of ['blue', 'red'] as Team[]) {
    for (const championId of current.picks[team]) {
      next.lockedPicks[championId] = team;
    }
  }
  if (next.seriesScore[winner] >= winsToTakeSeries(next.format)) {
    next.winner = winner;
    return { ok: true, state: next };
  }
  if (next.games.length >= maxGames(next.format)) {
    // Defensive: should be unreachable — a winner is always decided by
    // the last possible game in BO3/BO5.
    next.winner = next.seriesScore.blue > next.seriesScore.red ? 'blue' : 'red';
    return { ok: true, state: next };
  }
  next.games.push(emptyGame());
  next.currentGameIndex += 1;
  return { ok: true, state: next };
}

/** Winner of the series, or null while it is still undecided. */
export function seriesWinner(state: SeriesState): Team | null {
  return state.winner;
}

/** Is the series finished? */
export function isSeriesOver(state: SeriesState): boolean {
  return state.winner !== null;
}

export { otherTeam };
