import { DETECTABLE_SEVEN } from "./instruments.js";

const vectorToFingers = (vector) =>
  Object.fromEntries(DETECTABLE_SEVEN.map((fingerId, index) => [fingerId, vector[index]]));

const base = (id, solfege, deviceName, vector, comment) => ({
  id,
  solfege,
  deviceName,
  layer: deviceName.endsWith("4") ? 1 : 0,
  fingers: vectorToFingers(vector),
  vector,
  confidence: 1,
  comment,
});

export const MINI_NATURAL_NOTES = [
  base("C", "도", "C3", [1, 1, 1, 1, 1, 1, 1], "일곱 키를 전부 누릅니다."),
  base("D", "레", "D3", [1, 1, 1, 1, 1, 1, 0], "도에서 오른손 새끼(K7)만 뗍니다."),
  base("E", "미", "E3", [1, 1, 1, 1, 1, 0, 0], "레에서 오른손 약지(K6)를 뗍니다."),
  base("F", "파", "F3", [1, 1, 1, 1, 0, 0, 0], "미에서 오른손 중지(K5)를 뗍니다."),
  base("G", "솔", "G3", [1, 1, 1, 0, 0, 0, 0], "오른손을 모두 떼고 왼손 세 손가락만 누릅니다."),
  base("A", "라", "A3", [1, 1, 0, 0, 0, 0, 0], "솔에서 왼손 약지(K3)를 뗍니다."),
  base("B", "시", "B3", [1, 0, 0, 0, 0, 0, 0], "왼손 검지(K1) 하나만 누릅니다."),
  base("C4", "높은 도", "C4", [0, 1, 0, 0, 0, 0, 0], "왼손 중지(K2) 하나만 누릅니다."),
];

export const MINI_CROSS_NOTES = [
  {
    ...base("F_SHARP", "파# / 솔b", "F#3", [1, 1, 1, 0, 1, 0, 0], "파에서 오른손 검지를 떼고 오른손 중지를 누릅니다."),
    advanced: true,
  },
  {
    ...base("G_SHARP", "솔# / 라b", "G#3", [1, 1, 0, 1, 0, 0, 0], "라 운지에 오른손 검지를 더 누릅니다."),
    advanced: true,
  },
  {
    ...base("B_FLAT", "라# / 시b", "Bb3", [1, 0, 1, 0, 0, 0, 0], "왼손 검지와 왼손 약지를 누릅니다."),
    variants: [[1, 0, 0, 1, 0, 0, 0]],
    advanced: true,
  },
  {
    ...base("C_SHARP4", "높은 도# / 레b", "C#4", [0, 0, 0, 0, 0, 0, 0], "앞면 키를 전부 뗍니다. 이 음을 선택했을 때만 정답으로 인정합니다."),
    advanced: true,
    neutralWhenUnselected: true,
  },
];

const PRO_SOURCE = {
  robkooSax: { manualPage: 61, pdfPage: 34, heading: "ROBKOO Sax Fingering / EWI Fingering" },
  ewi: { manualPage: 61, pdfPage: 34, heading: "ROBKOO Sax Fingering / EWI Fingering" },
  saxophone: { manualPage: 63, pdfPage: 35, heading: "Saxophone Fingering" },
};

const pro = (mode, id, solfege, deviceName, vector, rowLabel = deviceName) => ({
  id,
  mode,
  solfege,
  deviceName,
  layer: deviceName.endsWith("4") ? 1 : 0,
  fingers: vectorToFingers(vector),
  fingersMain: vectorToFingers(vector),
  vector,
  sideKeys: [],
  status: "complete",
  comment: "PRO C20 주음 키 N1-N7 기준으로 채점합니다.",
  source: { ...PRO_SOURCE[mode], rowLabel },
});

const PRO_NATURAL_VECTORS = [
  ["C", "도", "C3", [1, 1, 1, 1, 1, 1, 1]],
  ["D", "레", "D3", [1, 1, 1, 1, 1, 1, 0]],
  ["E", "미", "E3", [1, 1, 1, 1, 1, 0, 0]],
  ["F", "파", "F3", [1, 1, 1, 1, 0, 0, 0]],
  ["G", "솔", "G3", [1, 1, 1, 0, 0, 0, 0]],
  ["A", "라", "A3", [1, 1, 0, 0, 0, 0, 0]],
  ["B", "시", "B3", [1, 0, 0, 0, 0, 0, 0]],
  ["C4", "높은 도", "C4", [0, 1, 0, 0, 0, 0, 0]],
];

export const PRO_C20_NOTES = {
  robkooSax: PRO_NATURAL_VECTORS.map(([id, solfege, deviceName, vector]) =>
    pro("robkooSax", id, solfege, deviceName, vector),
  ),
  ewi: PRO_NATURAL_VECTORS.map(([id, solfege, deviceName, vector]) =>
    pro("ewi", id, solfege, deviceName, vector),
  ),
  saxophone: PRO_NATURAL_VECTORS.map(([id, solfege, deviceName, vector]) =>
    pro("saxophone", id, solfege, deviceName, vector),
  ),
};

export function getAvailableNotes(instrumentId, mode, includeAdvanced = false) {
  if (instrumentId === "proC20") {
    return PRO_C20_NOTES[mode] || PRO_C20_NOTES.robkooSax;
  }

  return includeAdvanced
    ? [...MINI_NATURAL_NOTES, ...MINI_CROSS_NOTES]
    : MINI_NATURAL_NOTES;
}

export function getNote(instrumentId, mode, noteId, includeAdvanced = false) {
  const notes = getAvailableNotes(instrumentId, mode, includeAdvanced);
  return notes.find((note) => note.id === noteId) || notes[0];
}

export function getSevenVector(note) {
  return DETECTABLE_SEVEN.map((fingerId) => note.fingers[fingerId]);
}

export function validateFingeringData() {
  const errors = [];
  const collections = [
    ["clariiMini", "saxophone", [...MINI_NATURAL_NOTES, ...MINI_CROSS_NOTES]],
    ...Object.entries(PRO_C20_NOTES).map(([mode, notes]) => ["proC20", mode, notes]),
  ];

  for (const [instrumentId, mode, notes] of collections) {
    for (const note of notes) {
      const vector = getSevenVector(note);
      if (vector.length !== 7 || vector.some((value) => value !== 0 && value !== 1)) {
        errors.push(`${instrumentId}/${mode}/${note.id}: invalid 7-vector`);
      }
      if (instrumentId === "proC20" && !note.source) {
        errors.push(`${instrumentId}/${mode}/${note.id}: missing source`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
