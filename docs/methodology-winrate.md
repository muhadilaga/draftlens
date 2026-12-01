# DraftLens M2 — Win-Rate Model: Methodology

Track C. Training script: `scripts/train_winrate.py` (reproducible,
`random_state = 42` everywhere). Inference: `src/lib/winrate/predict.ts`
reads only `src/lib/winrate/model.json` — no Python at runtime.

## Data

- **Source:** Oracle's Elixir 2026 match data, as curated in
  `data/matches-sample.json` (provenance, licence and exact download in
  `data/README.md`). No data was fabricated; every record is derived
  mechanically from Oracle's Elixir rows.
- **n = 2,666** professional games, **14 Jan – 14 Nov 2026**; leagues LPL,
  LCK, LEC, LCP, CBLOL, LCS + internationals (Worlds, MSI, First Stand).
- **Patches 16.01–16.22** (game patches 26.01–26.22); most common patch
  16.17 (263 games), rarest 16.22 (18 games).
- **Target:** blue wins 1,494 / 2,666 = **56.0%**. The majority baseline —
  "always predict blue" — therefore scores **56.04%** accuracy, and any
  model must beat that number to claim it learned anything.
- **156 distinct champions** were picked (median 94 picks per champion;
  53 champions were picked fewer than 20 times).

## Features

| Feature | Encoding |
|---|---|
| Champion composition | Signed one-hot, one column per champion: **+1** if blue picked it, **−1** if red picked it, 0 otherwise. Blue is always the reference side, so the side effect is absorbed into the intercept. |
| Patch | **Single numeric feature**: minor patch number (16.01 → 1 … 16.22 → 22), centered by subtracting the dataset mean (9.8016, stored as `patchMean`). Chosen over one-hot to keep the feature count low; it can only capture a monotone drift trend, not per-patch jumps. |

Total: **157 features** (156 champions + patch). Bans are deliberately
excluded (would double the feature count on the same small n). No in-game
features (gold, kills, objectives), no player/team/league features — the
model sees the draft only, never execution.

Champion id (slug, shared with the other M2 tracks): display name
lowercased, all non-alphanumeric characters stripped —
"Kai'Sa" → `kaisa`, "K'Sante" → `ksante`, "Xin Zhao" → `xinzhao`,
"Dr. Mundo" → `drmundo`, "Nunu & Willump" → `nunuwillump`.

## Model

Logistic regression (scikit-learn 1.9.1), L2 penalty (default), **C = 1.0**
(default), solver lbfgs, `max_iter = 1000`. **No hyperparameter search**:
with n = 2,666 and 157 features, tuning would mostly fit noise.
The exported model is `intercept = 0.2610` (sigmoid = 56.49%, i.e. the
empty-draft probability ≈ the observed blue-win share), 156 champion
coefficients, `patchCoefficient = 0.0254` (a small upward drift of the
blue edge across patches), `patchMean = 9.8016`.

## Evaluation — honest numbers

| Metric | Value |
|---|---|
| Train accuracy (n = 2,132) | **64.45%** |
| Test accuracy (stratified 80/20, n = 534) | **56.74%** |
| Test log-loss | 0.6894 |
| 5-fold stratified CV accuracy | **57.58% ± 1.56%** |
| Majority baseline (always blue) | **56.04%** |
| Time-based split accuracy (train ≤ 20 Aug 2026, test ≥ 21 Aug 2026, n = 534) | **56.18%** vs baseline **57.68%** |

**Read this plainly: the model barely beats the baseline.** Test accuracy
is only +0.70 points above "always predict blue"; CV is +1.54 points.
On the time-based split — the check that matters for a model that will
face future patches — it scores **below** the baseline (56.18% vs
57.68%). Train accuracy (64.45%) is far above test, i.e. the model
overfits the training games. Draft composition alone, at this sample
size, carries very little predictive signal about who wins a pro game;
execution, players, and in-game events dominate. **Do not present this
model as "predicting winners at ~57%" without the baseline next to it,
and do not present the 64% train figure as performance at all.**

## Limitations

1. **n too small for the feature count.** 2,666 games for 157 features
   (~17 games per feature). The largest coefficients are noise from rare
   picks: Mordekaiser −1.13 (8 picks), Vel'Koz +1.12 (4 picks),
   Ivern +1.02 (3 picks), Sett +0.97 (3 picks), Garen +0.83 (3 picks),
   Hecarim −0.71 (2 picks). Do not quote individual champion coefficients
   as "this champion wins games" — with 2–8 picks the confidence interval
   swallows the estimate.
2. **Patch drift.** Patches 16.01–16.22 span 11 months of balance changes;
   a single linear patch term cannot capture per-patch meta shifts, and
   the time-split result (below baseline) shows the model does not
   generalise forward in time. A patch newer than 16.22 is extrapolation.
3. **Draft only, no execution.** No gold, kills, objectives, player form,
   or team strength. Two teams can play the same draft to very different
   results; this model cannot see that.
4. **Champion coverage.** 17 of the 173 live-roster champions were never
   picked in the sample and get coefficient 0; a champion's coefficient is
   undefined outside this dataset's meta.
5. **Blue-side confounding.** The 56% blue edge is a property of this
   dataset (and of pro play in 2026); the model cannot say *why* blue
   wins more, only that it does.

## Reproducing

```bash
pip install --user --break-system-packages scikit-learn pandas numpy
PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages \
  python3 scripts/train_winrate.py
```

Re-running regenerates `src/lib/winrate/model.json` with identical
metrics (all randomness fixed at 42). Then:

```bash
npx vitest run src/lib/winrate/predict.test.ts
```
