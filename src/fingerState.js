import { DETECTABLE_SEVEN } from "./instruments.js";

const FINGER_LANDMARKS = {
  index: { mcp: 5, pip: 6, dip: 7, tip: 8 },
  middle: { mcp: 9, pip: 10, dip: 11, tip: 12 },
  ring: { mcp: 13, pip: 14, dip: 15, tip: 16 },
  pinky: { mcp: 17, pip: 18, dip: 19, tip: 20 },
};

const TEMPORAL_ALPHA = 0.62;
const OCCLUSION_HOLD_MS = 420;

const HAND_TO_FINGERS = {
  Left: [
    ["index", "L1"],
    ["middle", "L2"],
    ["ring", "L3"],
  ],
  Right: [
    ["index", "R1"],
    ["middle", "R2"],
    ["ring", "R3"],
    ["pinky", "R4"],
  ],
};

const swappedHand = (name) => (name === "Left" ? "Right" : name === "Right" ? "Left" : name);

function sub(a, b) {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
    z: (a.z || 0) - (b.z || 0),
  };
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function magnitude(a) {
  return Math.hypot(a.x, a.y, a.z);
}

function distance(a, b) {
  return magnitude(sub(a, b));
}

function angleBetween(a, b) {
  const denom = Math.max(0.000001, magnitude(a) * magnitude(b));
  const cosine = Math.min(1, Math.max(-1, dot(a, b) / denom));
  return Math.acos(cosine);
}

function computeHandScale(landmarks) {
  const palmWidth = distance(landmarks[5], landmarks[17]);
  const wristToMiddle = distance(landmarks[0], landmarks[9]);
  return Math.max(0.0001, (palmWidth + wristToMiddle) / 2);
}

export function computeFingerFeature(landmarks, fingerName) {
  const { mcp, pip, dip, tip } = FINGER_LANDMARKS[fingerName];
  const scale = computeHandScale(landmarks);
  const pipAngle = angleBetween(sub(landmarks[mcp], landmarks[pip]), sub(landmarks[tip], landmarks[pip]));
  const dipAngle = angleBetween(sub(landmarks[pip], landmarks[dip]), sub(landmarks[tip], landmarks[dip]));
  const bend = 1 - pipAngle / Math.PI;
  const tipToMcp = distance(landmarks[tip], landmarks[mcp]) / scale;
  const proximity = 1 - Math.min(2, tipToMcp) / 2;
  const value = bend * 0.72 + proximity * 0.28;

  return {
    value,
    bend,
    proximity,
    pipAngleDeg: (pipAngle * 180) / Math.PI,
    dipAngleDeg: (dipAngle * 180) / Math.PI,
    tipToMcp,
    confidence: Math.max(0, Math.min(1, Math.abs(value))),
  };
}

export function extractRawFeatures(results, options = {}) {
  const raw = Object.fromEntries(DETECTABLE_SEVEN.map((id) => [id, null]));
  const hands = [];

  const landmarksList = results?.landmarks || [];
  const handednesses = results?.handednesses || [];
  for (let index = 0; index < landmarksList.length; index += 1) {
    const handedness = handednesses[index]?.[0];
    const originalHandName = handedness?.categoryName || handedness?.displayName || "Unknown";
    const logicalHandName = options.swapHands ? swappedHand(originalHandName) : originalHandName;
    const fingerPairs = HAND_TO_FINGERS[logicalHandName] || [];
    const landmarks = landmarksList[index];
    const score = handedness?.score ?? 0.8;

    hands.push({
      index,
      originalHandName,
      logicalHandName,
      score,
      landmarks,
    });

    for (const [fingerName, fingerId] of fingerPairs) {
      raw[fingerId] = {
        ...computeFingerFeature(landmarks, fingerName),
        hand: logicalHandName,
        score,
      };
    }
  }

  return { raw, hands };
}

function classifyFeature(feature, calibration, previous) {
  if (!feature || !calibration) {
    return null;
  }

  const margin = calibration.margin ?? 0.035;
  const value = feature.value;
  const threshold = calibration.threshold;

  if (calibration.downIsHigher) {
    if (previous === 1) {
      return value >= threshold - margin ? 1 : 0;
    }
    if (previous === 0) {
      return value >= threshold + margin ? 1 : 0;
    }
    return value >= threshold ? 1 : 0;
  }

  if (previous === 1) {
    return value <= threshold + margin ? 1 : 0;
  }
  if (previous === 0) {
    return value <= threshold - margin ? 1 : 0;
  }
  return value <= threshold ? 1 : 0;
}

function majority(history) {
  const votes = history.filter((value) => value === 0 || value === 1);
  if (!votes.length) {
    return null;
  }
  const pressed = votes.reduce((sum, value) => sum + value, 0);
  return pressed >= Math.ceil(votes.length / 2) ? 1 : 0;
}

function historyStability(history, smoothed) {
  const votes = history.filter((value) => value === 0 || value === 1);
  if (!votes.length || smoothed === null || smoothed === undefined) {
    return 0;
  }
  const same = votes.filter((value) => value === smoothed).length;
  return same / votes.length;
}

function smoothFeature(previous, feature) {
  if (!previous) {
    return {
      ...feature,
      rawValue: feature.value,
      rawBend: feature.bend,
      rawProximity: feature.proximity,
    };
  }

  const blend = (key) => previous[key] * (1 - TEMPORAL_ALPHA) + feature[key] * TEMPORAL_ALPHA;
  return {
    ...feature,
    rawValue: feature.value,
    rawBend: feature.bend,
    rawProximity: feature.proximity,
    value: blend("value"),
    bend: blend("bend"),
    proximity: blend("proximity"),
    pipAngleDeg: blend("pipAngleDeg"),
    dipAngleDeg: blend("dipAngleDeg"),
    tipToMcp: blend("tipToMcp"),
  };
}

function buildPrecision(fingerId, feature, calibration, state, metadata) {
  if (!calibration) {
    return {
      status: "hold",
      tone: "hold",
      short: "캘리브레이션",
      message: "캘리브레이션 필요",
      stability: 0,
    };
  }

  if (metadata.predicted) {
    return {
      status: "warn",
      tone: "warn",
      short: "가림 예측",
      message: "손가락이 잠깐 가려져 직전 자세로 보정 중",
      stability: metadata.stability,
    };
  }

  if (!feature || state === null || state === undefined) {
    return {
      status: "hold",
      tone: "hold",
      short: "인식 대기",
      message: "랜드마크 인식 대기",
      stability: metadata.stability,
    };
  }

  const margin = calibration.margin ?? 0.035;
  const boundaryDistance = Math.abs(feature.value - calibration.threshold);
  if (boundaryDistance < margin * 1.45) {
    return {
      status: "warn",
      tone: "warn",
      short: "경계값",
      message: "누름/뗌 경계에 가까움",
      stability: metadata.stability,
      value: feature.value,
    };
  }

  if (state === 1 && feature.pipAngleDeg > 156 && feature.dipAngleDeg > 162) {
    return {
      status: "warn",
      tone: "warn",
      short: "각도",
      message: "누른 손가락 각도가 다소 펴짐",
      stability: metadata.stability,
      value: feature.value,
    };
  }

  if (metadata.stability > 0 && metadata.stability < 0.72) {
    return {
      status: "warn",
      tone: "warn",
      short: "흔들림",
      message: "최근 프레임 판정이 흔들림",
      stability: metadata.stability,
      value: feature.value,
    };
  }

  return {
    status: "ok",
    tone: "ok",
    short: "안정",
    message: "안정적으로 인식됨",
    stability: metadata.stability,
    value: feature.value,
  };
}

export class FingerStateEstimator {
  constructor() {
    this.history = new Map(DETECTABLE_SEVEN.map((fingerId) => [fingerId, []]));
    this.previous = Object.fromEntries(DETECTABLE_SEVEN.map((fingerId) => [fingerId, null]));
    this.smoothedFeatures = Object.fromEntries(DETECTABLE_SEVEN.map((fingerId) => [fingerId, null]));
    this.lastSeenAt = Object.fromEntries(DETECTABLE_SEVEN.map((fingerId) => [fingerId, 0]));
    this.windowSize = 5;
  }

  reset() {
    for (const fingerId of DETECTABLE_SEVEN) {
      this.history.set(fingerId, []);
      this.previous[fingerId] = null;
      this.smoothedFeatures[fingerId] = null;
      this.lastSeenAt[fingerId] = 0;
    }
  }

  update(results, calibrationProfile, options = {}) {
    const { raw, hands } = extractRawFeatures(results, options);
    const state = {};
    const confidence = {};
    const precision = {};
    const temporal = {};
    let visibleCount = 0;
    const now = options.now ?? performance.now();

    for (const fingerId of DETECTABLE_SEVEN) {
      const calibration = calibrationProfile?.fingers?.[fingerId];
      let feature = null;
      let predicted = false;
      const observed = raw[fingerId];

      if (observed) {
        feature = smoothFeature(this.smoothedFeatures[fingerId], observed);
        this.smoothedFeatures[fingerId] = feature;
        this.lastSeenAt[fingerId] = now;
      } else if (
        this.previous[fingerId] !== null &&
        now - this.lastSeenAt[fingerId] <= OCCLUSION_HOLD_MS
      ) {
        predicted = true;
      } else {
        this.smoothedFeatures[fingerId] = null;
      }

      const classified = predicted
        ? this.previous[fingerId]
        : classifyFeature(feature, calibration, this.previous[fingerId]);
      const history = this.history.get(fingerId);
      history.push(classified);
      while (history.length > this.windowSize) {
        history.shift();
      }
      const smoothed = majority(history);
      const stability = historyStability(history, smoothed);
      state[fingerId] = smoothed;
      this.previous[fingerId] = smoothed;
      confidence[fingerId] = observed?.score ?? (predicted ? 0.35 : 0);
      temporal[fingerId] = {
        predicted,
        stability,
        ageMs: observed ? 0 : Math.max(0, now - this.lastSeenAt[fingerId]),
      };
      precision[fingerId] = buildPrecision(fingerId, feature, calibration, smoothed, temporal[fingerId]);
      raw[fingerId] = feature
        ? {
            ...feature,
            hand: observed.hand,
            score: observed.score,
            predicted: false,
          }
        : observed;
      if (observed) {
        visibleCount += 1;
      }
    }

    return {
      state,
      raw,
      hands,
      confidence,
      precision,
      temporal,
      overallConfidence: visibleCount / DETECTABLE_SEVEN.length,
    };
  }
}
