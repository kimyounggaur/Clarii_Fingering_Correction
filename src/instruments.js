export const DETECTABLE_SEVEN = ["L1", "L2", "L3", "R1", "R2", "R3", "R4"];

export const FINGER_LABELS_KO = {
  L1: "왼손 검지",
  L2: "왼손 중지",
  L3: "왼손 약지",
  R1: "오른손 검지",
  R2: "오른손 중지",
  R3: "오른손 약지",
  R4: "오른손 새끼",
};

export const SHORT_FINGER_LABELS = {
  L1: "L1",
  L2: "L2",
  L3: "L3",
  R1: "R1",
  R2: "R2",
  R3: "R3",
  R4: "R4",
};

export const MODE_LABELS = {
  saxophone: "Saxophone",
  robkooSax: "ROBKOO Sax",
  ewi: "EWI",
};

export const INSTRUMENTS = {
  clariiMini: {
    id: "clariiMini",
    name: "클라리미니",
    shortName: "Mini",
    deviceLowDo: "C3",
    theme: "mini",
    fingerToKey: {
      L1: "K1",
      L2: "K2",
      L3: "K3",
      R1: "K4",
      R2: "K5",
      R3: "K6",
      R4: "K7",
    },
    modes: ["saxophone"],
    defaultMode: "saxophone",
    chartSvg: "assets/charts/clarii-mini-fingering-chart.svg",
    chartPdf: "assets/charts/clarii-mini-fingering-chart.pdf",
    sourceCaption: "02 Source 클라리미니 운지표: PDF p.25-26 / 책 p.43-45",
  },
  proC20: {
    id: "proC20",
    name: "클라리미니 PRO C20",
    shortName: "PRO C20",
    deviceLowDo: "C3",
    theme: "pro",
    fingerToKey: {
      L1: "N1",
      L2: "N2",
      L3: "N3",
      R1: "N4",
      R2: "N5",
      R3: "N6",
      R4: "N7",
    },
    modes: ["robkooSax", "ewi", "saxophone"],
    defaultMode: "robkooSax",
    chartSvg: "assets/charts/clarii-pro-c20-fingering-chart.svg",
    chartPdf: "assets/charts/clarii-pro-c20-fingering-chart.pdf",
    sourceCaption: "02 Source PRO C20 Appendix Fingering Charts: PDF p.34-37 / 책 p.61-68",
  },
};

export function getInstrument(id) {
  return INSTRUMENTS[id] || INSTRUMENTS.clariiMini;
}

export function fingerToKeyLabel(instrument, fingerId) {
  return instrument.fingerToKey[fingerId] || fingerId;
}
