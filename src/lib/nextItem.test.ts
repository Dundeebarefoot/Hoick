import { describe, expect, it } from 'vitest';
import type { RoutineItem, SetEntry } from '../db/schema';
import { nextItem } from './nextItem';

const item = (id: string, group?: string): RoutineItem => ({ id, exerciseId: id, sets: 3, ...(group ? { group } : {}) });
const set = (itemId: string, setNo: number, at: number): SetEntry => ({ id: `${itemId}${setNo}`, workoutId: 'w', exerciseId: itemId, itemId, date: '2026-12-02', setNo, reps: 8, at });
const done = (...ids: string[]) => (i: RoutineItem) => ids.includes(i.id);

describe('the exercise to do now', () => {
  const items = [item('a'), item('b'), item('c')];
  it('is the first not finished', () => {
    expect(nextItem(items, [], done())).toBe('a');
    expect(nextItem(items, [set('a', 1, 1)], done('a'))).toBe('b');
  });
  it('is the one under way, wherever it is in the list', () => {
    expect(nextItem(items, [set('a', 1, 1), set('c', 1, 2)], done())).toBe('c');
  });
  it('is none once all are finished, or in an empty session', () => {
    expect(nextItem(items, [], done('a', 'b', 'c'))).toBeUndefined();
    expect(nextItem([], [], done())).toBeUndefined();
  });
  it('takes turns in a superset, passing over a finished one', () => {
    const pair = [item('a', 'g'), item('b', 'g'), item('c')];
    expect(nextItem(pair, [set('a', 1, 1)], done())).toBe('b');
    expect(nextItem(pair, [set('a', 1, 1), set('b', 1, 2)], done())).toBe('a');
    expect(nextItem(pair, [set('a', 1, 1), set('b', 1, 2)], done('b'))).toBe('a');
  });
});
