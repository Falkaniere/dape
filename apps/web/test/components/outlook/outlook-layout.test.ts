import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { addMonths, outlookMarks, referenceMonth } from '@dape/core';
import type { Cents } from '@dape/core';
import { HEIGHT, MARK_WIDTHS, WIDTH, outlookLayout } from '@/components/outlook/outlook-layout';

const stepsOf = (balances: readonly number[]) => balances.map((b, i) => ({ referenceMonth: addMonths(referenceMonth('2027-01'), i), endBalance: b as Cents }));
const BRIEF = [815, -1000, -1186, -1318, -1138, -110, 918, 1946, 3254, 4562, 5870, 5058];
const CEILING = [815, 0, -186, -318, -138, 890, 1918, 2946, 4254, 5562, 6870, 6058];
const layoutOf = (balances: readonly number[], ceiling: readonly number[] | null = null) => outlookLayout(stepsOf(balances), ceiling && stepsOf(ceiling), outlookMarks(stepsOf(balances)));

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
  it('the marks stay inside the drawing, above the terrain and never one over the other', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: -100_000, max: 100_000 }), { minLength: 12, maxLength: 12 }), fc.boolean(), (balances, scenario) => {
      const { marks, tops, step, floor, floorTextX } = layoutOf(balances, scenario ? balances.map((b) => b + 30_000) : null);
      if (floorTextX !== null) {
        expect(floorTextX + 62).toBeLessThanOrEqual(WIDTH);
        for (const m of marks) expect(m.textX >= floorTextX + 62 || m.textX + MARK_WIDTHS[m.text] <= floorTextX || Math.abs(m.textY - (floor - 6)) >= 16).toBe(true);
      }
      for (const [i, m] of marks.entries()) {
        const end = m.textX + MARK_WIDTHS[m.text];
        expect(m.textX).toBeGreaterThanOrEqual(0);
        expect(end).toBeLessThanOrEqual(WIDTH);
        expect(m.textY).toBeGreaterThan(12);
        expect(m.textY).toBeLessThan(HEIGHT);
        for (const [k, top] of tops.entries()) if (15 + step * k < end && 15 + step * (k + 1) > m.textX) expect(m.textY).toBeLessThan(top);
        for (const other of marks.slice(i + 1)) {
          const apart = other.textX >= end || m.textX >= other.textX + MARK_WIDTHS[other.text] || Math.abs(other.textY - m.textY) >= 16;
          expect(apart).toBe(true);
        }
      }
    }), { numRuns: 500 });
  });
});
