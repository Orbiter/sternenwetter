"""Offline experiment on archived scans. No network access or site output."""

import argparse
import bz2
import csv
import json
import math
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


STEP = timedelta(minutes=10)
LEADS = (1, 2, 3, 4, 5, 6)
EARTH = 6378137
GRID = dict(
    crs="EPSG:3857",
    origin="top-left",
    bbox=[0, 5324800, 2457600, 7782400],
    columns=6,
    rows=6,
    tileSize=512,
    pixelSize=800,
    width=3072,
    height=3072,
)


def sites():
    catalog = Path(__file__).resolve().parents[1] / "docs/js/catalog.js"
    records = json.loads(catalog.read_text().split("=", 1)[1].strip().rstrip(";"))
    for p in records:
        lat, lon = map(math.radians, (p["lat"], p["lon"]))
        x = EARTH * lon / GRID["pixelSize"]
        y = (GRID["bbox"][3] - EARTH * math.asinh(math.tan(lat))) / GRID["pixelSize"]
        radius = 10000 / (GRID["pixelSize"] * math.cos(lat))
        yield p["stationId"], x, y, radius


def tile_paths(root):
    for path in sorted(root.glob("????-??-??/index.json")):
        index = json.loads(path.read_text())
        if index["grid"] != GRID or index["intervalMinutes"] != 10:
            raise ValueError(f"Unexpected grid or interval in {path}")
        gaps = {datetime.fromisoformat(gap) for gap in index["gaps"]}
        for f in index["frames"]:
            at = datetime.fromisoformat(f["time"])
            if at.utcoffset() != timedelta(0) or at.minute % 10 or at.second or at.microsecond:
                raise ValueError(f"Invalid UTC scan {at}")
            if at not in gaps:
                yield at, (root / at.strftime("%Y-%m-%d/%H%MZ"), f["missingTiles"])


def tiles(item):
    root, missing = item
    data = np.full((3072, 3072), -1, dtype=np.int16)
    for j in range(6):
        for i in range(6):
            path = root / str(i) / f"{j}.png"
            if [i, j] in missing or not path.is_file():
                continue
            with Image.open(path) as image:
                if image.size != (512, 512) or image.format != "PNG":
                    raise ValueError(f"Invalid tile {path}")
                alpha = image.convert("RGBA").getchannel("A")
                data[j * 512 : (j + 1) * 512, i * 512 : (i + 1) * 512] = np.asarray(alpha)
    return data


def mask_paths(root):
    for path in sorted(root.glob("CTHin????????????nEU.nc.bz2")):
        at = datetime.strptime(path.name, "CTHin%Y%m%d%H%MnEU.nc.bz2")
        yield at.replace(tzinfo=timezone.utc), path


def mask(path, at):
    # Use the same time checks, missing values and reprojection as Laufwetter.
    from cloud_render import GRID as source_grid, read_mask

    if source_grid != GRID:
        raise ValueError("Unexpected mask grid")
    values = read_mask(bz2.decompress(path.read_bytes()), at)
    return values.astype(np.int16) * 255


def motion(previous, current, x, y):
    """Local shift in pixels per scan, positive east and south."""
    i, j = round(x), round(y)
    if min(i, j) < 112 or j + 112 > previous.shape[0] or i + 112 > previous.shape[1]:
        return None
    patch = current[j - 64 : j + 64, i - 64 : i + 64]
    search = previous[j - 112 : j + 112, i - 112 : i + 112]
    if patch.min() < 0 or search.min() < 0 or patch.std() < 12:
        return None
    scores = cv2.matchTemplate(
        search.astype(np.float32), patch.astype(np.float32), cv2.TM_CCOEFF_NORMED
    )
    _, score, _, (u, v) = cv2.minMaxLoc(scores)
    if score < 0.6 or min(u, v) == 0 or max(u, v) == 96:
        return None
    return 48 - u, 48 - v


def stable(a, b):
    if a is None or b is None or math.dist(a, b) > 8:
        return None
    dx, dy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    return (dx, dy) if math.hypot(dx, dy) >= 2 else None


def classify(data, x, y, r):
    """Mirror the app's local pattern classes, never extrapolate a clipped disc."""
    left, top = math.floor(x - r), math.floor(y - r)
    right, bottom = math.ceil(x + r), math.ceil(y + r)
    if min(left, top) < 0 or bottom > data.shape[0] or right > data.shape[1]:
        return None
    patch = data[top:bottom, left:right]
    if patch.min() < 0:
        return None
    j, i = np.ogrid[top:bottom, left:right]
    disc = patch[(i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r * r]
    clear, cloudy = (disc == 0).mean(), (disc >= 80).mean()
    if clear >= 0.8:
        return "clear"
    if cloudy >= 0.8:
        return "cloudy"
    return "mixed" if min(clear, cloudy) >= 0.1 else None


def backtest(scans, places):
    previous, last = None, None
    shifts, pending = {}, defaultdict(list)
    for at, current, truth in scans:
        if last is None or at - last != STEP:
            previous, shifts = None, {}
            pending.clear()
        # Verify only forecasts made before this frame was read.
        actual = {name: classify(truth, x, y, r) for name, x, y, r in places}
        for row in pending.pop(at, []):
            yield dict(row, actual=actual[row["site"]])
        if previous is not None:
            for name, x, y, r in places:
                shift = motion(previous, current, x, y)
                ready = name in shifts  # three successive scans, even if motion is rejected
                vector = stable(shifts.get(name), shift)
                shifts[name] = shift
                if not ready:
                    continue
                # Always classify persistence, the upstream patch and the later
                # observation in the same representation, including in hybrid mode.
                base = actual[name]
                if base is None:
                    continue
                for n in LEADS:
                    estimate = None
                    if vector:
                        dx, dy = vector
                        estimate = classify(truth, x - n * dx, y - n * dy, r)
                    pending[at + n * STEP].append(
                        dict(
                            scan=at.isoformat(),
                            site=name,
                            minutes=n * 10,
                            persistence=base,
                            motion=estimate,
                            dx=vector and vector[0],
                            dy=vector and vector[1],
                        )
                    )
        last, previous = at, current


def summarize(rows):
    for minutes in (10 * n for n in LEADS):
        origins = [p for p in rows if p["minutes"] == minutes]
        if not origins:
            continue
        offered = [p for p in origins if p["motion"]]
        pairs = [p for p in origins if p["actual"]]
        used = [p for p in pairs if p["motion"]]
        new_clear = [p for p in used if p["motion"] == "clear" and p["persistence"] != "clear"]

        def hits(group, method):
            return sum(p[method] == p["actual"] for p in group)

        print(
            json.dumps(
                dict(
                    minutes=minutes,
                    origins=len(origins),
                    offered=len(offered),
                    pairs=len(pairs),
                    accepted=len(used),
                    baseline=hits(pairs, "persistence"),
                    baseline_accepted=hits(used, "persistence"),
                    motion_accepted=hits(used, "motion"),
                    new_clear_offered=sum(
                        p["motion"] == "clear" and p["persistence"] != "clear" for p in offered
                    ),
                    observed_openings=sum(
                        p["actual"] == "clear" and p["persistence"] != "clear" for p in pairs
                    ),
                    new_clear=len(new_clear),
                    confirmed_clear=hits(new_clear, "motion"),
                )
            )
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tiles", type=Path, help="Local Laufwetter clouds archive")
    parser.add_argument(
        "--masks", type=Path, help="Local DWD CTHin files, needs Laufwetter on PYTHONPATH"
    )
    parser.add_argument("--csv", type=Path, help="Write individual verification pairs")
    args = parser.parse_args()
    if not (args.tiles or args.masks):
        parser.error("Provide --tiles and/or --masks")
    tile_index = dict(tile_paths(args.tiles)) if args.tiles else {}
    mask_index = dict(mask_paths(args.masks)) if args.masks else {}

    def frames():
        # With both inputs, track PNG texture, advect and verify raw masks.
        for at in sorted(tile_index if args.tiles else mask_index):
            if args.masks and at not in mask_index:
                continue
            raw = mask(mask_index[at], at) if args.masks else None
            data = tiles(tile_index[at]) if args.tiles else raw
            yield at, data, raw if args.masks else data

    rows = list(backtest(frames(), list(sites())))
    if not rows:
        parser.error("No verifiable forecasts. Supply at least four consecutive scans.")
    if args.csv:
        with args.csv.open("w", newline="") as out:
            writer = csv.DictWriter(out, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)
    summarize(rows)


if __name__ == "__main__":
    main()
