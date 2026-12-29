"""Deterministic checks for the optional cloud transport experiment."""

import runpy
import unittest
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

experiment = runpy.run_path(str(Path(__file__).resolve().parents[1] / "tools/cloud-motion.py"))
motion, stable = experiment["motion"], experiment["stable"]
classify, backtest = experiment["classify"], experiment["backtest"]
start = datetime(2026, 12, 28, 23, 40, tzinfo=timezone.utc)
step = experiment["STEP"]


def scans():
    # A gap travelling 16 pixels east and 6 pixels north per scan. After two
    # intervals its centre is still upwind, after three it covers the site.
    field = np.random.default_rng(42).integers(90, 240, (320, 320), dtype=np.int16)
    field[167:189, 101:123] = 0
    for i in range(4):
        data = np.roll(field, (-6 * i, 16 * i), axis=(0, 1))
        yield start + i * step, data, data


class MotionTest(unittest.TestCase):
    places = [("site", 160, 160, 8)]

    def test_upstream_sampling_across_midnight(self):
        (row,) = backtest(scans(), self.places)
        self.assertEqual((row["dx"], row["dy"]), (16, -6))
        self.assertEqual(row["minutes"], 10)
        self.assertEqual(
            (row["persistence"], row["motion"], row["actual"]), ("cloudy", "clear", "clear")
        )

    def test_future_changes_cannot_affect_prediction(self):
        frames = list(scans())
        at, _, _ = frames[-1]
        changed = np.full((320, 320), 180)
        frames[-1] = (at, changed, changed)
        (row,) = backtest(frames, self.places)
        self.assertEqual((row["motion"], row["actual"]), ("clear", "cloudy"))

    def test_missing_interval_resets_history(self):
        frames = list(scans())
        at, data, truth = frames[-1]
        frames[-1] = (at + step, data, truth)
        self.assertFalse(list(backtest(frames, self.places)))

    def test_no_motion_for_missing_flat_or_inconsistent_data(self):
        flat = np.zeros((320, 320))
        self.assertIsNone(motion(flat, flat, 160, 160))
        a, b = list(scans())[:2]
        a[1][120, 120] = -1
        self.assertIsNone(motion(a[1], b[1], 160, 160))
        self.assertIsNone(stable((3, 10), (3, -10)))
        self.assertIsNone(stable((0, 0), (1, 0)))

    def test_unknown_pixels_are_never_clear(self):
        data = np.zeros((100, 100))
        self.assertIsNone(classify(data, 0, 0, 10))
        data[50, 50] = -1
        self.assertIsNone(classify(data, 50, 50, 10))
        data[:, 50:] = 120
        self.assertEqual(classify(data, 50, 50, 10), "mixed")


if __name__ == "__main__":
    unittest.main()
