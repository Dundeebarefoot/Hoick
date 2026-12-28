import { describe, expect, it } from 'vitest';
import type { SetEntry } from '../db/schema';
import { formatSet, setsLine, setVolume } from '../db/queries';
import { ASSUMED_KIT, kitOf, missingFrom, USUAL_KIT } from './equipment';
import { BUILT_IN, findExercises, heldToKit, NO_FILTER } from './library';
import { e1rm } from './stats';
import { isPair, nextCount, ownedFor, ownedText, sizesFor, stepSize, withCount } from './weights';

const owned = [
  { kg: 12, count: 1 },
  { kg: 16, count: 2 },
  { kg: 20, count: 1 },
  { kg: 24, count: 2 },
];
const set = (setNo: number, over: Partial<SetEntry> = {}): SetEntry => ({
  id: String(setNo), workoutId: 'w', exerciseId: 'e', date: '2026-12-21', setNo, reps: 5, weight: 16, weight2: 20, count: 2, ...over,
});

describe('the weights a place has', () => {
  it('goes one, a pair, none', () => {
    expect([0, 1, 2].map(nextCount)).toEqual([1, 2, 0]);
    expect(withCount(owned, 14, 1).map((w) => w.kg)).toEqual([12, 14, 16, 20, 24]);
    expect(withCount(owned, 12, 0).map((w) => w.kg)).toEqual([16, 20, 24]);
    expect(ownedText(owned)).toBe('12, 16 × 2, 20, 24 × 2 kg');
  });

  it('offers a pair only of what there are two of', () => {
    expect(sizesFor(owned)).toEqual([12, 16, 20, 24]);
    expect(sizesFor(owned, { pair: true })).toEqual([16, 24]);
    // The one 20 kg is in the other hand already.
    expect(sizesFor(owned, { other: 20 })).toEqual([12, 16, 24]);
    // No pairs at all: nothing is held back.
    expect(sizesFor([{ kg: 12, count: 1 }], { pair: true })).toEqual([12]);
  });

  it('steps to the next size, also from one that is not there', () => {
    expect(stepSize([12, 16, 24], 16, true)).toBe(24);
    expect(stepSize([12, 16, 24], 20, false)).toBe(16);
    expect(stepSize([12, 16, 24], 24, true)).toBe(24);
  });

  it('is for exercises that use them', () => {
    expect(ownedFor(['kettlebell', 'bench'], { kettlebell: owned })).toBe(owned);
    expect(ownedFor(['barbell'], { kettlebell: owned })).toBeUndefined();
    expect(ownedFor(['dumbbell'], { kettlebell: owned })).toBeUndefined();
  });

  it('knows a pair by its name or its plan', () => {
    const pair = (name: string, load?: string) => isPair({ name, measure: 'weight_reps' }, { load });
    expect(pair('Double kettlebell press')).toBe(true);
    expect(pair('Kettlebell press')).toBe(false);
    expect(pair('Dumbbell bench press', '2 × 20 kg')).toBe(true);
  });
});

describe('a different weight in each hand', () => {
  it('reads as both, and counts both', () => {
    expect(formatSet(set(1), 'weight_reps')).toBe('16 + 20 kg × 5');
    expect(setsLine([set(1), set(2)], 'weight_reps')).toBe('2 × 5 @ 16 + 20 kg');
    expect(setsLine([set(1), set(2, { weight2: undefined })], 'weight_reps')).toBe('16 + 20 kg × 5, 2 × 16 kg × 5');
    expect(setVolume(set(1))).toBe(180);
    expect(e1rm(set(1, { reps: 1 }))).toBe(36);
  });
});

describe('miscellaneous equipment', () => {
  it('is never assumed', () => {
    expect(ASSUMED_KIT).not.toContain('tibbar');
    expect(USUAL_KIT.gym).not.toContain('vest');
    const tib = BUILT_IN.find((e) => e.name === 'Tib bar raise')!;
    expect(missingFrom(tib, kitOf({ equipment: ['plates'] }))).toEqual(['tibbar']);
  });
});

describe('searching for a family', () => {
  it('finds the carries as loaded carries', () => {
    const names = findExercises(BUILT_IN, 'loaded carry').main.map((e) => e.name);
    expect(names).toContain("Farmer's carry");
    expect(names).toContain('Suitcase carry');
    expect(names.every((n) => /carry/i.test(n))).toBe(true);
  });
});

describe('a typed search', () => {
  it('looks through every exercise until equipment or a place is picked', () => {
    expect(heldToKit('', NO_FILTER)).toBe(true);
    expect(heldToKit('sled', NO_FILTER)).toBe(false);
    expect(heldToKit('press', { ...NO_FILTER, muscles: ['chest'] })).toBe(false);
    expect(heldToKit('press', { ...NO_FILTER, kit: ['barbell'] })).toBe(true);
    expect(heldToKit('press', { ...NO_FILTER, place: 'home' })).toBe(true);
  });

  it('finds only carries for "loaded"', () => {
    expect(findExercises(BUILT_IN, 'loaded').main.every((e) => /carry/i.test(e.name))).toBe(true);
  });
});
