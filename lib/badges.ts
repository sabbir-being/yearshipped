import type { PersonaId } from "./wrap";

// Vector badges, as SVG path data in a 200x200 box. The same strings draw the
// DOM <svg> and the canvas (through Path2D), so the two always match.

export const HEX = "M100 8 L179.7 54 L179.7 146 L100 192 L20.3 146 L20.3 54 Z";

type Badge = {
  from: string;
  to: string;
  strokes: string[]; // white, round caps
  fills?: string[]; // solid white
};

export const BADGES: Record<PersonaId, Badge> = {
  gatekeeper: {
    from: "#7C5CFF",
    to: "#3A1FB8",
    strokes: [
      "M100 48 L140 62 V98 C140 124 122 142 100 152 C78 142 60 124 60 98 V62 Z",
      "M82 100 L96 114 L120 88",
    ],
  },
  weekend: {
    from: "#FFB547",
    to: "#E2572B",
    strokes: [
      "M122 100 A22 22 0 1 1 78 100 A22 22 0 1 1 122 100 Z",
      "M134 100 L148 100", "M124 124 L133.9 133.9", "M100 134 L100 148", "M76 124 L66.1 133.9",
      "M66 100 L52 100", "M76 76 L66.1 66.1", "M100 66 L100 52", "M124 76 L133.9 66.1",
    ],
  },
  marathoner: {
    from: "#FF6B4A",
    to: "#B3132B",
    strokes: [
      "M100 50 C112 70 132 82 132 110 C132 132 118 150 100 150 C82 150 68 132 68 110 C68 92 80 84 86 70 C92 84 96 90 104 92 C106 78 104 64 100 50 Z",
    ],
  },
  polyglot: {
    from: "#3BC9F5",
    to: "#1554C4",
    strokes: [
      "M84 56 C70 56 70 64 70 76 V90 C70 96 66 100 58 100 C66 100 70 104 70 110 V124 C70 136 70 144 84 144",
      "M116 56 C130 56 130 64 130 76 V90 C130 96 134 100 142 100 C134 100 130 104 130 110 V124 C130 136 130 144 116 144",
    ],
  },
  sprinter: {
    from: "#F5E04B",
    to: "#D98A0B",
    strokes: [],
    fills: ["M110 44 L68 110 H97 L88 156 L132 88 H103 Z"],
  },
  collaborator: {
    from: "#4ADE80",
    to: "#0F7A45",
    strokes: [
      "M88 60 A12 12 0 1 1 64 60 A12 12 0 1 1 88 60 Z",
      "M88 140 A12 12 0 1 1 64 140 A12 12 0 1 1 88 140 Z",
      "M140 112 A12 12 0 1 1 116 112 A12 12 0 1 1 140 112 Z",
      "M76 72 V128",
      "M76 72 C76 100 96 112 116 112",
    ],
  },
  daily: {
    from: "#2DD4BF",
    to: "#0B6E7A",
    strokes: [
      "M62 66 H138 V146 H62 Z",
      "M62 90 H138",
      "M82 54 V74",
      "M118 54 V74",
      "M84 118 L96 130 L118 106",
    ],
  },
  quiet: {
    from: "#8B9BB8",
    to: "#2B3550",
    strokes: [],
    fills: ["M120 56 A48 48 0 1 0 144 120 A38 38 0 0 1 120 56 Z"],
  },
  steady: {
    from: "#B8F25C",
    to: "#3E8A12",
    strokes: ["M54 144 H84 V118 H112 V92 H142 V62", "M124 62 H142 V80"],
  },
};

// The brand mark: three rising bars in a rounded square, 64x64 box.
export const MARK = {
  box: "M14 0 H50 A14 14 0 0 1 64 14 V50 A14 14 0 0 1 50 64 H14 A14 14 0 0 1 0 50 V14 A14 14 0 0 1 14 0 Z",
  bars: ["M17 46 V38", "M32 46 V28", "M47 46 V18"],
};
