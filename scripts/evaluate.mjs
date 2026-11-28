import { readFileSync, writeFileSync } from 'node:fs';
import { getWindow, estimate } from '../analysis.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const rounded = x => x === null ? null : Math.round(x * 10000) / 10000;
function median(xs) {
  const sorted = xs.slice().sort((a, b) => a - b);
  return (sorted[Math.floor((xs.length - 1) / 2)] + sorted[Math.floor(xs.length / 2)]) / 2;
}

// A waveform-aware comparator counts every unsmoothed upward crossing of its
// own median level. No reader marks enter this comparator.
function crossingCount(samples) {
  if (!samples.every(Number.isFinite)) return null;
  const level = median(samples);
  return samples.slice(1).filter((x, i) => samples[i] <= level && x > level).length;
}

const developmentOnly = process.argv.includes('--development');
const {records} = read('../data/resp.json');
const development = records.filter(record => record.id % 3 !== 0);
const holdout = records.filter(record => record.id % 3 === 0);
function rowsFor(group, predict) {
  return group.flatMap(record => Array.from({length: 8}, (_, window) => {
    const {samples, marks} = getWindow(record, window);
    const raters = marks.map(points => points.length);
    const eligible = Math.min(...raters) >= 2;
    const reference = eligible ? mean(raters) : null;
    const output = predict ? estimate(samples) : null;
    const crossings = predict ? crossingCount(samples) : null;
    const error = reference !== null && output?.rate != null ? Math.abs(reference - output.rate) : null;
    return {id:record.id, window, raters, eligible, reference, crossings, estimate:output?.rate ?? null, error};
  }));
}
const calibration = rowsFor(development, false).filter(row => row.eligible);
const baseline = median(calibration.map(row => row.reference));
const rows = rowsFor(developmentOnly ? development : holdout, true);
const eligible = rows.filter(row => row.eligible);
const scored = rows.filter(row => row.error !== null);
const mae = group => rounded(mean(group.map(row => row.error)));
const summary = {
  heldOutIds: holdout.map(record => record.id),
  developmentIds: development.map(record => record.id),
  developmentEligible: calibration.length,
  total: rows.length, eligible: eligible.length, estimated: scored.length,
  returnedAll: rows.filter(row => row.estimate !== null).length,
  mae: mae(scored), baseline, baselineMae: rounded(mean(scored.map(row => Math.abs(row.reference - baseline)))),
  crossingMae: rounded(mean(scored.map(row => Math.abs(row.reference - row.crossings)))),
  within2: scored.filter(row => row.error <= 2).length,
  bias: rounded(mean(scored.map(row => row.estimate - row.reference))),
  raterGap: rounded(mean(eligible.map(row => Math.abs(row.raters[0] - row.raters[1])))),
  maeVsReader: [0, 1].map(i => rounded(mean(scored.map(row => Math.abs(row.estimate - row.raters[i]))))),
  worst: scored.reduce((worst, row) => !worst || row.error > worst.error ? row : worst, null),
  perRecording: (developmentOnly ? development : holdout).map(({id}) => {
    const group = scored.filter(row => row.id === id);
    return {id, eligible: eligible.filter(row => row.id === id).length, estimated: group.length, mae: mae(group)};
  })
};
if (developmentOnly) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  writeFileSync(new URL('../evaluation.json', import.meta.url), JSON.stringify({...summary, windows: rows}, null, 2) + '\n');
  console.log(JSON.stringify({...summary, perRecording: undefined}, null, 2));
}
