// The viewer and the command-line evaluation use this same waveform-only detector.
export const SAMPLE_RATE = 12.5;
const WINDOW_SAMPLES = 750;
const decodedRecords = new WeakMap();

export function getWindow(record, index) {
  if (!Number.isInteger(index) || index < 0 || index >= 8) {
    throw new RangeError("Choose a minute from 0 through 7.");
  }
  if (!decodedRecords.has(record)) {
    const bytes = Uint8Array.from(atob(record.signal), char => char.charCodeAt(0));
    if (bytes.length !== 12000) throw new RangeError("Expected eight minutes of waveform.");
    const view = new DataView(bytes.buffer);
    const decoded = Array.from({length: 6000}, (_, i) => {
      const value = view.getInt16(i * 2, true);
      return value === -32768 ? NaN : value / 10000;
    });
    decodedRecords.set(record, decoded);
  }
  const first = index * WINDOW_SAMPLES;
  const start = index * 7500;
  return {
    samples: decodedRecords.get(record).slice(first, first + WINDOW_SAMPLES),
    marks: record.marks.map(series => series
      .filter(sample => sample >= start && sample < start + 7500)
      .map(sample => (sample - start) / 125))
  };
}

function movingMean(values, radius) {
  const prefix = [0];
  for (const value of values) prefix.push(prefix.at(-1) + value);
  return values.map((_, i) => {
    const start = Math.max(0, i - radius);
    const end = Math.min(values.length, i + radius + 1);
    return (prefix[end] - prefix[start]) / (end - start);
  });
}

function robustRange(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(0.9 * (sorted.length - 1))]
    - sorted[Math.floor(0.1 * (sorted.length - 1))];
}

function sideDrop(values, i, direction) {
  // Measure the fall until a taller crest or the edge of a 3 s neighborhood.
  let lowest = values[i];
  for (let step = 1; step <= 38; step++) {
    const j = i + direction * step;
    if (j < 0 || j >= values.length || values[j] > values[i]) break;
    lowest = Math.min(lowest, values[j]);
  }
  return values[i] - lowest;
}

export function estimate(samples) {
  const skip = reason => ({rate: null, peaks: [], reason});
  if (samples.length !== WINDOW_SAMPLES || !samples.every(Number.isFinite)) {
    return skip("A complete, finite minute is required.");
  }
  const smooth = movingMean(samples, 2);
  const trend = movingMean(smooth, 48);
  const values = smooth.map((y, i) => y - trend[i]);
  const span = robustRange(values);
  if (span < 0.001) return skip("Insufficient waveform variation.");
  const candidates = [];
  for (let i = 1; i < values.length - 1; i++) {
    if (values[i] < values[i - 1] || values[i] <= values[i + 1]) continue;
    const local = values.slice(Math.max(0, i - 75), Math.min(values.length, i + 76));
    const threshold = Math.max(0.12 * span, 0.29 * robustRange(local));
    const prominence = Math.min(sideDrop(values, i, -1), sideDrop(values, i, 1));
    if (prominence >= threshold) candidates.push({i, prominence});
  }
  // Resolve nearby candidates by prominence, then restore time order.
  candidates.sort((a, b) => b.prominence - a.prominence || a.i - b.i);
  const selected = [];
  for (const {i} of candidates) {
    if (selected.every(j => Math.abs(i - j) >= 12)) selected.push(i);
  }
  selected.sort((a, b) => a - b);
  if (selected.length < 2) return skip("Fewer than two distinct crests.");
  return {rate: selected.length, peaks: selected.map(i => i / SAMPLE_RATE), reason: ""};
}
