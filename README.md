# BreathBench

Inspect a minute of impedance respiration, count its visible cycles, and see exactly where a detector and two human readers disagree. BreathBench is a retrospective waveform workbench for students learning to review signals and engineers evaluating breath counters.

[Open the workbench](https://fengjia666.github.io/breathbench/) · [Watch the captioned demonstration](https://fengjia666.github.io/breathbench/demo.mp4)

## Try a minute

1. Select a BIDMC recording and a minute, then choose **Run estimate**. The detected peaks appear on the timing track below the waveform.
2. Turn on **Rater A** and **Rater B**. Compare the event positions, the two counts and their average.
3. Choose **Inspect largest error** in the evaluation section to open the hardest scored minute. Changing the recording or minute clears the previous result.

## Run locally

From this repository, start a static server and visit [the local workbench](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

The waveform extract and results ship with the project. The browser calculates each selected window locally. A modern browser supports the ES modules used here. The app requires no account or API key and sends no signals to a server for analysis.

## Method

Each eight-minute recording contributes eight disjoint 60-second windows. The input is the original impedance respiration channel averaged in groups of ten from 125 Hz to 12.5 Hz and rounded to four decimal places. Each reader's one-based annotation positions are converted to zero-based indices on the original grid. Repeated identical marks within a reader are counted once. Events on a window boundary belong to the following minute.

For each window the detector smooths the waveform with a five-sample centered mean and subtracts a 97-sample local mean to remove slow drift. At each crest it measures the smaller fall to either side, limited to about three seconds. A crest must clear 29% of the local robust amplitude range and 12% of the window-wide range (90th minus 10th percentile). The most prominent crests win when candidates are less than 12 samples apart. Each retained crest contributes one breath to the minute. Missing or incomplete input, near-flat signal and fewer than two retained crests produce a withheld estimate. The detector never receives annotator marks. [Detector](analysis.mjs)

## Evaluation

The recording IDs divisible by three form the held-out set. This leaves **36 development recordings** and **17 held-out recordings**. The split, reference and error metric were specified before measuring held-out error. The detector is deterministic and has no fitted model or random seed. A reference requires at least two marks from each reader. Their mean count is the reference rate for that minute. MAE is the mean of absolute estimate-minus-reference differences, pooled over scored windows. All comparators use the same denominator.

| Held-out result | Value |
| --- | ---: |
| Total one-minute windows | 136 |
| Reference-eligible | 136 / 136 |
| Estimates among eligible windows | 136 / 136 |
| Detector MAE | **0.43 breaths/min** |
| Constant development-median baseline (17.5 breaths/min), MAE | 2.21 breaths/min |
| Window-median upward-crossing baseline, MAE | 3.29 breaths/min |
| Estimates within 2 breaths/min of reference | 133 / 136 (97.8%) |
| Mean signed error (estimate minus reference) | -0.16 breaths/min |
| MAE vs. readers A and B separately | 0.49 and 0.46 breaths/min |
| Mean absolute difference between the readers on eligible windows | 0.28 breaths/min |

The constant comparator always predicts the median of the 288 eligible development reference counts. The waveform comparator counts every upward crossing of the current minute's median input level, without additional smoothing. The largest scored error was **4.5 breaths/min** on BIDMC 27, 7:00–8:00. The detector counted 15. The readers marked 7 and 14. The workbench opens that window directly. Another instructive miss occurs in the last minute of BIDMC 33, where both readers marked 12 and the detector counted 15. [Per-window and per-record results](evaluation.json)

### Reproduce the measurements

Use Node.js 20 or newer to evaluate the bundled extract. For raw-data reconstruction, use Python 3.10+ and curl. No packages need to be installed. Run from the repository root.

```sh
node scripts/evaluate.mjs
git diff --exit-code -- evaluation.json
```

Run `node scripts/check.mjs` to reproduce the synthetic noise counterexample and check known-frequency waves, time boundaries and missing-input handling.

To rebuild the extract from the public source CSV files and then evaluate it:

```sh
python3 scripts/prepare.py
node scripts/evaluate.mjs
git diff --exit-code -- data/resp.json evaluation.json
```

The preparation command downloads 106 files, verifies their SHA-256 values against the pinned PhysioNet checksums, and reuses verified files in `.cache/` on later runs. It only exports the respiration signal and the two breath-event series. Pass `--cache DIRECTORY` to use an existing cache. The published results use no randomization or environment-specific paths. [Checksum index](data/sources.sha256) · [Preparation](scripts/prepare.py) · [Evaluation code](scripts/evaluate.mjs)

## Who benefits, and who could be harmed

Students can see which crests contributed to a count. Signal developers can investigate a failure on the same minute a reviewer saw. A plausible but incorrect count could mislead someone using it for an alarm or a treatment decision. The intended use is retrospective signal review and teaching.

## Limitations and next steps

The test set is short and comes from one intensive-care dataset. Both readers used the same trace as the detector. Agreement cannot establish effective ventilation, and equal counts can conceal different timing. Motion and noise can produce numerical results, even on a synthetic noise trace with no breathing cycles. Errors and coverage here do not establish bedside performance or patient benefit. With another month I would score event timing against both readers and test a frozen version on a second independently annotated collection.

## Credits

BreathBench contains information from the BIDMC PPG and Respiration Dataset v1.0.0 on PhysioNet, available under the Open Data Commons Attribution License v1.0. The browser workbench, detector and evaluation code were created for this project. [Dataset](https://physionet.org/content/bidmc/1.0.0/) · [Data license](https://opendatacommons.org/licenses/by/1-0/) · [Authors, citations and modifications](ATTRIBUTION.md)

OpenAI Codex helped design and implement the workbench and detector, run and check the evaluation, and prepare the documentation and demonstration.
