import { DETECTABLE_SEVEN, FINGER_LABELS_KO, MODE_LABELS, fingerToKeyLabel } from "./instruments.js";

const COMPACT_FINGER_LABELS = {
  L1: "왼 검지",
  L2: "왼 중지",
  L3: "왼 약지",
  R1: "오른 검지",
  R2: "오른 중지",
  R3: "오른 약지",
  R4: "오른 새끼",
};

export function renderFingerStrip(container, instrument, currentState = {}, precisionByFinger = {}) {
  container.replaceChildren();
  for (const fingerId of DETECTABLE_SEVEN) {
    const chip = document.createElement("div");
    chip.className = "finger-chip";
    const value = currentState[fingerId];
    const precision = precisionByFinger[fingerId];
    chip.dataset.state = value === 1 ? "1" : value === 0 ? "0" : "hold";
    chip.dataset.precision = precision?.status || "hold";
    chip.title = precision?.message || FINGER_LABELS_KO[fingerId];

    const label = document.createElement("strong");
    label.title = FINGER_LABELS_KO[fingerId];
    label.textContent = `${COMPACT_FINGER_LABELS[fingerId]} · ${fingerToKeyLabel(instrument, fingerId)}`;
    const state = document.createElement("span");
    const stateText = value === 1 ? "누름" : value === 0 ? "뗌" : "보류";
    state.textContent = precision?.status === "warn" ? `${stateText} · ${precision.short}` : stateText;

    chip.append(label, state);
    container.append(chip);
  }
}

export function renderPrecisionPanel(container, instrument, currentState = {}, precisionByFinger = {}, diff = null) {
  container.replaceChildren();
  for (const fingerId of DETECTABLE_SEVEN) {
    const item = document.createElement("div");
    item.className = "precision-item";
    const precision = precisionByFinger[fingerId];
    const fingerDiff = diff?.byFinger?.[fingerId];
    const state = currentState[fingerId];
    let tone = precision?.tone || "hold";
    let stateLabel = precision?.short || "인식 대기";
    let detail = precision?.message || "랜드마크 인식 대기";

    if (fingerDiff?.status === "press") {
      tone = "bad";
      stateLabel = "누르기";
      detail = "목표 운지보다 떠 있음";
    } else if (fingerDiff?.status === "lift") {
      tone = "bad";
      stateLabel = "떼기";
      detail = "목표 운지보다 눌려 있음";
    } else if (fingerDiff?.status === "hold" || state === null || state === undefined) {
      tone = "hold";
      stateLabel = "대기";
      detail = "손가락 인식 대기";
    }

    item.dataset.tone = tone;

    const head = document.createElement("div");
    head.className = "precision-head";

    const label = document.createElement("strong");
    label.textContent = `${COMPACT_FINGER_LABELS[fingerId]} · ${fingerToKeyLabel(instrument, fingerId)}`;
    label.title = FINGER_LABELS_KO[fingerId];

    const badge = document.createElement("span");
    badge.textContent = stateLabel;

    const message = document.createElement("p");
    message.textContent = detail;

    const meter = document.createElement("i");
    meter.setAttribute("aria-hidden", "true");
    meter.style.width = `${Math.round((precision?.stability || 0) * 100)}%`;

    head.append(label, badge);
    item.append(head, message, meter);
    container.append(item);
  }
}

export function renderNoteRibbon(container, notes, selectedNoteId, onSelect) {
  container.replaceChildren();
  for (const note of notes) {
    const button = document.createElement("button");
    button.className = `note-button ${note.id === selectedNoteId ? "is-active" : ""}`;
    button.type = "button";
    button.dataset.noteId = note.id;

    const title = document.createElement("strong");
    title.textContent = note.solfege;
    const sub = document.createElement("span");
    sub.textContent = note.deviceName;
    button.append(title, sub);
    button.addEventListener("click", () => onSelect(note.id));
    container.append(button);
  }
}

export function renderModeSelect(select, instrument, selectedMode, onChange) {
  select.replaceChildren();
  for (const mode of instrument.modes) {
    const option = document.createElement("option");
    option.value = mode;
    option.textContent = MODE_LABELS[mode] || mode;
    select.append(option);
  }
  select.value = selectedMode;
  select.onchange = () => onChange(select.value);
}

export function updateInstrumentButtons(instrumentId) {
  document.querySelectorAll("[data-instrument]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.instrument === instrumentId);
  });
}

export function updateSourcePreview(instrument) {
  const image = document.getElementById("sourceChartImage");
  const link = document.getElementById("sourcePdfLink");
  const caption = document.getElementById("sourceCaption");
  image.src = instrument.chartSvg;
  link.href = instrument.chartPdf;
  caption.textContent = instrument.sourceCaption;
}

export function updateFeedback(feedbackBand, stateEl, textEl, feedback, progressRatio) {
  feedbackBand.dataset.kind = feedback.kind;
  stateEl.textContent = feedback.state;
  textEl.textContent = feedback.text;
  document.getElementById("holdMeter").style.width = `${Math.max(0, Math.min(1, progressRatio)) * 100}%`;
}

export function updateNoteSummary(instrument, note, modeLabel) {
  document.getElementById("instrumentLabel").textContent =
    instrument.id === "proC20" ? `${instrument.name} · ${modeLabel}` : instrument.name;
  document.getElementById("noteTitle").textContent = `${note.solfege} ${note.deviceName}`;
  document.getElementById("noteHint").textContent = note.comment || "선택한 음의 표준 운지를 따라 하세요.";
}

export function setCameraStatus(text) {
  document.getElementById("cameraStatus").textContent = text;
}
