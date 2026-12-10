# Local patrol starter

Seven synthetic patrols each contain 13 PNG frames and matching timestamped drone telemetry. The inputs are original simulations of a fixed service yard. Each patrol starts independently at the same simulated time. Use the run ID with the timestamp when querying across patrols.

## Run locally

Unzip the directory. Use Python 3.12 with Pillow and NumPy. SQLite is part of Python. On Kartik's Mac, the verified interpreter is `/Users/kartikns/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3`. From the extracted directory, run that interpreter with `check.py` to rebuild the local index and score the supplied inputs. Run `generate.py` with the same interpreter to regenerate the PNGs, telemetry and answer key.

## Data and assumptions

The yard entrance is at x=0 metres and spans y=-2 to 2 metres. Positive x is inside the yard. The striped walkway covers x=4 to 8 metres and y=-2 to 2 metres. The camera looks straight down from a fixed altitude and heading. Image scale is known. All patrols contain one blue vehicle and one patrol includes an orange pedestrian.

`inputs/` holds the frame and telemetry streams. `answer-key.json` holds expected event totals separately. The checker detects the coloured markers from pixels, projects their centres onto the yard map and evaluates the rule as each frame arrives. The screen-only comparison counts crossings of the vertical image centre. The safety rule flags concurrent occupancy of the walkway by a moving truck and a person. These rules are scoped to this simulator.

`frame-index.sqlite` has one row per frame and supports time and object queries. For example:

```sql
SELECT run, frame, timestamp
FROM frames
WHERE person = 1 AND truck = 1
ORDER BY run, timestamp;
```

## Verified result

The index contains 91 frames. The screen-only baseline got the entry count right on five of seven patrols. It counted a parked truck when the camera moved and missed an entry when the camera followed a moving truck. The telemetry-adjusted rule matched all seven entry counts and the expected walkway alert counts.

These are controlled geometry and event-counting tests. Real footage, noisy or delayed telemetry, multiple similar objects, variable altitude, and object recognition beyond the fixed marker palette require separate evaluation. The dashboard, public deployment, submission report and portal recording are later deliverables.
