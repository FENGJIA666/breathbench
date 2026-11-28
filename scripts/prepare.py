"""Prepare the public RESP/annotation subset. Uses only the Python standard library."""
import argparse
import base64
import csv
import hashlib
import json
import math
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import struct
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://physionet.org/files/bidmc/1.0.0/"
SOURCE = "https://physionet.org/content/bidmc/1.0.0/"
LICENSE = "https://opendatacommons.org/licenses/by/1-0/"


def fetch(url, path, expected):
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == expected:
        return
    part = path.with_suffix(".partial")
    subprocess.run(["curl", "--fail", "--silent", "--show-error", "--location", "--retry", "3",
                    "--max-time", "600", url, "-o", str(part)], check=True)
    if hashlib.sha256(part.read_bytes()).hexdigest() != expected:
        raise ValueError(f"Checksum mismatch: {path.name}")
    part.replace(path)


def prepare(record, cache, manifest):
    name = f"bidmc_{record:02d}"
    paths = {}
    for kind in ("Signals", "Breaths"):
        fname = f"{name}_{kind}.csv"
        paths[kind] = cache / fname
        fetch(BASE + "bidmc_csv/" + fname, paths[kind], manifest[fname])
    with paths["Signals"].open() as f:
        rows = csv.DictReader(f, skipinitialspace=True)
        resp = [float(row["RESP"]) for row in rows]
    if len(resp) < 60000:
        raise ValueError(f"Incomplete recording {record}")
    packed = bytearray()
    for i in range(0, 60000, 10):
        value = sum(resp[i:i + 10]) / 10
        q = round(value * 10000) if math.isfinite(value) else -32768
        packed.extend(struct.pack("<h", q))
    marks = [[], []]
    with paths["Breaths"].open() as f:
        rows = csv.reader(f, skipinitialspace=True)
        next(rows)
        for row in rows:
            for side, col in enumerate(row):
                if col.strip().lower() in ("", "nan", "na"): continue
                sample = int(col) - 1
                if 0 <= sample < 60000: marks[side].append(sample)
    distinct_marks = [sorted(set(side)) for side in marks]
    return {"id": record, "signal": base64.b64encode(packed).decode(), "marks": distinct_marks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache")
    parser.add_argument("--output", type=Path, default=ROOT / "data" / "resp.json")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    rows = (ROOT / "data" / "sources.sha256").read_text().splitlines()
    manifest = {line.split()[1]: line.split()[0] for line in rows}
    with ThreadPoolExecutor(max_workers=5) as pool:
        records = list(pool.map(lambda i: prepare(i, args.cache, manifest), range(1, 54)))
    result = {"source": SOURCE, "license": LICENSE, "rate": 12.5, "annotationRate": 125,
              "encoding": "int16 little endian; scale 1/10000; -32768 = missing",
              "records": records}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print(f"Wrote {len(records)} records to {args.output}")


if __name__ == "__main__":
    main()
