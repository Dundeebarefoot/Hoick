import { describe, expect, it } from 'vitest';
import type { Exercise, RoutineItem, Workout } from '../db/schema';
import { CLASSICS } from '../data/routines';
import { classicFits, classicItems, classicLength } from './classics';
import type { EquipmentKey } from './equipment';
import { lengthLabel, planSeconds, sessionMinutes } from './length';

const ex = (id: string, more: Partial<Exercise> = {}): Exercise => ({ id, name: id, measure: 'reps', links: [], ...more });
const info = {
  exercises: new Map(
    [ex('squat'), ex('row'), ex('plank', { measure: 'time' }), ex('run', { measure: 'distance' }), ex('abc', { measure: 'rounds', parts: [{ name: 'Clean', reps: 2 }, { name: 'Press', reps: 1 }] }), ex('timed', { timerId: 't' })].map((e) => [e.id, e]),
  ),
  timers: [{ id: 't', name: 'EMOM', order: 0, spec: { mode: 'emom' as const, every: 60, rounds: 12 } }],
};
const item = (exerciseId: string, more: Partial<RoutineItem> = {}): RoutineItem => ({ id: exerciseId, exerciseId, ...more });
const secs = (...items: RoutineItem[]) => planSeconds(items, info);

describe('adding a session up', () => {
  it('counts the sets and the rests between them', () => {
    expect(secs(item('squat', { sets: 3, reps: '10', rest: 90 }))).toBe(3 * 30 + 2 * 90);
    expect(secs(item('squat', { sets: 1, reps: '8–12' }))).toBe(30);
    expect(secs(item('squat', { sets: 1, reps: '5', eachSide: true }))).toBe(30);
    expect(secs(item('squat', { sets: 1, reps: '5 each side', eachSide: true }))).toBe(30);
  });

  it('rests once a round in a superset', () => {
    const pair = [item('squat', { sets: 3, reps: '10', rest: 90, group: 'g' }), item('row', { sets: 3, reps: '10', rest: 90, group: 'g' })];
    expect(secs(...pair)).toBe(3 * (30 + 15 + 30) + 2 * 90 + 60);
  });

  it('reads times, short carries, ladders, complexes and timed formats', () => {
    expect(secs(item('plank', { sets: 2, reps: '30 s', rest: 30 }))).toBe(90);
    expect(secs(item('run', { sets: 1, reps: '30 m' }))).toBe(30);
    expect(secs(item('squat', { repsBySet: [3, 2, 1], sets: 3, rest: 10 }))).toBe(18 + 20);
    expect(secs(item('squat', { rungs: [3, 2, 1], sets: 1 }))).toBe(18);
    expect(secs(item('abc', { sets: 1, reps: '2' }))).toBe(18);
    expect(secs(item('squat', { method: { kind: 'emom', every: 60, rounds: 10 }, sets: 10 }))).toBe(600);
    expect(secs(item('timed'))).toBe(720);
  });

  it('goes by the rounds the session will offer', () => {
    const plan = [item('timed', { sets: 5 })];
    // Ticked off, the timer follows the plan. Set by set, the timer is the plan; in a deload, half of it.
    expect(planSeconds(plan, info, { logStyle: 'session' })).toBe(300);
    expect(planSeconds(plan, info, { logStyle: 'sets' })).toBe(720);
    expect(planSeconds(plan, info, { logStyle: 'sets', deload: 100 })).toBe(360);
  });

  it('does not guess the pace of a run, nor the length of nothing', () => {
    expect(secs(item('squat', { sets: 1 }), item('run', { reps: '5 km' }))).toBeUndefined();
    expect(secs()).toBeUndefined();
    expect(secs(item('gone'))).toBeUndefined();
  });
});

it('knows which classics a kit is enough for', () => {
  const fits = (kit: EquipmentKey[]) => CLASSICS.filter((c) => classicFits(c, kit)).map((c) => c.key);
  expect(fits([])).not.toContain('starting-strength');
  expect(fits([]).length).toBeGreaterThan(0);
  expect(fits(['barbell', 'bench'])).toContain('starting-strength');
});

describe('your own pace', () => {
  // 20 minutes by the sums.
  const items = [item('squat', { method: { kind: 'emom', every: 60, rounds: 20 }, sets: 20 })];
  const was = (minutes: number, more: Partial<Workout> = {}): Workout => ({ id: `${minutes}`, date: '2026-01-01', startedAt: minutes, spaceId: 's', title: '', status: 'done', logStyle: 'sets', items, minutes, ...more });

  it('counts after two sessions, and only finished ones', () => {
    expect(sessionMinutes(items, info, [was(30)])).toBe(20);
    expect(sessionMinutes(items, info, [was(30), was(26, { autoClosed: true }), was(24, { status: 'skipped' })])).toBe(20);
    expect(sessionMinutes(items, info, [was(30), was(26)])).toBeCloseTo(28);
  });

  it('is not thrown by a session typed in afterwards', () => {
    expect(sessionMinutes(items, info, [was(1), was(2)])).toBeCloseTo(12);
  });

  it('is all there is to go by for a run', () => {
    const run = [item('run', { reps: '5 km' })];
    expect(sessionMinutes(run, info)).toBeUndefined();
    expect(sessionMinutes(run, info, [was(31, { items: run }), was(29, { items: run })])).toBe(30);
  });
});

describe('the label', () => {
  it('rounds to 5 minutes', () => {
    expect([undefined, 1, 43, 88, 119, 124].map(lengthLabel)).toEqual([undefined, '~5 min', '~45 min', '~1 h 30 min', '~2 h', '~2 h 5 min']);
  });

  it('is known for every classic', () => {
    for (const c of CLASSICS) for (const s of c.sessions) expect(classicLength(s), s.name).toMatch(/^~/);
  });

  it('keeps the pairs of a classic', () => {
    const pairs = classicItems(CLASSICS.find((c) => c.key === 'recommended-routine')!.sessions[0]);
    expect(pairs.map((i) => i.group)).toEqual(['g0', 'g0', 'g2', 'g2', 'g4', 'g4', 'g6', 'g6', 'g6']);
  });
});
