import { describe, expect, it } from 'vitest';
import type { SetEntry } from '../db/schema';
import type { ExerciseSession } from '../db/queries';
import { compareLatest } from './compare';

const session = (date: string, reps: number[], over: Partial<SetEntry> = {}, rest: Partial<ExerciseSession> = {}): ExerciseSession => ({
  date, workoutId: date, sets: reps.map((r, i) => ({ id: `${date}${i}`, workoutId: date, exerciseId: 'e', date, setNo: i + 1, reps: r, ...over })), ...rest,
});
const words = (now: ExerciseSession, was: ExerciseSession, measure: Parameters<typeof compareLatest>[1] = 'weight_reps') => compareLatest([now, was], measure)?.words;

describe('this time against last time', () => {
  it('gives the numbers side by side and says what changed', () => {
    const c = compareLatest([session('2026-12-09', [8, 8, 8], { weight: 40 }), session('2026-12-02', [8, 8, 7], { weight: 40 })], 'weight_reps')!;
    expect(c.words).toBe('1 more rep at the same weight');
    expect(c.rows).toEqual([
      { label: 'Weight', previous: '40 kg', latest: '40 kg' },
      { label: 'Reps', previous: '8, 8, 7', latest: '8, 8, 8' },
      { label: 'Total reps', previous: '23', latest: '24' },
      { label: 'Weight moved', previous: '920 kg', latest: '960 kg' },
    ]);
  });
  it('says when it is heavier, lighter or the same', () => {
    const was = session('2026-12-02', [8, 8], { weight: 40 });
    expect(words(session('2026-12-09', [8, 6], { weight: 42.5 }), was)).toBe('2.5 kg heavier, 2 fewer reps');
    expect(words(session('2026-12-09', [8, 8], { weight: 35 }), was)).toBe('5 kg lighter, same reps');
    expect(words(session('2026-12-09', [8, 8], { weight: 40 }), was)).toBe('Same as the time before');
  });
  it('goes by the total when the weight changes from set to set', () => {
    const steps = session('2026-12-09', [5, 5], { weight: 40 });
    steps.sets[1].weight = 50;
    expect(words(steps, session('2026-12-02', [5, 5], { weight: 40 }))).toBe('50 kg more moved in all');
  });
  it('reads reps, holds and distances without a weight', () => {
    expect(words(session('2026-12-09', [10]), session('2026-12-02', [12]), 'reps')).toBe('2 fewer reps');
    const timed = (d: string, seconds: number) => session(d, [0], { reps: undefined, seconds });
    expect(words(timed('2026-12-09', 45), timed('2026-12-02', 30), 'time')).toBe('15 seconds longer');
    const far = (d: string, metres: number) => session(d, [0], { reps: undefined, metres });
    expect(words(far('2026-12-09', 400), far('2026-12-02', 500), 'distance')).toBe('100 m less');
  });
  it('passes over deloads and sessions done another way, and needs two', () => {
    const now = session('2026-12-16', [8], { weight: 40 });
    const deload = session('2026-12-09', [4], { weight: 30 }, { deload: true });
    const emom = session('2026-12-08', [5], { weight: 40 }, { method: { kind: 'emom', every: 60, rounds: 5 } });
    expect(compareLatest([now, deload, emom, session('2026-12-02', [7], { weight: 40 })], 'weight_reps')?.previous.date).toBe('2026-12-02');
    expect(compareLatest([now, deload], 'weight_reps')).toBeUndefined();
  });
});
