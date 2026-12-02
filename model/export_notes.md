# Exporting the Smriti model to the STM32 (planned — stage 3)

Nothing in this file has been done yet. It is the plan for moving the laptop pipeline onto the home unit's STM32 and proving the two give the same scores.

## What has to run on the device

| Step | Laptop file | On the STM32 |
|---|---|---|
| Weekly features | `features.py` | C rewrite: counters and running sums, one pass over the week's events |
| Baseline | `baseline.py` | C rewrite; computed once after week 4, stored in flash (9 × {mean, spread}) |
| z-scores and signal scores | `score.py` (`z_scores`, `signal_scores`, `overall_score`) | C rewrite (a few lines each) |
| Change probability | `GradientBoostingClassifier` in `artifacts/flag_model.joblib` | generated C (see below) |
| 2-week rule | `flag.py` (`FlagTracker`) | C: one `uint8_t streak` kept in flash |

The feature code was written loop-by-loop with no pandas, so each Python function maps directly to a C function. Optional CMSIS-DSP calls (`arm_mean_f32`, `arm_std_f32`) can replace the hand-written loops for the baseline.

## Exporting the classifier

The model has 9 inputs (z-scores in the order of `FEATURES`) and 2 outputs (class probabilities). It is 150 trees of depth 3, which comes to a few kB of flash.

### Option A — STM32Cube.AI (X-CUBE-AI), preferred

1. Convert to ONNX on the laptop:
   ```
   pip install skl2onnx onnx
   python -c "import joblib; from skl2onnx import to_onnx; import numpy as np; b=joblib.load('model/artifacts/flag_model.joblib'); open('model/artifacts/flag_model.onnx','wb').write(to_onnx(b['model'], np.zeros((1,9),dtype=np.float32), options={'zipmap': False}).SerializeToString())"
   ```
2. In STM32CubeMX → X-CUBE-AI, add the network from `flag_model.onnx` (ONNX-ML tree ensembles are supported for classic ML models), then Analyze and Validate on desktop.
3. Generate code and call `ai_<name>_run()` with the 9 z-scores.

Check that the X-CUBE-AI version you install supports `TreeEnsembleClassifier`. If it doesn't, use option B.

### Option B — emlearn, fallback

```
pip install emlearn
python -c "import joblib, emlearn; b=joblib.load('model/artifacts/flag_model.joblib'); emlearn.convert(b['model'], method='inline').save(file='flag_model.h', name='smriti_flag')"
```
This produces a single header with no dependencies. emlearn supports scikit-learn gradient boosting (`GradientBoostingClassifier`). If the installed version does not, m2cgen (`m2cgen.export_to_c(model)`) is the second fallback. It produces plain C with no runtime.

Note: on the device, `changed = probability >= threshold`, and the threshold is stored next to the model (`bundle["threshold"]`, currently 0.5).

## Parity test: laptop and microcontroller must agree

This is the riskiest step in the plan, so it needs a test that fails loudly.

1. **Golden file (laptop):** run the simulator for 20 elders and save, per elder per week, the raw events, the 9 features, the baseline, the z-scores, the probability and the flag (`parity_golden.json`).
2. **Device side:** feed the same raw events over UART (or a test harness that links the C code on the PC first, then on the board). The device prints the same fields.
3. **Compare** with a script:
   - features, baseline, z-scores: max absolute difference ≤ 1e-4 (float32 vs float64)
   - probability: max absolute difference ≤ 1e-3
   - `changed` and `flagged`: must match exactly for every week; any mismatch fails the test
4. Run it in this order: C code compiled for the PC (fast loop) → the real board.

Known float32 risk: a week whose probability is within 1e-3 of the threshold can flip. The test reports these "near-threshold" weeks separately, so a mismatch there is understood instead of hidden.
