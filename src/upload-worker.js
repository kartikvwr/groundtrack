import * as ort from "./runtime/ort.wasm.min.mjs";

const size = 640, plane = size * size;
const labels = {0:"person", 1:"bicycle", 2:"car", 3:"motorcycle", 5:"bus", 7:"truck"};
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./runtime/", import.meta.url).href;
let session;

self.onmessage = async ({data}) => {
  try {
    if (data.type === "load") {
      session = await ort.InferenceSession.create(new URL("./models/yolov10n.onnx", import.meta.url).href, {executionProviders:["wasm"]});
      self.postMessage({result: true});
      return;
    }

    const {rgba, width, height, left, top} = data;
    const pixels = new Float32Array(plane * 3);
    for (let i = 0; i < plane; i++) {
      pixels[i] = rgba[i * 4] / 255;
      pixels[i + plane] = rgba[i * 4 + 1] / 255;
      pixels[i + 2 * plane] = rgba[i * 4 + 2] / 255;
    }
    const input = new ort.Tensor("float32", pixels, [1, 3, size, size]);
    const outputs = await session.run({[session.inputNames[0]]:input});
    const output = outputs[session.outputNames[0]];
    const detections = [];
    const clamp = value => Math.min(1, Math.max(0, value));
    for (let i = 0; i < output.data.length; i += 6) {
      const [x1,y1,x2,y2,score,category] = output.data.subarray(i, i + 6);
      const label = labels[category];
      if (!label || score < .35) continue;
      const box = [clamp((x1-left)/width), clamp((y1-top)/height), clamp((x2-left)/width), clamp((y2-top)/height)];
      if (box[0]<box[2] && box[1]<box[3]) detections.push({label, score, box});
    }
    input.dispose();
    output.dispose();
    self.postMessage({result:detections});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
