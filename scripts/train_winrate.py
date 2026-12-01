#!/usr/bin/env python3
"""
DraftLens M2 — Track C: train a blue-side win-rate model from draft composition.

Data
----
data/matches-sample.json — 2,666 professional games (Oracle's Elixir 2026,
14 Jan–14 Nov 2026; see data/README.md for provenance). One game:
{ game_id, date, league, patch ("16.01".."16.22"),
  blue_team: {picks[5], bans[5], ...}, red_team: same,
  winner: "blue" | "red" }.
Picks are champion DISPLAY names ("Kai'Sa", "K'Sante", "Xin Zhao", "Wukong").

Assumptions (all of them, so the numbers can be reproduced and challenged)
--------------------------------------------------------------------------
1. Target: y = 1 if blue wins, 0 if red wins. Blue won 1,494 / 2,666 games
   (56.0%) — the majority baseline is "always predict blue".
2. Features — champion composition, signed one-hot:
   for each of the 156 champions ever picked, feature = +1 if blue picked it,
   -1 if red picked it, 0 otherwise. A champion is picked by at most one
   side per game, so the encoding is unambiguous. Blue is ALWAYS the
   reference side: the model answers "probability BLUE wins this draft",
   and the side effect (blue's 56% edge) is absorbed into the intercept.
3. Patch: a SINGLE numeric feature, the minor version as an int
   (16.01 -> 1, ..., 16.22 -> 22), CENTERED by subtracting the dataset
   mean patch number (stored as patchMean in model.json). Chosen over
   one-hot (22 extra sparse columns) to keep the feature count low on
   n = 2,666; it can only capture a monotone drift trend, not per-patch
   jumps — a documented limitation. Centering keeps the intercept
   interpretable: sigmoid(intercept) is the empty-draft blue-win
   probability at an average patch, i.e. close to the 56% baseline.
4. Bans are NOT features (bans are draft decisions too, but including them
   would double the feature count on the same small n; kept out deliberately).
5. No in-game features (gold, kills, objectives) — the model sees the draft
   only, never execution. No player/team/league features either.
6. Model: scikit-learn LogisticRegression, L2 penalty (the default in
   sklearn 1.9; the explicit penalty="l2" argument is deprecated there),
   C = 1.0 (the default), solver lbfgs, max_iter = 1000,
   random_state = 42. No hyperparameter search: n is too small for tuning
   to be honest signal rather than noise.
7. Evaluation: stratified 80/20 train/test split (random_state = 42) plus
   5-fold stratified cross-validation on the full data, plus a time-based
   split (train on the earliest 80% of games by date, test on the latest
   20%) as an extra check against patch drift. Metrics are reported as
   measured — if test accuracy is barely above (or below) the 56.0%
   majority baseline, that is the honest result, not a failure to hide.
8. Champion slug (shared with the other M2 tracks):
   display name -> lowercase -> strip every non-alphanumeric character.
   "Kai'Sa" -> "kaisa", "K'Sante" -> "ksante", "Xin Zhao" -> "xinzhao",
   "Wukong" -> "wukong", "Cho'Gath" -> "chogath", "Dr. Mundo" -> "drmundo",
   "Nunu & Willump" -> "nunuwillump".

Output
------
src/lib/winrate/model.json — { intercept, coefficients: {championId: w},
patchCoefficient, patchMean, features: [champion ids in coefficient order],
metrics: { trainAccuracy, testAccuracy, cvMean, cvStd, baselineAccuracy,
nTrain, nTest, logLoss, timeSplitAccuracy, timeSplitBaseline },
trainedAt, datasetGames: 2666, datasetRange }.
Inference in Next.js needs only this JSON (sigmoid of intercept + sum of
signed coefficients + patchCoefficient * (patchNumber - patchMean)).

Usage
-----
PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages \
  python3 scripts/train_winrate.py
Run from the repo root. Reproducible: every random_state is fixed at 42.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, log_loss
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "data" / "matches-sample.json"
OUT_PATH = ROOT / "src" / "lib" / "winrate" / "model.json"

RANDOM_STATE = 42


def slug(name: str) -> str:
    """Champion display name -> id (see assumption 8 in the header)."""
    return re.sub(r"[^a-z0-9]", "", name.lower())


def patch_number(patch: str) -> int:
    """'16.01' -> 1, '16.22' -> 22 (see assumption 3)."""
    return int(patch.split(".")[1])


def main() -> None:
    games = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    assert len(games) == 2666, f"expected 2666 games, got {len(games)}"

    # Champion vocabulary: every champion ever picked, sorted for determinism.
    champs = sorted({slug(c) for g in games
                     for c in g["blue_team"]["picks"] + g["red_team"]["picks"]})
    champ_index = {c: i for i, c in enumerate(champs)}
    n_champs = len(champs)

    n = len(games)
    patch_mean = float(np.mean([patch_number(g["patch"]) for g in games]))
    # X: [n, n_champs + 1]; last column is the centered numeric patch feature.
    X = np.zeros((n, n_champs + 1), dtype=np.float64)
    y = np.zeros(n, dtype=np.int64)
    dates = np.array([g["date"] for g in games])
    for i, g in enumerate(games):
        for c in g["blue_team"]["picks"]:
            X[i, champ_index[slug(c)]] = 1.0
        for c in g["red_team"]["picks"]:
            X[i, champ_index[slug(c)]] = -1.0
        X[i, n_champs] = patch_number(g["patch"]) - patch_mean
        y[i] = 1 if g["winner"] == "blue" else 0

    baseline = float(y.mean())  # share of blue wins = majority accuracy
    print(f"games: {n} | champions: {n_champs} | blue-win share: {baseline:.4f}")
    print(f"date range: {min(dates)} .. {max(dates)} | mean patch: {patch_mean:.2f}")

    def make_model() -> LogisticRegression:
        return LogisticRegression(C=1.0, solver="lbfgs",
                                  max_iter=1000, random_state=RANDOM_STATE)

    # --- Stratified 80/20 split -------------------------------------------
    X_tr, X_te, y_tr, y_te = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=RANDOM_STATE)
    model = make_model().fit(X_tr, y_tr)
    train_acc = accuracy_score(y_tr, model.predict(X_tr))
    test_acc = accuracy_score(y_te, model.predict(X_te))
    test_ll = log_loss(y_te, model.predict_proba(X_te)[:, 1])

    # --- 5-fold stratified CV on the full data ------------------------------
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    cv_scores = cross_val_score(make_model(), X, y, cv=cv, scoring="accuracy")
    cv_mean, cv_std = float(cv_scores.mean()), float(cv_scores.std())

    # --- Time-based split: train on earliest 80%, test on latest 20% -------
    order = np.argsort(dates)
    cut = int(0.8 * n)
    tr_idx, te_idx = order[:cut], order[cut:]
    time_model = make_model().fit(X[tr_idx], y[tr_idx])
    time_acc = accuracy_score(y[te_idx], time_model.predict(X[te_idx]))
    time_baseline = float(y[te_idx].mean())
    print(f"time split: train up to {max(dates[tr_idx])}, "
          f"test from {min(dates[te_idx])} (n_test={len(te_idx)})")

    # --- Refit on ALL data for the exported model ---------------------------
    final = make_model().fit(X, y)
    intercept = float(final.intercept_[0])
    coefs = final.coef_[0]
    champ_coefs = {champs[i]: round(float(coefs[i]), 6)
                   for i in range(n_champs)}
    patch_coef = round(float(coefs[n_champs]), 6)

    print(f"train acc: {train_acc:.4f} | test acc: {test_acc:.4f} "
          f"| test log-loss: {test_ll:.4f}")
    print(f"CV acc: {cv_mean:.4f} ± {cv_std:.4f} | baseline: {baseline:.4f}")
    print(f"time-split acc: {time_acc:.4f} (baseline {time_baseline:.4f})")
    print(f"intercept: {intercept:.4f} "
          f"(sigmoid = {1 / (1 + np.exp(-intercept)):.4f}) | "
          f"patch coef: {patch_coef}")

    metrics = {
        "trainAccuracy": round(float(train_acc), 4),
        "testAccuracy": round(float(test_acc), 4),
        "cvMean": round(cv_mean, 4),
        "cvStd": round(cv_std, 4),
        "baselineAccuracy": round(baseline, 4),
        "nTrain": int(len(y_tr)),
        "nTest": int(len(y_te)),
        "logLoss": round(float(test_ll), 4),
        "timeSplitAccuracy": round(float(time_acc), 4),
        "timeSplitBaseline": round(time_baseline, 4),
        "timeSplitNTest": int(len(te_idx)),
    }
    payload = {
        "intercept": round(intercept, 6),
        "coefficients": champ_coefs,
        "patchCoefficient": patch_coef,
        "patchMean": round(patch_mean, 4),
        "features": champs,
        "metrics": metrics,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "datasetGames": n,
        "datasetRange": f"{min(dates)[:10]} to {max(dates)[:10]}",
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
