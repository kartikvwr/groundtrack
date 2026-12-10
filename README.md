# Groundtrack

[Live dashboard](https://kartikvwr.github.io/groundtrack/) · [Submission report](dist/Groundtrack-report.pdf)

Open `dist/index.html` in your browser to run the dashboard offline. The report is beside it.

## Edit the app

- `src/app.js` handles playback, maps, search and evidence.
- `src/engine.js` contains object detection, telemetry alignment and alert rules.
- `src/layout.html` and `src/style.css` define the dashboard interface.
- `src/atlas.js` reconstructs the simulated yard from the selected observation. The buildings are schematic and the tracked positions come from the record.
- `patrol-preflight/inputs/` contains the original frames and telemetry.
- `src/report.py` generates the PDF report.

From this folder, run `python3 src/build.py` after editing the dashboard, then refresh the browser. Run `node src/verify.cjs` to check the patrol and telemetry-delay scenarios.

## Real clips and full-day inputs

Open **Real clips** to compare frame selection at three thresholds, or **24-hour patrol** to inspect a complete simulated day. The seven short patrols remain the controlled timing benchmark.

- `dataset/originals/` holds the two original Wikimedia Commons videos locally. The downloadable footage and derived JPEG samples retain their respective CC BY-SA licenses. Creator, source, license link, and original checksum are in `dataset/sources.json`. Derivatives use the first 15 seconds, one 384 × 216 JPEG per second, without audio.
- `dataset/clips/` holds the 30 indexed JPEG samples. `dataset/day.json` holds all 40 timestamped simulated observations.
- Run `node src/field-check.cjs` for the additional tests. To regenerate the media samples, run `node src/sample-clips.cjs`. Then run `src/prepare-field.py` with Python, Pillow and NumPy, and `python3 src/build.py`.

## YOLO on the Mac
The Real clips view replays predictions from YOLOv10n. Compare the gated result with every-frame inference on the same image. Predictions are generated before deployment. To reproduce them with Python 3.12, install onnxruntime, numpy and Pillow in an isolated environment, then run `python src/yolo.py` and `python src/build.py`. The script runs gated inference first, then scores all frames independently and checks that shared predictions agree. Tested with onnxruntime 1.32.0, numpy 2.5.5 and Pillow 13.0.0. Model source: https://huggingface.co/onnx-community/yolov10n (onnx/model.onnx); the local weights and their recorded hash are checked by the runner.

## Investigator
The default view accepts free-text questions about a selected day scenario, benchmark patrol, or street recording. A quantized copy of minishlab/potion-base-2M (MIT, revision 389b9f6) routes language to evidence queries. The answer builder reads timestamped observations and differentiates visit-local tracks from persistent simulator IDs. It runs on the Mac and in the hosted browser without API keys. Click an evidence card to inspect its frame. Day images are reconstructions of simulated observations.

Run `node src/check-investigator.cjs` for the identity, evidence and query tests. The model license is in `src/potion-LICENSE.txt`. Rebuilding the static app uses `python3 src/build.py`. To regenerate the quantized model file from the original model.safetensors and tokenizer.json, run `python src/pack-investigator.py /path/to/downloaded/model` with NumPy installed.


## Browser checks

Install the browser test dependency and Chromium with:

```sh
npm install --no-save --no-package-lock playwright@1.62.1
npx playwright install chromium
```

Run `node src/field-browser.cjs` for the offline field views. For the end-to-end dashboard test, start `python3 -m http.server 48731 --bind 127.0.0.1 --directory dist` in a separate terminal, then run `node src/browser.cjs`. Pass the public dashboard URL as the first argument to check a deployment. Set `GROUNDTRACK_CHROMIUM_CHANNEL=chrome` to use a locally installed Google Chrome.

## Analyze your own video

Open **Upload video** in the hosted dashboard, choose an MP4 or WebM your browser can decode, and select **Analyze clip**. YOLOv10n samples one frame per second for the first 60 seconds. It reports people, bicycles, cars, motorcycles, buses, and trucks at a model score of at least 0.35. Select a timestamp to see its frame and detection boxes. Video is decoded and analyzed locally in the browser and stays in memory for the session.

Serve the `dist` folder over HTTP for local video analysis. The analysis worker loads the included model and ONNX Runtime Web 1.22.0 WebAssembly files from that folder. The bundled patrols also work when opening the HTML directly from disk.

Run `node src/upload-browser.cjs http://127.0.0.1:48731/` against the local server after installing the browser test dependency above. The test analyzes the bundled pedestrian clip and checks the evidence viewer and error handling.

After analyzing a clip, choose **Ask the Investigator**. The clip also appears in the Investigator's evidence-record menu while the page is open. Ask “When did a person or truck appear?”, “When was a truck last seen?”, or “What was detected at 00:00:07?” The answer lists sampled times and links the supporting frames with detection boxes. Choosing a different file replaces the available upload record.

## Verification and coverage

Full-patrol counts use the scheduled 22:00:00–22:00:12 IST recording window at one sample per second. The console displays a separate service-health warning for expired telemetry. Investigator controlled-patrol records use the completed on-time archive. Upload questions support inclusive whole-second ranges and the first or last N seconds. The end is relative to the source video duration even when analysis was stopped or capped.

Run `node src/field-check.cjs` to reproduce the frame-level person-presence comparison against the AI-reviewed labels in `dataset/person-presence.json`. For a separate browser check, download the [MDN CC0 flower clip](https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4) and run `node src/holdout-browser.cjs http://127.0.0.1:48731/ /path/to/flower.mp4`. This checks the scoped answers and citations against the actual upload observations.
