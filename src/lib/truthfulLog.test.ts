/** What is recorded is what was done: no sets made up, none lost, no answers dropped. Made-up examples only. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, TABLES, type Exercise, type Programme, type ProgrammeSlot, type RoutineItem, type SetEntry, type Workout } from '../db/schema';
import { closedSlots, programmeDue } from '../db/queries';
import { startWorkout } from '../actions';
import { finishSession, setsDone } from './logging';
import { roundsDue, saveAndCount, type MethodRun } from './methodRun';
import { runPhases } from './method';
import { setsToRepeat } from './nextSet';
import { saveSlots } from './planning';
import { doneLine } from './today';

const bench: Exercise = { id: 'e', name: 'Practice press', measure: 'weight_reps', links: [] };
const item: RoutineItem = { id: 'i', exerciseId: 'e', sets: 3, reps: '8' };
const set = (setNo: number, over: Partial<SetEntry> = {}): SetEntry => ({ id: `w:i:${setNo}${over.side ?? ''}`, workoutId: 'w', exerciseId: 'e', itemId: 'i', date: '2026-12-02', setNo, ...over });
const workout = (over: Partial<Workout> = {}): Workout => ({ id: 'w', date: '2026-12-02', startedAt: 1, spaceId: 's', title: 'Press', status: 'in_progress', logStyle: 'sets', items: [item], ...over });

beforeEach(async () => {
  for (const t of TABLES) await db.table(t).clear();
  await db.exercises.add(bench);
});
afterEach(() => vi.restoreAllMocks());

it('a weight with no reps is not a completed set', () => {
  expect(setsDone(item, [set(1, { weight: 40, reps: 8 }), set(2, { weight: 40 }), set(3, { weight: 40 })])).toBe(1);
});

describe('same as last time', () => {
  const slots = [{ setNo: 1 }, { setNo: 2 }, { setNo: 3 }];
  it('repeats only the sets that were done', () => {
    const one = set(1, { weight: 40, reps: 8 });
    expect(setsToRepeat(slots, [one])).toEqual([{ slot: { setNo: 1 }, from: one }]);
  });
  it('never makes a right side out of a left', () => {
    const sided = [{ setNo: 1, side: 'L' as const }, { setNo: 1, side: 'R' as const }];
    expect(setsToRepeat(sided, [set(1, { side: 'L', reps: 8 })]).map((r) => r.slot.side)).toEqual(['L']);
    expect(setsToRepeat(sided, [set(1, { reps: 8 })])).toHaveLength(2);
  });
});

it('a round whose save fails is still due, and is saved with the next ones', async () => {
  await db.workouts.add(workout());
  const method = { kind: 'emom', every: 10, rounds: 3 } as const;
  const phases = runPhases(method, 0, 0);
  let run: MethodRun = { id: 'r', workoutId: 'w', itemId: 'i', method, firstRound: 1, values: { reps: 5, weight: 20 }, ticked: 0, startedAt: 0 };
  vi.spyOn(db.sets, 'put').mockRejectedValueOnce(new Error('storage full'));
  await expect(saveAndCount(run, roundsDue(run, phases, 10))).rejects.toThrow('storage full');
  expect(roundsDue(run, phases, 20)).toEqual([1, 2]);
  run = await saveAndCount(run, roundsDue(run, phases, 20));
  run = await saveAndCount(run, roundsDue(run, phases, Infinity));
  expect(run.ticked).toBe(3);
  expect((await db.sets.toArray()).map((s) => s.setNo).sort()).toEqual([1, 2, 3]);
});

it('keeps the effort and back answers given before the session had begun', async () => {
  await db.workouts.add(workout());
  await finishSession('w', 'done', { answers: { rpe: 7, backResponse: 'Fine', checkArea: 'back' }, minutes: 30 });
  expect(await db.workouts.get('w')).toMatchObject({ status: 'done', rpe: 7, backResponse: 'Fine', minutes: 30 });
});

it('a finished card says what was done, not what was planned', () => {
  const done = workout({ status: 'done' });
  expect(doneLine(done, [set(1, { weight: 40, reps: 8 })], bench)).toBe('40 kg × 8');
  expect(doneLine(done, [], bench)).toBe('No sets logged');
  expect(doneLine(workout({ status: 'done', logStyle: 'session' }), [], bench)).toBeUndefined();
});

describe('giving a done programme day to another session', () => {
  const slot = (title: string, routineId?: string): ProgrammeSlot => ({ week: 1, day: 0, title, routineId });
  const programme = (s: ProgrammeSlot): Programme => ({ id: 'p', spaceId: 's', name: 'Block', startDate: '2026-11-30', weeks: 1, slots: [s], active: true });
  const isDone = async () => closedSlots((await db.programmes.get('p'))!, await db.workouts.toArray()).has('1-0');
  const log = (over: Partial<Workout>) => db.workouts.add(workout({ status: 'done', programmeId: 'p', slotKey: '1-0', ...over }));

  it('leaves the new session to do, and ticks the day again if the old one is put back', async () => {
    await db.programmes.add(programme(slot('Upper', 'upper')));
    await log({ title: 'Upper', routineId: 'upper' });
    await saveSlots('p', [slot('Lower', 'lower')]);
    expect(await isDone()).toBe(false);
    expect(programmeDue((await db.programmes.get('p'))!, await db.workouts.toArray(), '2026-11-30')?.title).toBe('Lower');
    expect(await db.workouts.count()).toBe(1);
    await saveSlots('p', [slot('Upper', 'upper')]);
    expect(await isDone()).toBe(true);
  });

  it('also when the day was cleared in between', async () => {
    await db.programmes.add(programme(slot('Upper', 'upper')));
    await log({ title: 'Upper', routineId: 'upper' });
    await saveSlots('p', []);
    await saveSlots('p', [slot('Lower', 'lower')]);
    expect(await isDone()).toBe(false);
  });

  it('starts the new session rather than resuming the old one', async () => {
    await db.programmes.add(programme(slot('Upper', 'upper')));
    await log({ title: 'Upper', routineId: 'upper', status: 'in_progress' });
    await saveSlots('p', [slot('Easy walk')]);
    const p = (await db.programmes.get('p'))!;
    expect(await startWorkout({ spaceId: 's', programme: p, slot: p.slots[0] })).not.toBe('w');
  });

  it('an edit that keeps the session keeps its tick', async () => {
    await db.programmes.add(programme(slot('Upper', 'upper')));
    await log({ title: 'Upper', routineId: 'upper' });
    await saveSlots('p', [{ ...slot('Upper body', 'upper'), targetMinutes: '40' }]);
    expect(await isDone()).toBe(true);
  });

  it('with no routine, goes by the name unless it was only renamed', async () => {
    await db.programmes.add(programme(slot('Easy walk')));
    await log({ title: 'Easy walk' });
    await saveSlots('p', [slot('Easy walk, 5 km')], { renamed: { week: 1, day: 0 } });
    expect(await isDone()).toBe(true);
    await saveSlots('p', [slot('Hill repeats')]);
    expect(await isDone()).toBe(false);
  });
});
