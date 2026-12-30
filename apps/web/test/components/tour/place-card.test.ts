import { describe, expect, it } from 'vitest';
import { lightAround, placeCard } from '@/components/tour/place-card';

const PHONE = { width: 390, height: 844 };
const CARD = { width: 340, height: 200 };

describe('lightAround', () => {
  it('leaves some room around the target', () => {
    expect(lightAround({ top: 60, left: 20, width: 350, height: 100 }, PHONE)).toEqual({ top: 54, left: 14, width: 362, height: 112 });
  });
  it('is cut at the edges, so that its line does not leave the screen', () => {
    expect(lightAround({ top: 770, left: 312, width: 78, height: 74 }, PHONE)).toEqual({ top: 764, left: 306, width: 81, height: 77 });
    expect(lightAround({ top: 0, left: 0, width: 78, height: 74 }, PHONE)).toEqual({ top: 3, left: 3, width: 81, height: 77 });
  });
});

describe('placeCard', () => {
  it('goes below the target when it fits', () => {
    expect(placeCard({ top: 60, left: 20, width: 350, height: 100 }, CARD, PHONE)).toEqual({ top: 180, left: 25 });
  });
  it('goes above a tab at the bottom, without leaving the screen at the sides', () => {
    expect(placeCard({ top: 770, left: 0, width: 78, height: 74 }, CARD, PHONE)).toEqual({ top: 550, left: 16 });
    expect(placeCard({ top: 770, left: 312, width: 78, height: 74 }, CARD, PHONE)).toEqual({ top: 550, left: 34 });
  });
  it('goes beside a column as tall as the screen', () => {
    expect(placeCard({ top: 64, left: 920, width: 360, height: 736 }, CARD, { width: 1280, height: 800 })).toEqual({ top: 332, left: 560 });
    expect(placeCard({ top: 64, left: 0, width: 360, height: 736 }, CARD, { width: 1280, height: 800 })).toEqual({ top: 332, left: 380 });
  });
  it('when it fits nowhere, goes to the edge that covers less of the target, away from where its text starts', () => {
    const landscape = { width: 667, height: 375 };
    expect(placeCard({ top: 230, left: 60, width: 548, height: 70 }, CARD, landscape)).toEqual({ top: 16, left: 311 });
    expect(placeCard({ top: 40, left: 60, width: 548, height: 110 }, CARD, landscape)).toEqual({ top: 159, left: 311 });
  });
  it('keeps its top in sight when it is taller than the screen', () => {
    expect(placeCard({ top: 50, left: 0, width: 390, height: 60 }, { width: 340, height: 400 }, { width: 390, height: 300 }).top).toBe(16);
  });
});
