import { DETECTABLE_SEVEN, FINGER_LABELS_KO, fingerToKeyLabel } from "./instruments.js";

const LEFT_HAND = new Set(["L1", "L2", "L3"]);

function stateClass(status) {
  if (status === "ok") return "state-ok";
  if (status === "press" || status === "lift") return "state-bad";
  if (status === "warn") return "state-warn";
  return "state-hold";
}

export function renderFingeringDiagram(container, { instrument, note, diff }) {
  container.replaceChildren();

  const wrapper = document.createElement("div");
  wrapper.className = "fingering-diagram";

  const body = document.createElement("div");
  body.className = `instrument-body ${instrument.theme === "pro" ? "pro" : "mini"}`;

  const mouthpiece = document.createElement("div");
  mouthpiece.className = "mouthpiece";
  body.append(mouthpiece);

  const stack = document.createElement("div");
  stack.className = "key-stack";

  for (const fingerId of DETECTABLE_SEVEN) {
    if (fingerId === "R1") {
      const divider = document.createElement("div");
      divider.className = "hand-divider";
      divider.setAttribute("aria-hidden", "true");
      stack.append(divider);
    }

    const row = document.createElement("div");
    row.className = "key-row";

    const label = document.createElement("span");
    label.className = "key-label";
    label.textContent = fingerToKeyLabel(instrument, fingerId);

    const dot = document.createElement("span");
    const targetPressed = note.fingers[fingerId] === 1;
    const status = diff?.byFinger?.[fingerId]?.status || "hold";
    dot.className = `key-dot ${targetPressed ? "is-target-pressed" : ""} ${stateClass(status)}`;
    dot.title = `${FINGER_LABELS_KO[fingerId]} ${targetPressed ? "누름" : "뗌"}`;
    dot.setAttribute("aria-label", `${FINGER_LABELS_KO[fingerId]} ${targetPressed ? "누름" : "뗌"}`);

    const name = document.createElement("span");
    name.className = "key-name";
    name.textContent = LEFT_HAND.has(fingerId) ? "왼손" : "오른손";

    row.append(label, dot, name);
    stack.append(row);
  }

  const ring = document.createElement("div");
  ring.className = "ring-light";
  ring.setAttribute("aria-hidden", "true");

  body.append(stack, ring);

  const caption = document.createElement("p");
  caption.className = "diagram-caption";
  caption.textContent = "● 표준 누름 · ○ 표준 뗌 · 바깥 링은 현재 손 상태";

  wrapper.append(body, caption);
  container.append(wrapper);
}
