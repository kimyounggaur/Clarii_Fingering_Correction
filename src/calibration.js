import { DETECTABLE_SEVEN, FINGER_LABELS_KO } from "./instruments.js";

const STORAGE_KEY = "clarii-fingering-coach-calibration-v1";
const MIN_SAMPLES = 10;

const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function loadCalibration() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export function saveCalibration(profile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export function resetCalibration() {
  localStorage.removeItem(STORAGE_KEY);
}

export function createEmptyCalibrationSession() {
  return {
    down: Object.fromEntries(DETECTABLE_SEVEN.map((fingerId) => [fingerId, []])),
    up: Object.fromEntries(DETECTABLE_SEVEN.map((fingerId) => [fingerId, []])),
  };
}

export function addCalibrationSample(session, kind, rawFeatures) {
  for (const fingerId of DETECTABLE_SEVEN) {
    const feature = rawFeatures?.[fingerId];
    if (feature && Number.isFinite(feature.value)) {
      session[kind][fingerId].push(feature.value);
    }
  }
}

export function summarizeCollection(session, kind) {
  const missing = DETECTABLE_SEVEN.filter((fingerId) => session[kind][fingerId].length < MIN_SAMPLES);
  if (missing.length) {
    return {
      ok: false,
      message: `${missing.map((id) => FINGER_LABELS_KO[id]).join(", ")} 샘플이 부족합니다. 손 전체를 화면에 넣고 다시 수집하세요.`,
    };
  }
  return { ok: true, message: `${kind === "down" ? "내림" : "들기"} 자세 수집 완료` };
}

export function buildCalibrationProfile(session) {
  const fingers = {};
  const missing = [];

  for (const fingerId of DETECTABLE_SEVEN) {
    const downValues = session.down[fingerId];
    const upValues = session.up[fingerId];
    if (downValues.length < MIN_SAMPLES || upValues.length < MIN_SAMPLES) {
      missing.push(FINGER_LABELS_KO[fingerId]);
      continue;
    }

    const down = average(downValues);
    const up = average(upValues);
    const gap = Math.abs(down - up);
    fingers[fingerId] = {
      down,
      up,
      threshold: (down + up) / 2,
      downIsHigher: down > up,
      margin: Math.max(0.018, Math.min(0.08, gap * 0.18)),
      samples: {
        down: downValues.length,
        up: upValues.length,
      },
    };
  }

  if (missing.length) {
    return {
      ok: false,
      message: `${missing.join(", ")} 기준값이 부족합니다.`,
      profile: null,
    };
  }

  const profile = {
    createdAt: new Date().toISOString(),
    fingers,
  };

  return {
    ok: true,
    message: "캘리브레이션 저장 완료",
    profile,
  };
}

export function calibrationReady(profile) {
  return DETECTABLE_SEVEN.every((fingerId) => profile?.fingers?.[fingerId]);
}
