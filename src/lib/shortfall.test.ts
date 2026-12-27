import { describe, expect, it } from 'vitest';
import type { Exercise, RoutineItem, SetEntry } from '../db/schema';
import { leastReps, shortOf } from './shortfall';

const squat: Pick<Exercise, 'name' | 'measure'> = { name: 'Back squat', measure: 'weight_reps' };
const plan = (over: Partial<RoutineItem> = {}): RoutineItem => ({ id: 'i', exerciseId: 'e', sets: 3, reps: '5', ...over });
const set = (setNo: number, over: Partial<SetEntry> = {}): SetEntry => ({ id: `${setNo}${over.side ?? ''}`, workoutId: 'w', exerciseId: 'e', date: '2026-12-28', setNo, weight: 60, reps: 5, ...over });

describe('the least a target asks for', () => {
  it('reads plain targets', () => {
    expect(['5', '5+', '8–12', '8-12 reps', '5 each side', '10 / side'].map(leastReps)).toEqual([5, 5, 8, 8, 5, 10]);
  });
  it('says nothing about anything else', () => {
    expect([undefined, '', '10/8/6', 'AMRAP', '30 s', '20 m'].map(leastReps)).toEqual(Array(6).fill(undefined));
  });
});

describe('falling short of the plan', () => {
  it('sees a missed rep and a missed set', () => {
    expect(shortOf(plan(), squat, [set(1), set(2), set(3, { reps: 3 })])).toBe('3 × 5');
    expect(shortOf(plan(), squat, [set(1), set(2)])).toBe('3 × 5');
  });
  it('is quiet when the plan was met, beaten, or nothing was logged', () => {
    expect(shortOf(plan(), squat, [set(1), set(2, { reps: 6 }), set(3), set(4, { reps: 2 })])).toBeUndefined();
    expect(shortOf(plan({ reps: '4–6' }), squat, [set(1, { reps: 4 }), set(2), set(3)])).toBeUndefined();
    expect(shortOf(plan(), squat, [])).toBeUndefined();
    expect(shortOf(undefined, squat, [set(1)])).toBeUndefined();
  });
  it('needs both sides', () => {
    const both = plan({ sets: 1, eachSide: true });
    expect(shortOf(both, squat, [set(1, { side: 'L' }), set(1, { side: 'R' })])).toBeUndefined();
    expect(shortOf(both, squat, [set(1, { side: 'L' }), set(1, { side: 'R', reps: 4 })])).toBe('1 × 5 · each side');
    expect(shortOf(both, squat, [set(1, { side: 'L' })])).toBe('1 × 5 · each side');
  });
  it('knows ladders, times, rounds and AMRAPs', () => {
    const rungs = plan({ sets: 3, reps: undefined, repsBySet: [3, 2, 1] });
    expect(shortOf(rungs, squat, [set(1, { reps: 3 }), set(2, { reps: 2 }), set(3, { reps: 1 })])).toBeUndefined();
    expect(shortOf(plan({ sets: 1, rungs: [3, 2, 1] }), squat, [set(1, { reps: 5 })])).toBeTruthy();
    const plank = { name: 'Plank', measure: 'time' as const };
    expect(shortOf(plan({ sets: 1, reps: '30–60 s' }), plank, [set(1, { reps: undefined, seconds: 25 })])).toBe('1 × 30–60 s');
    const emom = plan({ method: { kind: 'emom', every: 60, rounds: 2 } });
    expect(shortOf(emom, squat, [set(1, { reps: 1 }), set(2, { reps: 1 })])).toBeUndefined();
    expect(shortOf(emom, squat, [set(1)])).toBe('2 rounds');
    expect(shortOf(plan({ method: { kind: 'amrap', seconds: 300 } }), squat, [set(1, { reps: 1 })])).toBeUndefined();
  });
});
