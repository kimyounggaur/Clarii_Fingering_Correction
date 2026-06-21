export const HAND_CONNECTIONS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

const VISION_MODULE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs";
const WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

function createLandmarkerWithDelegate(HandLandmarker, vision, delegate) {
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: HAND_MODEL_URL,
      delegate,
    },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.5,
  });
}

export async function createHandLandmarker() {
  const { HandLandmarker, FilesetResolver } = await import(VISION_MODULE_URL);
  const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
  try {
    return await createLandmarkerWithDelegate(HandLandmarker, vision, "GPU");
  } catch (error) {
    console.warn("GPU hand tracking delegate failed. Falling back to WASM CPU.", error);
    return createLandmarkerWithDelegate(HandLandmarker, vision, "CPU");
  }
}

export class HandTracker {
  constructor(video, onResults, onError) {
    this.video = video;
    this.onResults = onResults;
    this.onError = onError;
    this.landmarker = null;
    this.running = false;
    this.lastVideoTime = -1;
    this.frameId = 0;
  }

  async init() {
    this.landmarker = await createHandLandmarker();
  }

  start() {
    if (!this.landmarker) {
      throw new Error("HandLandmarker가 아직 초기화되지 않았습니다.");
    }
    this.running = true;
    this.loop();
  }

  stop() {
    this.running = false;
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
    }
  }

  loop = () => {
    if (!this.running) {
      return;
    }

    if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const now = performance.now();
      if (this.video.currentTime !== this.lastVideoTime) {
        try {
          const results = this.landmarker.detectForVideo(this.video, now);
          this.onResults(results, now);
          this.lastVideoTime = this.video.currentTime;
        } catch (error) {
          this.onError?.(error);
        }
      }
    }

    this.frameId = requestAnimationFrame(this.loop);
  };
}
