import { describe, expect, it } from 'vitest';
import { deloadFor, lightItem, lightWeight } from './deload';

const item = { id: 'i', exerciseId: 'e' };

describe('a deload week', () => {
  it('is only the weeks chosen, at the usual weight unless told otherwise', () => {
    expect(deloadFor({ deloadWeeks: [4] }, 3)).toBeUndefined();
    expect(deloadFor({}, 4)).toBeUndefined();
    expect(deloadFor({ deloadWeeks: [4] }, 4)).toBe(100);
    expect(deloadFor({ deloadWeeks: [4], deloadLoad: 80 }, 4)).toBe(80);
  });
  it('halves the sets, rounded up', () => {
    expect([1, 2, 3, 4, 5].map((sets) => lightItem({ ...item, sets }).sets)).toEqual([1, 1, 2, 2, 3]);
    expect(lightItem({ ...item, reps: '8' })).toEqual({ ...item, reps: '8' });
  });
  it('halves rounds, time and the reps of a ladder', () => {
    expect(lightItem({ ...item, sets: 10, method: { kind: 'emom', every: 60, rounds: 10 } })).toMatchObject({ sets: 5, method: { rounds: 5 } });
    expect(lightItem({ ...item, method: { kind: 'amrap', seconds: 300 } }).method).toEqual({ kind: 'amrap', seconds: 150 });
    expect(lightItem({ ...item, sets: 3, repsBySet: [5, 3, 1] })).toMatchObject({ sets: 3, repsBySet: [3, 2, 1] });
    expect(lightItem({ ...item, sets: 4, rungs: [3, 2, 1] })).toMatchObject({ sets: 2, rungs: [3, 2, 1] });
  });
  it('offers a weight there are plates for', () => {
    expect(lightWeight(60, 100)).toBe(60);
    expect(lightWeight(62.5, 90)).toBe(57.5);
    expect(lightWeight(12, 90)).toBe(11);
    expect(lightWeight(20, 90)).toBe(17.5);
    expect(lightWeight(-20, 80)).toBe(-20);
  });
});
