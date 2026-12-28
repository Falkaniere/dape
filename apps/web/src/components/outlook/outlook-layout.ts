import type { OutlookMarks, ReferenceMonth } from '@dape/core';

export const WIDTH = 390;
export const HEIGHT = 330;
/** The floor before the first step, on the left; the last step goes to the right edge. */
export const START = 15;
/** Lowest step; the names of the months go below it. */
const BASE = 274;
const TOP = 31;
/** When a mark has to go above the highest steps. */
const TOP_WITH_MARKS = 84;
const LINE_HEIGHT = 20;
const EDGE = 6;
/** Room for the yellow dot over the current month. */
const DOT = 22;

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

/** Measured in the drawing's bold 13.5 px, with a little slack: a server has no way to measure text. */
export const MARK_WIDTHS = { 'Acaba': 42, 'Fundo do poço': 96, 'Acaba e fundo do poço': 156, 'Volta ao azul': 86 } as const;
type MarkText = keyof typeof MARK_WIDTHS;


/** Which marks there are and where each one would like to be. The same month is one mark. */
function wantedMarks({ runsOut, lowest, recovers }: OutlookMarks, months: readonly ReferenceMonth[]): Wanted[] {
  const at = (mark: { referenceMonth: ReferenceMonth } | null): number => (mark === null ? -1 : months.indexOf(mark.referenceMonth));
  const [out, low, back] = [at(runsOut), at(lowest), at(recovers)];
  const near = back >= 0 && back - low < 3;
  const marks: Wanted[] = out === low
    ? [{ text: 'Acaba e fundo do poço', index: out, lane: 82, align: near ? 'end' : 'start' }]
    : [{ text: 'Acaba', index: out, lane: 136, align: 'middle' }, { text: 'Fundo do poço', index: low, lane: 82, align: near ? 'end' : 'start' }];
  const recovery: Wanted = { text: 'Volta ao azul', index: back, lane: 132, align: near ? 'start' : 'end' };
  return [...marks, recovery].filter((m) => m.index >= 0);
}

function place(wanted: readonly Wanted[], centers: readonly number[], tops: readonly number[], topAt: (from: number, to: number) => number): PlacedMark[] {
  const placed: (PlacedMark & { end: number })[] = [];
  for (const { text, index, lane, align } of [...wanted].sort((a, b) => b.lane - a.lane)) {
    const x = centers[index] ?? 0;
    const width = MARK_WIDTHS[text];
    const left = align === 'middle' ? x - width / 2 : align === 'start' ? x - 13 : x + 4 - width;
    const textX = Math.min(Math.max(EDGE, left), WIDTH - EDGE - width);
    const end = textX + width;
    const over = placed.filter((p) => p.textX < end + EDGE && textX < p.end + EDGE).map((p) => p.textY - LINE_HEIGHT);
    placed.push({ text, x, lineEnd: (tops[index] ?? 0) - 6, textX, textY: Math.min(lane, topAt(textX, end) - 12, ...over), end });
  }
  return placed.map(({ text, x, lineEnd, textX, textY }) => ({ text, x, lineEnd, textX, textY }));
}

const FLOOR_WIDTH = 62;

/** The first place over the hole where the name of the floor covers neither a mark nor its line. */
function placeFloorText(floor: number, step: number, tops: readonly number[], marks: readonly PlacedMark[]): number | null {
  const fits = (x: number): boolean => {
    const end = x + FLOOR_WIDTH;
    const overHole = tops.every((top, i) => START + step * i >= end || START + step * (i + 1) <= x || top > floor);
    const free = marks.every((m) => {
      const overText = m.textX < end && x < m.textX + MARK_WIDTHS[m.text] && Math.abs(m.textY - (floor - 6)) < LINE_HEIGHT;
      const overLine = m.x > x - 2 && m.x < end && m.textY < floor && m.lineEnd > floor - LINE_HEIGHT;
      return !overText && !overLine;
    });
    return end <= WIDTH - EDGE && overHole && free;
  };
  return Array.from({ length: tops.length * 3 }, (_, i) => START + 2 + (step * i) / 3).find(fits) ?? null;
}

/** From balances to coordinates: the steps, the floor at zero and the marks, never over the terrain nor one over the other. */
export function outlookLayout(steps: readonly Balance[], ceiling: readonly Balance[] | null, marks: OutlookMarks): OutlookLayout {
  const all = [0, ...steps.map((s) => s.endBalance), ...(ceiling ?? []).map((s) => s.endBalance)];
  const [min, max] = [Math.min(...all), Math.max(...all)];
  const step = (WIDTH - START * 2) / steps.length;
  const centers = steps.map((_, i) => START + step * (i + 0.5));
  const wanted = wantedMarks(marks, steps.map((s) => s.referenceMonth));

  const draw = (top: number): OutlookLayout => {
    const y = (amount: number): number => top + ((BASE - top) * (max - amount)) / (max - min || 1);
    const tops = steps.map((s) => y(s.endBalance));
    const ceilingTops = ceiling === null ? null : ceiling.map((s) => y(s.endBalance));
    const topAt = (from: number, to: number): number =>
      Math.min(...tops.flatMap((t, i) => (START + step * i < to && START + step * (i + 1) > from ? [i === 0 ? t - DOT : t, ceilingTops?.[i] ?? t] : [])));
    const placed = place(wanted, centers, tops, topAt);
    return { step, floor: y(0), tops, ceilingTops, marks: placed, floorTextX: placeFloorText(y(0), step, tops, placed) };
  };
  const first = draw(TOP);
  return first.marks.some((m) => m.textY < LINE_HEIGHT) ? draw(TOP_WITH_MARKS) : first;
}
