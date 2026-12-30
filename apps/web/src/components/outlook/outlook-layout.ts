import type { OutlookMarks, ReferenceMonth } from '@dape/core';

/** The size of a drawing. Everything that depends on the size of the letters is multiplied by `scale`. */
export interface Frame {
  width: number;
  height: number;
  /** The floor before the first step, on the left; the last step goes to the right edge. */
  start: number;
  /** Lowest step; the names of the months go below it. */
  base: number;
  top: number;
  /** When a mark has to go above the highest steps. */
  topWithMarks: number;
  scale: number;
  /** Over each step, for its amount; zero when the drawing has none. */
  amountRoom: number;
  /** Highest baseline each mark would like. */
  lanes: { runsOut: number; lowest: number; recovers: number };
}

export const PHONE: Frame = { width: 390, height: 330, start: 15, base: 274, top: 31, topWithMarks: 84, scale: 1, amountRoom: 0, lanes: { runsOut: 136, lowest: 82, recovers: 132 } };
export const WIDE: Frame = { width: 1360, height: 544, start: 50, base: 434, top: 84, topWithMarks: 170, scale: 1.4, amountRoom: 36, lanes: { runsOut: 260, lowest: 160, recovers: 210 } };

const LINE_HEIGHT = 20;
const EDGE = 6;
/** Room for the yellow dot over the current month and its "hoje". */
const DOT = 36;

type Balance = { referenceMonth: ReferenceMonth; endBalance: number };

export interface PlacedMark {
  text: MarkText;
  /** Of the vertical line. */
  x: number;
  lineEnd: number;
  /** Of the text: left edge and baseline. */
  textX: number;
  textY: number;
}

export interface OutlookLayout {
  step: number;
  floor: number;
  /** Top of each step, and of the same step in the other scenario. */
  tops: number[];
  ceilingTops: number[] | null;
  marks: PlacedMark[];
  /** Left edge of the name of the floor: inside the hole and away from the marks; null when it does not fit. */
  floorTextX: number | null;
}

interface Wanted {
  text: MarkText;
  index: number;
  lane: number;
  align: 'middle' | 'start' | 'end';
}

/** Measured in the phone drawing's bold 13.5 px, with a little slack: a server has no way to measure text. */
export const MARK_WIDTHS = { 'Acaba': 42, 'Fundo do poço': 96, 'Acaba e fundo do poço': 156, 'Volta ao azul': 86 } as const;
type MarkText = keyof typeof MARK_WIDTHS;

/** Closer than this, the lowest and the way back write to opposite sides. */
const ROOM_BETWEEN = 90;

/** Which marks there are and where each one would like to be. The same month is one mark. */
function wantedMarks({ runsOut, lowest, recovers }: OutlookMarks, months: readonly ReferenceMonth[], step: number, { lanes, scale }: Frame): Wanted[] {
  const at = (mark: { referenceMonth: ReferenceMonth } | null): number => (mark === null ? -1 : months.indexOf(mark.referenceMonth));
  const [out, low, back] = [at(runsOut), at(lowest), at(recovers)];
  const near = back >= 0 && (back - low) * step < ROOM_BETWEEN * scale;
  const marks: Wanted[] = out === low
    ? [{ text: 'Acaba e fundo do poço', index: out, lane: lanes.lowest, align: near ? 'end' : 'start' }]
    : [{ text: 'Acaba', index: out, lane: lanes.runsOut, align: 'middle' }, { text: 'Fundo do poço', index: low, lane: lanes.lowest, align: near ? 'end' : 'start' }];
  const recovery: Wanted = { text: 'Volta ao azul', index: back, lane: lanes.recovers, align: near ? 'start' : 'end' };
  return [...marks, recovery].filter((m) => m.index >= 0);
}

function place(wanted: readonly Wanted[], centers: readonly number[], tops: readonly number[], topAt: (from: number, to: number) => number, { width: frameWidth, scale, amountRoom }: Frame): PlacedMark[] {
  const edge = EDGE * scale;
  const placed: (PlacedMark & { end: number })[] = [];
  for (const { text, index, lane, align } of [...wanted].sort((a, b) => b.lane - a.lane)) {
    const x = centers[index] ?? 0;
    const width = MARK_WIDTHS[text] * scale;
    const left = align === 'middle' ? x - width / 2 : align === 'start' ? x - 13 * scale : x + 4 * scale - width;
    const textX = Math.min(Math.max(edge, left), frameWidth - edge - width);
    const end = textX + width;
    const over = placed.filter((p) => p.textX < end + edge && textX < p.end + edge).map((p) => p.textY - LINE_HEIGHT * scale);
    placed.push({ text, x, lineEnd: (tops[index] ?? 0) - amountRoom - 6 * scale, textX, textY: Math.min(lane, topAt(textX, end) - 12 * scale, ...over), end });
  }
  return placed.map(({ text, x, lineEnd, textX, textY }) => ({ text, x, lineEnd, textX, textY }));
}

const FLOOR_WIDTH = 62;

/** The first place over the hole where the name of the floor covers neither a mark nor its line. */
function placeFloorText(floor: number, step: number, tops: readonly number[], marks: readonly PlacedMark[], { width, start, scale, amountRoom }: Frame): number | null {
  const textY = floor - EDGE * scale;
  const line = LINE_HEIGHT * scale;
  const fits = (x: number): boolean => {
    const end = x + FLOOR_WIDTH * scale;
    const overHole = tops.every((top, i) => start + step * i >= end || start + step * (i + 1) <= x || top - amountRoom > floor);
    const free = marks.every((m) => {
      const overText = m.textX < end && x < m.textX + MARK_WIDTHS[m.text] * scale && Math.abs(m.textY - textY) < line;
      const overLine = m.x > x - 2 && m.x < end && m.textY < floor && m.lineEnd > floor - line;
      return !overText && !overLine;
    });
    return end <= width - EDGE * scale && overHole && free;
  };
  return Array.from({ length: tops.length * 3 }, (_, i) => start + 2 + (step * i) / 3).find(fits) ?? null;
}

/** From balances to coordinates: the steps, the floor at zero and the marks, never over the terrain nor one over the other. */
export function outlookLayout(steps: readonly Balance[], ceiling: readonly Balance[] | null, marks: OutlookMarks, frame: Frame = PHONE): OutlookLayout {
  const { width, start, base, scale, amountRoom } = frame;
  const all = [0, ...steps.map((s) => s.endBalance), ...(ceiling ?? []).map((s) => s.endBalance)];
  const [min, max] = [Math.min(...all), Math.max(...all)];
  const step = (width - start * 2) / steps.length;
  const centers = steps.map((_, i) => start + step * (i + 0.5));
  const wanted = wantedMarks(marks, steps.map((s) => s.referenceMonth), step, frame);

  const draw = (top: number): OutlookLayout => {
    const y = (amount: number): number => top + ((base - top) * (max - amount)) / (max - min || 1);
    const tops = steps.map((s) => y(s.endBalance));
    const ceilingTops = ceiling === null ? null : ceiling.map((s) => y(s.endBalance));
    const topAt = (from: number, to: number): number =>
      Math.min(...tops.flatMap((t, i) => (start + step * i < to && start + step * (i + 1) > from ? [t - amountRoom - (i === 0 ? DOT * scale : 0), ceilingTops?.[i] ?? t] : [])));
    const placed = place(wanted, centers, tops, topAt, frame);
    return { step, floor: y(0), tops, ceilingTops, marks: placed, floorTextX: placeFloorText(y(0), step, tops, placed, frame) };
  };
  const first = draw(frame.top);
  return first.marks.some((m) => m.textY < LINE_HEIGHT * scale) ? draw(frame.topWithMarks) : first;
}
