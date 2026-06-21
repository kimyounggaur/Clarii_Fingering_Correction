import { DETECTABLE_SEVEN, FINGER_LABELS_KO } from "./instruments.js";

const PRIORITY = ["L1", "R1", "L2", "R2", "L3", "R3", "R4"];

function chooseBestTarget(note, currentState) {
  const vectors = [note.vector, ...(note.variants || [])];
  let best = vectors[0];
  let bestScore = Number.POSITIVE_INFINITY;

  for (const vector of vectors) {
    let score = 0;
    for (let index = 0; index < DETECTABLE_SEVEN.length; index += 1) {
      const fingerId = DETECTABLE_SEVEN[index];
      const current = currentState?.[fingerId];
      if (current === null || current === undefined) {
        score += 0.35;
      } else if (current !== vector[index]) {
        score += 1;
      }
    }
    if (score < bestScore) {
      bestScore = score;
      best = vector;
    }
  }

  return best;
}

export function diffFingers(note, currentState) {
  const targetVector = chooseBestTarget(note, currentState);
  const result = {};
  let okCount = 0;
  let holdCount = 0;
  let wrongCount = 0;

  for (let index = 0; index < DETECTABLE_SEVEN.length; index += 1) {
    const fingerId = DETECTABLE_SEVEN[index];
    const target = targetVector[index];
    const current = currentState?.[fingerId];

    if (current === null || current === undefined) {
      result[fingerId] = { status: "hold", target, current };
      holdCount += 1;
    } else if (current === target) {
      result[fingerId] = { status: "ok", target, current };
      okCount += 1;
    } else {
      const action = target === 1 ? "press" : "lift";
      result[fingerId] = { status: action, target, current };
      wrongCount += 1;
    }
  }

  return {
    byFinger: result,
    targetVector,
    okCount,
    holdCount,
    wrongCount,
    allOk: okCount === DETECTABLE_SEVEN.length && wrongCount === 0 && holdCount === 0,
  };
}

export function buildFeedback(diff, precisionByFinger = {}) {
  if (diff.allOk) {
    const warning = PRIORITY.find((fingerId) => precisionByFinger[fingerId]?.status === "warn");
    if (warning) {
      return {
        kind: "warn",
        state: "미세교정",
        text: `${FINGER_LABELS_KO[warning]}: ${precisionByFinger[warning].message}`,
      };
    }

    return {
      kind: "ok",
      state: "정답",
      text: "정확해요. 자세를 유지하세요.",
    };
  }

  if (diff.holdCount >= 4) {
    return {
      kind: "hold",
      state: "보류",
      text: "손 전체가 화면에 잘 보이게 해주세요.",
    };
  }

  const wrong = PRIORITY.filter((fingerId) => {
    const status = diff.byFinger[fingerId]?.status;
    return status === "press" || status === "lift";
  }).slice(0, 2);

  if (!wrong.length) {
    return {
      kind: "hold",
      state: "확인",
      text: "조금만 더 선명하게 손가락 끝을 보여주세요.",
    };
  }

  const phrases = wrong.map((fingerId) => {
    const label = FINGER_LABELS_KO[fingerId];
    const status = diff.byFinger[fingerId].status;
    return status === "press" ? `${label}를 누르세요` : `${label}를 떼세요`;
  });

  return {
    kind: "bad",
    state: "교정",
    text: phrases.join(", "),
  };
}
