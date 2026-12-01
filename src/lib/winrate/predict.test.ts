/**
 * Tests for src/lib/winrate/predict.ts (DraftLens M2, Track C).
 *
 * NOTE: these tests import model.json only — never champions.ts
 * (Track A, written in parallel). The expected values below are derived
 * from the exported model itself (intercept / coefficients), not from
 * hardcoded magic numbers, so a retrain only breaks a test if the
 * model's shape or the inference math actually changed.
 */
import { describe, expect, it } from "vitest";

import model from "./model.json";
import { championSlug, patchNumber, predictWinRate } from "./predict";

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

describe("championSlug", () => {
  it("applies the shared slug rule", () => {
    expect(championSlug("Kai'Sa")).toBe("kaisa");
    expect(championSlug("K'Sante")).toBe("ksante");
    expect(championSlug("Xin Zhao")).toBe("xinzhao");
    expect(championSlug("Wukong")).toBe("wukong");
    expect(championSlug("Cho'Gath")).toBe("chogath");
    expect(championSlug("Dr. Mundo")).toBe("drmundo");
    expect(championSlug("Nunu & Willump")).toBe("nunuwillump");
  });
});

describe("patchNumber", () => {
  it("parses Data Dragon and game-patch styles", () => {
    expect(patchNumber("16.20")).toBe(20);
    expect(patchNumber("26.01")).toBe(1);
    expect(patchNumber("16.22")).toBe(22);
  });
  it("returns null for garbage", () => {
    expect(patchNumber("latest")).toBeNull();
    expect(patchNumber("")).toBeNull();
  });
});

describe("predictWinRate", () => {
  it("always returns a probability in [0, 1]", () => {
    const drafts: [string[], string[]][] = [
      [[], []],
      [["Vel'Koz", "Ivern", "Sett", "Lux", "Garen"], ["Mordekaiser"]],
      [["Mordekaiser", "Smolder"], ["Vel'Koz", "Ivern", "Sett"]],
      [["Ahri", "Lee Sin", "Jinx", "Thresh", "Renekton"],
       ["Orianna", "Vi", "Kai'Sa", "Nautilus", "K'Sante"]],
    ];
    for (const [blue, red] of drafts) {
      const p = predictWinRate(blue, red).blueWinProbability;
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      expect(Number.isFinite(p)).toBe(true);
    }
  });

  it("empty draft (no patch) equals sigmoid(intercept) — the ~56% baseline", () => {
    const { blueWinProbability } = predictWinRate([], []);
    expect(blueWinProbability).toBeCloseTo(sigmoid(model.intercept), 10);
    // And that baseline is close to the observed blue-win share, not 50/50.
    expect(blueWinProbability).toBeGreaterThan(0.5);
    expect(blueWinProbability).toBeCloseTo(model.metrics.baselineAccuracy, 1);
  });

  it("empty draft with an average patch equals the no-patch result", () => {
    // patchMean 9.8016 is not an integer patch, so use the nearest real
    // patch (16.10) and allow the tiny patch-term difference.
    const noPatch = predictWinRate([], []).blueWinProbability;
    const patch10 = predictWinRate([], [], "16.10").blueWinProbability;
    expect(Math.abs(patch10 - noPatch)).toBeLessThan(0.01);
  });

  it("a later patch shifts the empty-draft probability upward (positive patch coef)", () => {
    const early = predictWinRate([], [], "16.01").blueWinProbability;
    const late = predictWinRate([], [], "16.22").blueWinProbability;
    expect(late).toBeGreaterThan(early);
  });

  it("is symmetric: swapping blue/red reflects the logit around intercept + patch term", () => {
    const blue = ["Vel'Koz", "Ivern", "Sett", "Lux", "Garen"];
    const red = ["Mordekaiser", "Smolder", "Swain"];
    const p = predictWinRate(blue, red).blueWinProbability;
    const pSwapped = predictWinRate(red, blue).blueWinProbability;
    // logit(p) + logit(pSwapped) = 2 * intercept  (no patch term here).
    const logit = (x: number) => Math.log(x / (1 - x));
    expect(logit(p) + logit(pSwapped)).toBeCloseTo(2 * model.intercept, 8);
    // A draft that clearly favours blue must disfavour blue once swapped.
    expect(p).toBeGreaterThan(0.5);
    expect(pSwapped).toBeLessThan(0.5);
  });

  it("contributions are the signed coefficients, sorted by |effect| desc", () => {
    const blue = ["Vel'Koz", "Ivern"];
    const red = ["Mordekaiser"];
    const { contributions } = predictWinRate(blue, red);
    expect(contributions).toHaveLength(3);
    const byId = new Map(contributions.map((c) => [c.championId, c.effect]));
    expect(byId.get("velkoz")).toBeCloseTo(model.coefficients.velkoz, 10);
    expect(byId.get("ivern")).toBeCloseTo(model.coefficients.ivern, 10);
    expect(byId.get("mordekaiser")).toBeCloseTo(
      -model.coefficients.mordekaiser,
      10,
    );
    for (let i = 1; i < contributions.length; i++) {
      expect(Math.abs(contributions[i - 1].effect)).toBeGreaterThanOrEqual(
        Math.abs(contributions[i].effect),
      );
    }
  });

  it("unknown champions contribute 0 and do not break the prediction", () => {
    const { blueWinProbability, contributions } = predictWinRate(
      ["Champion Yang Tidak Ada"],
      [],
    );
    expect(blueWinProbability).toBeCloseTo(sigmoid(model.intercept), 10);
    expect(contributions).toHaveLength(1);
    expect(contributions[0].effect).toBe(0);
  });

  it("duplicate picks on one side are counted once", () => {
    const once = predictWinRate(["Vel'Koz"], []);
    const twice = predictWinRate(["Vel'Koz", "Vel'Koz"], []);
    expect(twice.blueWinProbability).toBeCloseTo(
      once.blueWinProbability,
      10,
    );
  });

  it("reproduces the model's logit exactly for a full draft", () => {
    const blue = ["Ahri", "Lee Sin", "Jinx", "Thresh", "Renekton"];
    const red = ["Orianna", "Vi", "Kai'Sa", "Nautilus", "K'Sante"];
    const coefs = model.coefficients as Record<string, number>;
    const expected =
      model.intercept +
      blue.reduce((s, c) => s + (coefs[championSlug(c)] ?? 0), 0) -
      red.reduce((s, c) => s + (coefs[championSlug(c)] ?? 0), 0);
    expect(predictWinRate(blue, red).blueWinProbability).toBeCloseTo(
      sigmoid(expected),
      10,
    );
  });
});
