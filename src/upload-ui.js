function initUploadStudy(investigator) {
  const fileInput = $("uploadFile"), run = $("uploadRun"), stop = $("uploadStop");
  const status = $("uploadStatus"), progress = $("uploadProgress"), filter = $("uploadFilter");
  const frame = $("uploadFrame"), rows = $("uploadRows");
  const preprocessing = document.createElement("canvas");
  preprocessing.width = preprocessing.height = 640;
  const pixels = preprocessing.getContext("2d", {willReadFrequently:true});
  const preview = document.createElement("canvas");
  const previewContext = preview.getContext("2d");
  const evidence = frame.getContext("2d");
  let samples = [], selected, controller;

  const timestamp = Investigator.clipTimestamp;
  const ask = $("uploadAsk");
  ask.onclick = investigator.openClip;
  function summary(detections) {
    const counts = new Map();
    for (const {label} of detections) counts.set(label, (counts.get(label) || 0) + 1);
    return [...counts].map(([label,count]) => count + " " + (label === "person" && count > 1 ? "people" : label + (count === 1 ? "" : label === "bus" ? "es" : "s"))).join(" · ") || "No target detected";
  }

  async function show(sample) {
    selected = sample;
    for (const button of rows.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.second) === sample.second));
    }
    const image = new Image();
    image.src = sample.image;
    await image.decode();
    if (selected !== sample) return;
    $("uploadTime").textContent = timestamp(sample.second);
    $("uploadFrameNote").textContent = summary(sample.detections);
    frame.setAttribute("aria-label", "Sampled frame at " + timestamp(sample.second) + ". " + summary(sample.detections));
    frame.width = image.width;
    frame.height = image.height;
    evidence.drawImage(image,0,0);
    const fontSize = Math.max(10, Math.round(frame.width / 48));
    evidence.font = "600 " + fontSize + "px system-ui";
    evidence.lineWidth = Math.max(2, fontSize / 6);
    for (const {label, score, box} of sample.detections) {
      const [x1,y1,x2,y2] = box;
      const x = x1 * frame.width, y = y1 * frame.height;
      const tag = label + " " + Math.round(score * 100) + "%";
      const tagWidth = evidence.measureText(tag).width + 8, tagHeight = fontSize + 7;
      const tagX = Math.max(0, Math.min(frame.width - tagWidth, x));
      const tagY = Math.max(0, y - tagHeight);
      evidence.strokeStyle = "#ffab73";
      evidence.strokeRect(x,y,(x2-x1)*frame.width,(y2-y1)*frame.height);
      evidence.fillStyle = "#ffab73";
      evidence.fillRect(tagX,tagY,tagWidth,tagHeight);
      evidence.fillStyle = "#19252e";
      evidence.fillText(tag,tagX+4,tagY+fontSize+1);
    }
  }

  function addRow(sample) {
    if (filter.value && !sample.detections.some(d => d.label === filter.value)) return;
    rows.querySelector(".empty")?.remove();
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.second = sample.second;
    button.setAttribute("aria-pressed", String(selected === sample));
    const time = document.createElement("time"), label = document.createElement("span");
    time.textContent = timestamp(sample.second);
    label.textContent = summary(sample.detections);
    button.append(time,label);
    button.onclick = () => show(sample);
    rows.append(button);
  }

  filter.onchange = () => {
    rows.replaceChildren();
    samples.forEach(addRow);
    if (!rows.children.length) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No sampled frames match this filter.";
      rows.append(empty);
    } else {
      const first = Number(rows.firstChild.dataset.second);
      if (!rows.querySelector('[aria-pressed="true"]')) show(samples.find(sample => sample.second === first));
    }
  };

  function waitForMedia(video, event, signal) {
    return new Promise((resolve,reject) => {
      const cleanup = () => {
        clearTimeout(timeout);
        video.removeEventListener(event, ready);
        video.removeEventListener("error", failed);
        signal.removeEventListener("abort", aborted);
      };
      const ready = () => { cleanup(); resolve(); };
      const failed = () => { cleanup(); reject(new Error("This video could not be decoded. Try an H.264 MP4 or a WebM clip.")); };
      const aborted = () => { cleanup(); reject(signal.reason); };
      const timeout = setTimeout(failed, 15000);
      if (signal.aborted) { aborted(); return; }
      video.addEventListener(event, ready, {once:true});
      video.addEventListener("error", failed, {once:true});
      signal.addEventListener("abort", aborted, {once:true});
    });
  }

  function askWorker(worker, message, transfer, signal) {
    return new Promise((resolve,reject) => {
      const finish = (error,result) => {
        clearTimeout(timeout);
        worker.onmessage = worker.onerror = null;
        signal.removeEventListener("abort", aborted);
        if (error) reject(error); else resolve(result);
      };
      const timeout = setTimeout(() => finish(new Error("YOLO timed out. Try again in a browser with WebAssembly support.")), 120000);
      const aborted = () => finish(signal.reason);
      if (signal.aborted) { aborted(); return; }
      signal.addEventListener("abort", aborted, {once:true});
      worker.onerror = () => finish(new Error("Could not load the YOLO runtime. Reload this page and try again."));
      worker.onmessage = ({data}) => finish(data.error ? new Error(data.error) : null,data.result);
      worker.postMessage(message,transfer);
    });
  }

  function resetResults() {
    ask.hidden = true;
    $("uploadSummary").hidden = true;
    investigator.setClip(null);
    selected = null;
    samples = [];
    rows.replaceChildren();
    filter.value = "";
    $("uploadResults").hidden = true;
    progress.hidden = true;
    progress.value = 0;
  }

  fileInput.onchange = () => {
    resetResults();
    const file = fileInput.files[0];
    run.disabled = !file;
    status.textContent = file ? file.name + " is ready to analyze." : "Choose a video to begin.";
  };
  stop.onclick = () => controller?.abort();

  run.onclick = async () => {
    const file = fileInput.files[0];
    if (!file || controller) return;
    if (location.protocol === "file:") {
      status.textContent = "Open the hosted dashboard or serve the dist folder over HTTP to run video analysis.";
      return;
    }

    controller = new AbortController();
    const {signal} = controller;
    resetResults();
    run.disabled = fileInput.disabled = true;
    stop.hidden = false;
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(file);
    let worker, completed=false;
    try {
      status.textContent = "Reading the video…";
      const loaded = waitForMedia(video,"loadeddata",signal);
      video.src = url;
      await loaded;
      if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth) {
        throw new Error("This clip needs a readable duration and video track. Try exporting it as MP4.");
      }

      status.textContent = "Loading YOLOv10n…";
      worker = new Worker(new URL("./upload-worker.js",location.href),{type:"module"});
      await askWorker(worker,{type:"load"},[],signal);

      const count = Math.min(60, Math.ceil(video.duration));
      progress.max = count;
      progress.hidden = false;
      const scale = 640/Math.max(video.videoWidth,video.videoHeight);
      const width = Math.max(1,Math.round(video.videoWidth*scale)), height = Math.max(1,Math.round(video.videoHeight*scale));
      const left = Math.floor((640-width)/2), top = Math.floor((640-height)/2);
      preview.width = width;
      preview.height = height;
      for (let second = 0; second < count; second++) {
        signal.throwIfAborted();
        status.textContent = "Analyzing frame " + (second+1) + " of " + count + "…";
        if (video.currentTime !== second) {
          const seeked = waitForMedia(video,"seeked",signal);
          video.currentTime = second;
          await seeked;
        }

        previewContext.drawImage(video,0,0,width,height);
        pixels.fillStyle = "#727272";
        pixels.fillRect(0,0,640,640);
        pixels.drawImage(preview,left,top);
        const rgba = pixels.getImageData(0,0,640,640).data;
        const detections = await askWorker(worker,{type:"detect",rgba,width,height,left,top},[rgba.buffer],signal);
        const sample = {second,detections,image:preview.toDataURL("image/jpeg",.86)};
        samples.push(sample);
        addRow(sample);
        if (!selected) await show(sample);
        $("uploadResults").hidden = false;
        progress.value = samples.length;
      }
      completed = true;
      const detected = samples.filter(sample => sample.detections.length).length;
      status.textContent = count + " frames analyzed · " + detected + " with detections" + (video.duration>60 ? " · first 60 seconds sampled." : ".");
    } catch (error) {
      status.textContent = signal.aborted ? "Analysis stopped after " + samples.length + " frames." : "Analysis stopped. " + error.message;
    } finally {
      worker?.terminate();
      if (samples.length) {
        $("uploadSummary").textContent = clipSummary(samples);
        $("uploadSummary").hidden = false;
        investigator.setClip({filename:file.name,samples,duration:video.duration,stopped:!completed,limited:video.duration>60});
        ask.hidden = false;
      }
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      controller = null;
      stop.hidden = true;
      run.disabled = fileInput.disabled = false;
    }
  };
}
