/**
 * DraftLens M2 — Track C: blue-side win-rate inference from model.json.
 *
 * Pure TypeScript, no Python/backend needed at runtime: it loads the
 * logistic-regression coefficients exported by scripts/train_winrate.py
 * (see docs/methodology-winrate.md) and evaluates
 *   logit = intercept
 *         + sum over blue picks of coef[champion]
 *         - sum over red picks of coef[champion]
 *         + patchCoefficient * (patchNumber - patchMean)   [only if patch given]
 *   blueWinProbability = sigmoid(logit)
 *
 * Conventions (must match scripts/train_winrate.py):
 * - Champion id (slug): display name lowercased, all non-alphanumeric
 *   characters stripped ("Kai'Sa" -> "kaisa", "K'Sante" -> "ksante",
 *   "Xin Zhao" -> "xinzhao", "Dr. Mundo" -> "drmundo").
 * - Blue is always the reference side: a positive coefficient means the
 *   champion helps whoever picks it win; the sign flips when the champion
 *   is on red. The blue-side edge (~56% in the data) lives in the intercept.
 * - Patch is "16.20" (Data Dragon style, as stored in the dataset) or
 *   "26.20" (game-patch style); only the minor number matters. Omitting
 *   patch means "average patch": the patch term is 0.
 * - A champion absent from the model (never picked in the 2,666 training
 *   games, or a newer champion) has coefficient 0 and contributes nothing.
 * - Duplicate picks on the same side are counted once (an invalid draft
 *   should not double-count a coefficient).
 */

import model from "./model.json";

export interface ChampionContribution {
  championId: string;
  /** coef * feature: +coef for a blue pick, -coef for a red pick. */
  effect: number;
}

export interface WinRatePrediction {
  /** Probability that BLUE wins this draft, in [0, 1]. */
  blueWinProbability: number;
  /** Per-champion contributions, sorted by |effect| descending. */
  contributions: ChampionContribution[];
}

export const MODEL = model as {
  intercept: number;
  coefficients: Record<string, number>;
  patchCoefficient: number;
  patchMean: number;
  features: string[];
  metrics: Record<string, number>;
  trainedAt: string;
  datasetGames: number;
  datasetRange: string;
};

/** Champion display name -> id (same rule as the training script). */
export function championSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** "16.20" / "26.20" -> 20. Returns null for an unparseable patch string. */
export function patchNumber(patch: string): number | null {
  const m = /^\d+\.(\d+)$/.exec(patch.trim());
  return m ? parseInt(m[1], 10) : null;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export function predictWinRate(
  bluePicks: string[],
  redPicks: string[],
  patch?: string,
): WinRatePrediction {
  let logit = MODEL.intercept;
  const contributions: ChampionContribution[] = [];

  for (const name of Array.from(new Set(bluePicks))) {
    const id = championSlug(name);
    const effect = MODEL.coefficients[id] ?? 0;
    logit += effect;
    contributions.push({ championId: id, effect });
  }
  for (const name of Array.from(new Set(redPicks))) {
    const id = championSlug(name);
    const effect = -(MODEL.coefficients[id] ?? 0);
    logit += effect;
    contributions.push({ championId: id, effect });
  }

  if (patch !== undefined) {
    const n = patchNumber(patch);
    if (n !== null) {
      logit += MODEL.patchCoefficient * (n - MODEL.patchMean);
    }
    // Unparseable patch string: silently treated as "no patch" (term 0).
  }

  contributions.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));

  return {
    blueWinProbability: sigmoid(logit),
    contributions,
  };
}
