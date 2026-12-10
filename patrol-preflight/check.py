"""Read only images and telemetry for inference. Score outputs afterwards."""
import json
import sqlite3
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
COLORS = {"truck": (35, 88, 174), "person": (191, 77, 32)}


def detect(rgb, color, packet):
    ys, xs = np.where(np.all(rgb == color, axis=2))
    if not len(xs):
        return None
    scale = packet["pixels_per_metre"]
    x = ((xs.min() + xs.max()) / 2 - rgb.shape[1] // 2) / scale
    y = ((ys.min() + ys.max()) / 2 - rgb.shape[0] // 2) / scale
    return float(x), float(x + packet["camera_x_m"]), float(y + packet["camera_y_m"])


def on_walkway(position):
    return position is not None and 4 <= position[1] <= 8 and -2 <= position[2] <= 2


def analyze(directory, db):
    previous_screen = previous_world = None
    entries = baseline = alerts = 0
    active = False
    for packet in json.loads((directory / "telemetry.json").read_text()):
        with Image.open(directory / packet["frame"]) as image:
            rgb = np.asarray(image.convert("RGB"))
        truck = detect(rgb, COLORS["truck"], packet)
        person = detect(rgb, COLORS["person"], packet)
        db.execute("INSERT INTO frames VALUES (?, ?, ?, ?, ?)",
                   (directory.name, packet["frame"], packet["timestamp"], truck is not None, person is not None))
        if truck is None:
            previous_screen = previous_world = None
            active = False
            continue
        screen, world, y = truck
        if previous_screen is not None and previous_screen <= 0 < screen:
            baseline += 1
        if previous_world is not None and previous_world <= 0 < world and abs(y) <= 2:
            entries += 1
        moving = previous_world is not None and abs(world - previous_world) > 0.25
        hazard = moving and on_walkway(truck) and on_walkway(person)
        if hazard and not active:
            alerts += 1
        active = hazard
        previous_screen, previous_world = screen, world
    return dict(baseline=baseline, entries=entries, walkway_alerts=alerts)


def main():
    with sqlite3.connect(ROOT / "frame-index.sqlite") as db:
        db.execute("CREATE TABLE IF NOT EXISTS frames (run TEXT, frame TEXT, timestamp TEXT, truck INTEGER, person INTEGER, PRIMARY KEY (run, frame))")
        db.execute("DELETE FROM frames")
        results = {d.name: analyze(d, db) for d in sorted((ROOT / "inputs").iterdir()) if d.is_dir()}
        db.execute("CREATE INDEX IF NOT EXISTS by_time ON frames(timestamp)")
        indexed = db.execute("SELECT COUNT(*) FROM frames").fetchone()[0]
        people = db.execute("SELECT COUNT(*) FROM frames WHERE person=1").fetchone()[0]
    expected = json.loads((ROOT / "answer-key.json").read_text())
    assert set(results) == {case["run"] for case in expected}
    assert indexed == len(list((ROOT / "inputs").glob("*/*.png")))
    for case in expected:
        actual = results[case["run"]]
        print(case["run"], case["description"], actual)
        assert actual["entries"] == case["entries"] and actual["walkway_alerts"] == case["walkway_alerts"], case
    correct = sum(results[c["run"]]["baseline"] == c["entries"] for c in expected)
    print(f"Index contains {indexed} frames, including {people} with people.")
    print(f"Screen-only entry count correct on {correct}/{len(expected)} patrols. Telemetry-adjusted count correct on {len(expected)}/{len(expected)}.")


if __name__ == "__main__":
    main()
