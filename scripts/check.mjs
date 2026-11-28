import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { estimate, getWindow } from "../analysis.mjs";

const method = new URL("../analysis.mjs", import.meta.url);
const times = Array.from({ length: 750 }, (_, i) => i / 12.5);
const wave = rate => times.map(t => .5 + .3 * Math.sin(2 * Math.PI * rate * t / 60));
const controls = {};
for (const rate of [6, 12, 18, 24, 36]) {
    const result = estimate(wave(rate));
    controls[rate] = result.rate;
    assert.ok(result.rate === rate, `control ${rate}: observed ${result.rate}`);
    assert.equal(result.rate, result.peaks.length);
    assert.ok(result.peaks.every((t, i) => t >= 0 && t < 60 && (i === 0 || result.peaks[i - 1] < t)));
}
for (const [name, input] of Object.entries({
    empty: [], short: wave(18).slice(1), constant: times.map(() => .5),
    missing: wave(18).map((x, i) => i === 9 ? NaN : x),
    infinite: wave(18).map((x, i) => i === 9 ? Infinity : x),
})) {
    const output = estimate(input);
    assert.equal(output.rate, null, name);
    assert.deepEqual(output.peaks, [], name);
    assert.ok(output.reason, name);
}
const encoded = Buffer.alloc(12000);
for (let i = 0; i < 6000; i++) encoded.writeInt16LE(i === 750 ? -32768 : i, i * 2);
const sampleMarks = [0, 7499, 7500, 59999, 60000];
const record = { signal: encoded.toString("base64"), marks: [sampleMarks, []] };
const first = getWindow(record, 0);
assert.equal(first.samples.length, 750);
assert.equal(first.samples[749], 749 / 10000);
assert.deepEqual(first.marks, [[0, 7499 / 125], []]);
assert.ok(Number.isNaN(getWindow(record, 1).samples[0]));
assert.deepEqual(getWindow(record, 1).marks, [[0], []]);
assert.deepEqual(getWindow(record, 7).marks, [[7499 / 125], []]);
for (const bad of [-1, .5, 8]) assert.throws(() => getWindow(record, bad), RangeError);
assert.throws(() => getWindow({ signal: "", marks: [[], []] }, 0), RangeError);
const scrambled = { signal: record.signal, marks: [[], [123]] };
assert.deepEqual(estimate(getWindow(scrambled, 0).samples), estimate(first.samples));

// A deterministic noise-only counterexample tests the scope of a returned estimate.
let seed = 1;
const noise = times.map(() => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
});
console.log(JSON.stringify({
    methodSha256: createHash("sha256").update(readFileSync(method)).digest("hex"), syntheticRateControls: controls,
    flatMissingIncompleteChecks: "passed", sampleBoundaries: "passed", labelIndependence: "passed",
    deterministicWhiteNoiseEstimate: estimate(noise).rate
}, null, 2));
