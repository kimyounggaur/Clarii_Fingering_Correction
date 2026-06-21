import { HandTracker, HAND_CONNECTIONS } from "./handTracking.js";
import { FingerStateEstimator } from "./fingerState.js";
import {
  addCalibrationSample,
  buildCalibrationProfile,
  calibrationReady,
  createEmptyCalibrationSession,
  loadCalibration,
  resetCalibration,
  saveCalibration,
  summarizeCollection,
} from "./calibration.js";
import { diffFingers, buildFeedback } from "./compare.js";
import { renderFingeringDiagram } from "./diagram.js";
import { getAvailableNotes, getNote, validateFingeringData } from "./fingeringData.js";
import {
  DETECTABLE_SEVEN,
  FINGER_LABELS_KO,
  MODE_LABELS,
  getInstrument,
} from "./instruments.js";
import {
  renderFingerStrip,
  renderModeSelect,
  renderNoteRibbon,
  renderPrecisionPanel,
  setCameraStatus,
  updateFeedback,
  updateInstrumentButtons,
  updateNoteSummary,
  updateSourcePreview,
} from "./ui.js";

const HOLD_TO_PASS_MS = 1500;
const VIDEO_CONSTRAINTS = {
  video: {
    facingMode: "user",
    width: { ideal: 1280 },
    height: { ideal: 720 },
  },
  audio: false,
};

const elements = {
  video: document.getElementById("webcam"),
  canvas: document.getElementById("overlayCanvas"),
  stage: document.getElementById("cameraStage"),
  placeholder: document.getElementById("cameraPlaceholder"),
  startCameraButton: document.getElementById("startCameraButton"),
  calibrationButton: document.getElementById("calibrationButton"),
  calibrationDialog: document.getElementById("calibrationDialog"),
  collectDownButton: document.getElementById("collectDownButton"),
  collectUpButton: document.getElementById("collectUpButton"),
  resetCalibrationButton: document.getElementById("resetCalibrationButton"),
  calibrationStatus: document.getElementById("calibrationStatus"),
  downStep: document.getElementById("downStep"),
  upStep: document.getElementById("upStep"),
  modeWrap: document.getElementById("modeWrap"),
  modeSelect: document.getElementById("modeSelect"),
  advancedToggle: document.getElementById("advancedToggle"),
  diagramHost: document.getElementById("diagramHost"),
  noteRibbon: document.getElementById("noteRibbon"),
  fingerStrip: document.getElementById("fingerStrip"),
  precisionPanel: document.getElementById("precisionPanel"),
  feedbackBand: document.getElementById("feedbackBand"),
  feedbackState: document.getElementById("feedbackState"),
  feedbackText: document.getElementById("feedbackText"),
  nextNoteButton: document.getElementById("nextNoteButton"),
  prevNoteButton: document.getElementById("prevNoteButton"),
  swapHandsButton: document.getElementById("swapHandsButton"),
};

const estimator = new FingerStateEstimator();
const calibrationSession = createEmptyCalibrationSession();

const state = {
  instrumentId: "clariiMini",
  mode: "saxophone",
  selectedNoteId: "C",
  includeAdvanced: false,
  tracker: null,
  stream: null,
  calibrationProfile: loadCalibration(),
  currentFingerState: Object.fromEntries(DETECTABLE_SEVEN.map((fingerId) => [fingerId, null])),
  latestRawFeatures: null,
  latestHands: [],
  latestResults: null,
  precisionByFinger: {},
  collectingKind: null,
  holdStartMs: null,
  passedNoteId: null,
  swapHands: false,
};

function notes() {
  return getAvailableNotes(state.instrumentId, state.mode, state.includeAdvanced);
}

function selectedNote() {
  return getNote(state.instrumentId, state.mode, state.selectedNoteId, state.includeAdvanced);
}

function selectedInstrument() {
  return getInstrument(state.instrumentId);
}

function ensureSelectedNoteExists() {
  const available = notes();
  if (!available.some((note) => note.id === state.selectedNoteId)) {
    state.selectedNoteId = available[0]?.id || "C";
  }
}

function resetHold() {
  state.holdStartMs = null;
  state.passedNoteId = null;
}

function resizeCanvas() {
  const rect = elements.stage.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  elements.canvas.width = Math.max(1, Math.round(rect.width * dpr));
  elements.canvas.height = Math.max(1, Math.round(rect.height * dpr));
}

function videoPointToCanvas(point) {
  const width = elements.canvas.width;
  const height = elements.canvas.height;
  const videoWidth = elements.video.videoWidth || width;
  const videoHeight = elements.video.videoHeight || height;
  const scale = Math.max(width / videoWidth, height / videoHeight);
  const displayWidth = videoWidth * scale;
  const displayHeight = videoHeight * scale;
  const offsetX = (width - displayWidth) / 2;
  const offsetY = (height - displayHeight) / 2;
  const xBeforeMirror = offsetX + point.x * videoWidth * scale;
  return {
    x: width - xBeforeMirror,
    y: offsetY + point.y * videoHeight * scale,
  };
}

function colorForFinger(fingerId) {
  const diff = currentDiff();
  const status = diff.byFinger[fingerId]?.status;
  const precision = state.precisionByFinger[fingerId];
  if (status === "ok" && precision?.status === "warn") return "#f2b84b";
  if (status === "ok") return "#19b47d";
  if (status === "press" || status === "lift") return "#e5484d";
  if (precision?.status === "warn") return "#f2b84b";
  return "#9aa3af";
}

function fingerTipsForHand(logicalHandName) {
  if (logicalHandName === "Left") {
    return [
      ["L1", 8],
      ["L2", 12],
      ["L3", 16],
    ];
  }
  if (logicalHandName === "Right") {
    return [
      ["R1", 8],
      ["R2", 12],
      ["R3", 16],
      ["R4", 20],
    ];
  }
  return [];
}

function drawOverlay() {
  resizeCanvas();
  const ctx = elements.canvas.getContext("2d");
  const width = elements.canvas.width;
  const height = elements.canvas.height;
  ctx.clearRect(0, 0, width, height);

  if (!state.latestHands.length) {
    return;
  }

  ctx.lineWidth = Math.max(2, width / 420);
  ctx.font = `${Math.max(14, width / 56)}px Arial, "Noto Sans KR", sans-serif`;
  ctx.textBaseline = "middle";

  for (const hand of state.latestHands) {
    const points = hand.landmarks.map(videoPointToCanvas);

    ctx.strokeStyle = "rgba(255,255,255,0.72)";
    ctx.beginPath();
    for (const [from, to] of HAND_CONNECTIONS) {
      ctx.moveTo(points[from].x, points[from].y);
      ctx.lineTo(points[to].x, points[to].y);
    }
    ctx.stroke();

    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(3, width / 260), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const [fingerId, tipIndex] of fingerTipsForHand(hand.logicalHandName)) {
      const point = points[tipIndex];
      ctx.fillStyle = colorForFinger(fingerId);
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = Math.max(2, width / 520);
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(8, width / 110), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const wrist = points[0];
    const label = `${hand.logicalHandName === "Left" ? "왼손" : "오른손"} (${Math.round(
      hand.score * 100,
    )}%)`;
    ctx.fillStyle = "rgba(17,24,39,0.82)";
    const textWidth = ctx.measureText(label).width + 18;
    ctx.fillRect(wrist.x - 4, wrist.y - 28, textWidth, 26);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, wrist.x + 5, wrist.y - 15);
  }
}

function currentDiff() {
  return diffFingers(selectedNote(), state.currentFingerState);
}

function precisionReadyForPass() {
  return DETECTABLE_SEVEN.every((fingerId) => state.precisionByFinger[fingerId]?.status === "ok");
}

function updateHold(diff, now = performance.now()) {
  if (diff.allOk && precisionReadyForPass()) {
    if (!state.holdStartMs) {
      state.holdStartMs = now;
    }
    const ratio = Math.min(1, (now - state.holdStartMs) / HOLD_TO_PASS_MS);
    if (ratio >= 1) {
      state.passedNoteId = state.selectedNoteId;
    }
    return ratio;
  }
  state.holdStartMs = null;
  return 0;
}

function render() {
  ensureSelectedNoteExists();
  const instrument = selectedInstrument();
  const note = selectedNote();
  const modeLabel = MODE_LABELS[state.mode] || state.mode;
  const diff = currentDiff();
  const holdRatio = updateHold(diff);
  const feedback =
    state.passedNoteId === state.selectedNoteId
      ? { kind: "ok", state: "통과", text: "정답입니다. 다음 음으로 넘어가세요." }
      : buildFeedback(diff, state.precisionByFinger);

  elements.modeWrap.style.display = instrument.id === "proC20" ? "inline-flex" : "none";
  elements.advancedToggle.disabled = instrument.id !== "clariiMini";
  if (instrument.id !== "clariiMini" && elements.advancedToggle.checked) {
    elements.advancedToggle.checked = false;
  }
  renderModeSelect(elements.modeSelect, instrument, state.mode, (mode) => {
    state.mode = mode;
    state.selectedNoteId = "C";
    resetHold();
    render();
  });
  updateInstrumentButtons(state.instrumentId);
  updateSourcePreview(instrument);
  updateNoteSummary(instrument, note, modeLabel);
  renderFingeringDiagram(elements.diagramHost, { instrument, note, diff });
  renderNoteRibbon(elements.noteRibbon, notes(), state.selectedNoteId, (noteId) => {
    state.selectedNoteId = noteId;
    resetHold();
    render();
  });
  renderFingerStrip(elements.fingerStrip, instrument, state.currentFingerState, state.precisionByFinger);
  renderPrecisionPanel(
    elements.precisionPanel,
    instrument,
    state.currentFingerState,
    state.precisionByFinger,
    diff,
  );
  updateFeedback(elements.feedbackBand, elements.feedbackState, elements.feedbackText, feedback, holdRatio);
  drawOverlay();
}

async function startCamera() {
  elements.startCameraButton.disabled = true;
  setCameraStatus("카메라 권한을 요청하는 중입니다.");
  try {
    state.stream = await navigator.mediaDevices.getUserMedia(VIDEO_CONSTRAINTS);
    elements.video.srcObject = state.stream;
    await elements.video.play();
    elements.placeholder.classList.add("is-hidden");
    resizeCanvas();

    if (!state.tracker) {
      setCameraStatus("HandLandmarker 모델을 불러오는 중입니다.");
      state.tracker = new HandTracker(elements.video, handleTrackingResults, (error) => {
        console.error(error);
        setCameraStatus("프레임 처리 중 오류가 생겼습니다. 카메라를 다시 시작해 주세요.");
      });
      await state.tracker.init();
    }

    state.tracker.start();
    setCameraStatus(
      calibrationReady(state.calibrationProfile)
        ? "손가락 판정 준비 완료. 손 전체를 화면에 보여주세요."
        : "카메라 준비 완료. 캘리브레이션을 진행하세요.",
    );
  } catch (error) {
    console.error(error);
    elements.startCameraButton.disabled = false;
    setCameraStatus("카메라를 열 수 없습니다. 권한, 브라우저 지원, localhost 실행 여부를 확인하세요.");
  }
}

function handleTrackingResults(results, now) {
  state.latestResults = results;
  const estimated = estimator.update(results, state.calibrationProfile, { swapHands: state.swapHands, now });
  state.currentFingerState = estimated.state;
  state.latestRawFeatures = estimated.raw;
  state.latestHands = estimated.hands;
  state.precisionByFinger = estimated.precision;

  if (state.collectingKind) {
    addCalibrationSample(calibrationSession, state.collectingKind, state.latestRawFeatures);
  }

  const diff = currentDiff();
  const holdRatio = updateHold(diff, now);
  const feedback =
    state.passedNoteId === state.selectedNoteId
      ? { kind: "ok", state: "통과", text: "정답입니다. 다음 음으로 넘어가세요." }
      : buildFeedback(diff, state.precisionByFinger);

  renderFingeringDiagram(elements.diagramHost, {
    instrument: selectedInstrument(),
    note: selectedNote(),
    diff,
  });
  renderFingerStrip(
    elements.fingerStrip,
    selectedInstrument(),
    state.currentFingerState,
    state.precisionByFinger,
  );
  renderPrecisionPanel(
    elements.precisionPanel,
    selectedInstrument(),
    state.currentFingerState,
    state.precisionByFinger,
    diff,
  );
  updateFeedback(elements.feedbackBand, elements.feedbackState, elements.feedbackText, feedback, holdRatio);
  drawOverlay();
}

async function collectCalibration(kind) {
  if (!state.latestRawFeatures) {
    elements.calibrationStatus.textContent = "먼저 카메라를 시작하고 양손을 화면에 보여주세요.";
    return;
  }

  state.collectingKind = kind;
  const button = kind === "down" ? elements.collectDownButton : elements.collectUpButton;
  button.disabled = true;
  elements.calibrationStatus.textContent = `${kind === "down" ? "전부 내림" : "전부 들기"} 자세를 2초 동안 유지하세요.`;

  await new Promise((resolve) => setTimeout(resolve, 2000));
  state.collectingKind = null;
  button.disabled = false;

  const summary = summarizeCollection(calibrationSession, kind);
  elements.calibrationStatus.textContent = summary.message;
  if (summary.ok) {
    (kind === "down" ? elements.downStep : elements.upStep).classList.add("is-done");
  }

  const built = buildCalibrationProfile(calibrationSession);
  if (built.ok) {
    state.calibrationProfile = built.profile;
    saveCalibration(built.profile);
    estimator.reset();
    elements.calibrationStatus.textContent = built.message;
    setCameraStatus("캘리브레이션 저장 완료. 이제 운지를 판정합니다.");
  }
}

function selectInstrument(instrumentId) {
  const instrument = getInstrument(instrumentId);
  state.instrumentId = instrument.id;
  state.mode = instrument.defaultMode;
  state.selectedNoteId = "C";
  state.includeAdvanced = instrument.id === "clariiMini" ? elements.advancedToggle.checked : false;
  resetHold();
  render();
}

function moveNote(delta) {
  const available = notes();
  const index = available.findIndex((note) => note.id === state.selectedNoteId);
  const nextIndex = (index + delta + available.length) % available.length;
  state.selectedNoteId = available[nextIndex].id;
  resetHold();
  render();
}

function attachEvents() {
  elements.startCameraButton.addEventListener("click", startCamera);
  elements.calibrationButton.addEventListener("click", () => elements.calibrationDialog.showModal());
  elements.collectDownButton.addEventListener("click", () => collectCalibration("down"));
  elements.collectUpButton.addEventListener("click", () => collectCalibration("up"));
  elements.resetCalibrationButton.addEventListener("click", () => {
    resetCalibration();
    state.calibrationProfile = null;
    estimator.reset();
    state.precisionByFinger = {};
    elements.downStep.classList.remove("is-done");
    elements.upStep.classList.remove("is-done");
    elements.calibrationStatus.textContent = "저장된 캘리브레이션을 지웠습니다.";
    setCameraStatus("캘리브레이션을 다시 진행하세요.");
  });

  elements.advancedToggle.addEventListener("change", () => {
    state.includeAdvanced = elements.advancedToggle.checked && state.instrumentId === "clariiMini";
    state.selectedNoteId = "C";
    resetHold();
    render();
  });

  elements.prevNoteButton.addEventListener("click", () => moveNote(-1));
  elements.nextNoteButton.addEventListener("click", () => moveNote(1));

  elements.swapHandsButton.addEventListener("click", () => {
    state.swapHands = !state.swapHands;
    estimator.reset();
    elements.swapHandsButton.textContent = state.swapHands ? "좌우 라벨 원래대로" : "좌우 라벨 바꾸기";
    setCameraStatus(state.swapHands ? "좌우 손 라벨을 바꿔 판정합니다." : "MediaPipe 기본 좌우 라벨로 판정합니다.");
  });

  document.querySelectorAll("[data-instrument]").forEach((button) => {
    button.addEventListener("click", () => selectInstrument(button.dataset.instrument));
  });

  window.addEventListener("resize", () => {
    resizeCanvas();
    drawOverlay();
  });
}

function init() {
  const validation = validateFingeringData();
  if (!validation.ok) {
    console.error("운지 데이터 검증 실패", validation.errors);
  }

  if (calibrationReady(state.calibrationProfile)) {
    elements.downStep.classList.add("is-done");
    elements.upStep.classList.add("is-done");
    elements.calibrationStatus.textContent = "저장된 캘리브레이션을 불러왔습니다.";
  }

  attachEvents();
  render();
}

init();
