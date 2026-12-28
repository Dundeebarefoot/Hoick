import { expect, it } from 'vitest';
import type { SetEntry } from '../db/schema';
import { readyToGoUp } from './shortfall';

const squat = { name: 'Back squat', measure: 'weight_reps' as const };
const sets = (...reps: number[]) => reps.map((r, n) => ({ setNo: n + 1, reps: r, weight: 60 }) as SetEntry);
const ready = (reps: string, ...done: number[]) => readyToGoUp({ sets: sets(...done), item: { id: 'i', exerciseId: 'e', sets: 3, reps } }, squat);

it('is ready when every set reached the top of its reps', () => {
  expect(ready('5', 5, 5, 5)).toBe(true);
  expect(ready('8–12', 12, 12, 12)).toBe(true);
  expect(ready('5+', 5, 5, 9)).toBe(true);
});

it('is not when one fell short, was left out, or the plan says nothing plain', () => {
  expect(ready('5', 5, 5, 4)).toBe(false);
  expect(ready('5', 5, 5)).toBe(false);
  expect(ready('8–12', 12, 12, 10)).toBe(false);
  expect(ready('AMRAP', 20, 20, 20)).toBe(false);
  expect(readyToGoUp(undefined, squat)).toBe(false);
});
