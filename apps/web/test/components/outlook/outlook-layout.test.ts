import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { addMonths, outlookMarks, referenceMonth } from '@dape/core';
import type { Cents } from '@dape/core';
import { MARK_WIDTHS, PHONE, WIDE, outlookLayout } from '@/components/outlook/outlook-layout';

const stepsOf = (balances: readonly number[]) => balances.map((b, i) => ({ referenceMonth: addMonths(referenceMonth('2027-01'), i), endBalance: b as Cents }));
const BRIEF = [815, -1000, -1186, -1318, -1138, -110, 918, 1946, 3254, 4562, 5870, 5058];
const CEILING = [815, 0, -186, -318, -138, 890, 1918, 2946, 4254, 5562, 6870, 6058];
const layoutOf = (balances: readonly number[], ceiling: readonly number[] | null = null, frame = PHONE) => outlookLayout(stepsOf(balances), ceiling && stepsOf(ceiling), outlookMarks(stepsOf(balances)), frame);

describe('outlookLayout', () => {
  it('higher balances are higher steps, and the floor is zero', () => {
    const { tops, floor, step } = layoutOf(BRIEF, CEILING);
    expect(step).toBe(30);
    expect(tops[0]).toBeLessThan(floor);
    expect(tops[1]).toBeGreaterThan(floor);
    expect(Math.max(...tops)).toBe(tops[3]);
    expect(Math.min(...tops)).toBe(tops[10]);
  });
  it("names the brief's three marks over their months", () => {
    expect(layoutOf(BRIEF, CEILING).marks.map((m) => [m.text, m.x]).sort()).toEqual([['Acaba', 60], ['Fundo do poço', 120], ['Volta ao azul', 210]]);
  });
  it('the same month running out and being the lowest is one mark; without a hole there is none', () => {
    expect(layoutOf([10, -50, -20, 30]).marks.map((m) => m.text).sort()).toEqual(['Acaba e fundo do poço', 'Volta ao azul']);
    expect(layoutOf([10, 20, 30]).marks).toEqual([]);
    expect(layoutOf([0, 0]).tops).toEqual([31, 31]);
  });
  it('names the floor over the hole, when it fits', () => {
    expect(layoutOf(BRIEF, CEILING).floorTextX).toBeGreaterThan(45);
    expect(layoutOf([10, -5, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]).floorTextX).toBeNull();
  });
  it('on a wide frame there is room for the amount between the step and the marks', () => {
    const { marks, tops, step } = layoutOf(BRIEF, CEILING, WIDE);
    expect(step).toBe(105);
    expect(Math.min(...tops)).toBeGreaterThan(WIDE.amountRoom);
    const lowest = marks.find((m) => m.text === 'Fundo do poço');
    expect(lowest?.lineEnd).toBeLessThan((tops[3] ?? 0) - WIDE.amountRoom);
  });
  it.each([['phone', PHONE], ['wide', WIDE]])('%s: the marks stay inside the drawing, above the terrain and never one over the other', (_, frame) => {
    const { width, height, start, scale, amountRoom } = frame;
    const widthOf = (text: keyof typeof MARK_WIDTHS) => MARK_WIDTHS[text] * scale;
    fc.assert(fc.property(fc.array(fc.integer({ min: -100_000, max: 100_000 }), { minLength: 12, maxLength: 12 }), fc.boolean(), (balances, scenario) => {
      const { marks, tops, step, floor, floorTextX } = layoutOf(balances, scenario ? balances.map((b) => b + 30_000) : null, frame);
      if (floorTextX !== null) {
        expect(floorTextX + 62 * scale).toBeLessThanOrEqual(width + 0.01);
        for (const m of marks) expect(m.textX >= floorTextX + 62 * scale || m.textX + widthOf(m.text) <= floorTextX || Math.abs(m.textY - (floor - 6 * scale)) >= 16 * scale).toBe(true);
      }
      for (const [i, m] of marks.entries()) {
        const end = m.textX + widthOf(m.text);
        expect(m.textX).toBeGreaterThanOrEqual(0);
        expect(end).toBeLessThanOrEqual(width + 0.01);
        expect(m.textY).toBeGreaterThan(12 * scale);
        expect(m.textY).toBeLessThan(height);
        for (const [k, top] of tops.entries()) if (start + step * k < end && start + step * (k + 1) > m.textX) expect(m.textY).toBeLessThan(top - amountRoom);
        for (const other of marks.slice(i + 1)) {
          const apart = other.textX >= end || m.textX >= other.textX + widthOf(other.text) || Math.abs(other.textY - m.textY) >= 16 * scale;
          expect(apart).toBe(true);
        }
      }
    }), { numRuns: 500 });
  });
});
