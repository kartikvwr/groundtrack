"""Generate independent, replayable visual inputs and a scoring key."""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
WIDTH, HEIGHT, SCALE = 256, 144, 8
TIME = "2026-12-09T22:00:"


def patrols():
    # Coordinates are metres relative to the centre of the gate.
    sweep = list(range(-6, 7))
    fixed = [0] * len(sweep)
    return [
        ("Parked truck, moving camera", [-3] * 13, [3 - i for i in range(13)], None, 0, 0),
        ("Truck enters, fixed camera", sweep, fixed, None, 1, 0),
        ("Truck exits", sweep[::-1], fixed, None, 0, 0),
        ("Truck pauses on the boundary", [-3, -2, -1, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4], fixed, None, 1, 0),
        ("Two entries and one exit", [-4, -2, 1, 3, 4, 2, -1, -3, -4, -2, 1, 3, 4], fixed, None, 2, 0),
        ("Truck and pedestrian in marked walkway", sweep, fixed, (5, 1), 1, 1),
        ("Truck enters while camera follows", sweep, sweep, None, 1, 0),
    ]


def render(truck_x, camera_x, person):
    def point(x, y):
        return (WIDTH // 2 + (x - camera_x) * SCALE, HEIGHT // 2 + y * SCALE)

    im = Image.new("RGB", (WIDTH, HEIGHT), "#bcc8b1")
    draw = ImageDraw.Draw(im)
    draw.rectangle([point(-50, -2), point(50, 2)], fill="#747a7c")
    for y1, y2 in [(-40, -2), (2, 40)]:
        draw.line([point(0, y1), point(0, y2)], fill="#33383e", width=3)
    for x in range(4, 8):
        draw.rectangle([point(x, -2), point(x + 0.35, 2)], fill="#e6e5d3")
    cx, cy = point(truck_x, 0)
    draw.rectangle((cx-6, cy-4, cx+6, cy+4), fill="#2358ae")
    draw.rectangle((cx+1, cy-2, cx+3, cy+2), fill="#a8d9ed")
    if person:
        px, py = point(*person)
        draw.ellipse((px-2, py-2, px+2, py+2), fill="#bf4d20")
    return im


def main():
    inputs = ROOT / "inputs"
    expected = []
    for number, (name, truck, camera, person, entries, safety) in enumerate(patrols(), 1):
        run = f"p{number:02}"
        directory = inputs / run
        directory.mkdir(parents=True, exist_ok=True)
        telemetry = []
        for t, (truck_x, camera_x) in enumerate(zip(truck, camera, strict=True)):
            filename = f"{t:03}.png"
            render(truck_x, camera_x, person).save(directory / filename)
            telemetry.append(dict(frame=filename, timestamp=f"{TIME}{t:02}+05:30",
                                  camera_x_m=camera_x, camera_y_m=0, altitude_m=20,
                                  heading_deg=0, pixels_per_metre=SCALE))
        (directory / "telemetry.json").write_text(json.dumps(telemetry, indent=2))
        expected.append(dict(run=run, description=name, entries=entries, walkway_alerts=safety))
    (ROOT / "answer-key.json").write_text(json.dumps(expected, indent=2))


if __name__ == "__main__":
    main()
