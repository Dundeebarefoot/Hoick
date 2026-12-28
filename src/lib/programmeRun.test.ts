import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, type Exercise, type Programme, type Routine, type SetEntry, type Workout } from '../db/schema';
import { lastItemFor, lastNotes, lastTime, programmeWeek, slotDate } from '../db/queries';
import { startWorkout } from '../actions';
import { addExercise, changePlan, removeExercise, reorderItems, routineChoice, swapExercise, updateRoutine } from './logging';
import { weekStrip } from './today';
import { activateProgramme, pauseProgramme, programmeAgain, programmeResults, resumedStart, slotsFromWeek } from './programmeRun';

// 28 December 2026 is a Monday. Mondays and Wednesdays, four weeks, the last a deload.
const programme = (over: Partial<Programme> = {}): Programme => ({
  id: 'p', spaceId: 's', name: 'Block', startDate: '2026-12-28', dated: false, weeks: 4, active: true, deloadWeeks: [4],
  slots: [1, 2, 3, 4].flatMap((week) => [0, 2].map((day) => ({ week, day, title: 'Strength', routineId: 'r' }))),
  ...over,
});
const session = (slotKey: string, date: string, over: Partial<Workout> = {}): Workout => ({
  id: slotKey, date, startedAt: 1, spaceId: 's', routineId: 'r', programmeId: 'p', slotKey, title: 'Strength', status: 'done', logStyle: 'sets', items: [{ id: 'i', exerciseId: 'squat', sets: 4 }], ...over,
});
const set = (workoutId: string, weight: number, reps: number, date = '2026-12-28'): SetEntry => ({ id: `${workoutId}:${weight}`, workoutId, itemId: 'i', exerciseId: 'squat', date, setNo: 1, weight, reps });
const squat: Exercise = { id: 'squat', name: 'Back squat', measure: 'weight_reps', links: [] };
const routine: Routine = { id: 'r', spaceId: 's', name: 'Strength', logStyle: 'sets', order: 0, items: [{ id: 'i', exerciseId: 'squat', sets: 4, reps: '5' }] };

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.exercises.add(squat);
  await db.routines.add(routine);
});

describe('a session in a deload week', () => {
  const start = async (week: number) => (await db.workouts.get(await startWorkout({ spaceId: 's', routine, programme: programme(), slot: programme().slots.find((s) => s.week === week) })))!;
  it('has half the sets, and only in that week', async () => {
    expect(await start(3)).not.toHaveProperty('deload');
    expect(await start(4)).toMatchObject({ deload: 100, items: [{ sets: 2 }] });
  });
  it('never changes the routine', async () => {
    const w = await start(4);
    expect(await changePlan(w.id, 'i', (i) => ({ ...i, sets: 1 }))).toBe(false);
    expect((await db.routines.get('r'))?.items[0].sets).toBe(4);
  });
  it('leaves the routine alone when its list is changed, and does not offer to', async () => {
    await db.exercises.add({ ...squat, id: 'row', name: 'Row' });
    await db.routines.update('r', { items: [routine.items[0], { id: 'j', exerciseId: 'row', sets: 3 }] });
    const before = (await db.routines.get('r'))!;
    const w = (await db.workouts.get(await startWorkout({ spaceId: 's', routine: before, programme: programme(), slot: programme().slots.find((s) => s.week === 4) })))!;
    expect(routineChoice(w, before, 'i', 'swap')).toBe(false);
    await reorderItems({ workoutId: w.id, routineId: 'r' }, 'j', 0);
    expect((await db.workouts.get(w.id))?.items.map((i) => i.id)).toEqual(['j', 'i']);
    await swapExercise(w.id, 'i', 'row', true);
    await addExercise(w.id, 'squat', true);
    await removeExercise(w.id, 'j', true);
    expect(await db.routines.get('r')).toEqual(before);
  });
  it('stays halved when the routine is edited meanwhile', async () => {
    const w = await start(4);
    await updateRoutine('r', { items: [{ ...routine.items[0], sets: 6 }] });
    expect((await db.workouts.get(w.id))?.items[0].sets).toBe(3);
  });
  it('shows its own note next time, but one without does not hide the note before', async () => {
    await db.workouts.bulkAdd([session('3-2', '2027-01-13', { notes: 'Go up' }), session('4-0', '2027-01-18', { deload: 80 })]);
    expect(await lastNotes(db, 'r')).toBe('Go up');
    await db.workouts.update('4-0', { notes: 'Narrower grip' });
    expect(await lastNotes(db, 'r')).toBe('Narrower grip');
  });
  it('is not the last time to go by', async () => {
    await db.workouts.bulkAdd([session('3-2', '2027-01-13'), session('4-0', '2027-01-18', { deload: 80, items: [{ id: 'i', exerciseId: 'squat', sets: 2 }] })]);
    await db.sets.bulkAdd([set('3-2', 70, 5, '2027-01-13'), set('4-0', 55, 5, '2027-01-18')]);
    expect((await lastTime(db, 'squat'))?.sets[0].weight).toBe(70);
    expect((await lastItemFor(db, 'squat'))?.sets).toBe(4);
  });
});

describe('pausing and switching', () => {
  it('switches by pausing the other one, or uses both', async () => {
    await db.programmes.bulkAdd([programme(), programme({ id: 'q', active: false })]);
    await activateProgramme('q', false, '2027-01-05');
    expect((await db.programmes.get('p'))?.active).toBe(true);
    await activateProgramme('q', true, '2027-01-05');
    expect(await db.programmes.get('p')).toMatchObject({ active: false, pausedOn: '2027-01-05' });
    await activateProgramme('p', true, '2027-02-01');
    expect(await db.programmes.get('p')).toMatchObject({ active: true, startDate: '2026-12-28' });
    expect(await db.programmes.get('p')).not.toHaveProperty('pausedOn');
  });
  it('moves a dated programme on by whole weeks, from the first session left when it was paused', () => {
    const p = programme({ dated: true, pausedOn: '2027-01-05' });
    // Week 1 was missed altogether: it stays missed. Wednesday 6 January is next, picked up on Thursday the 21st.
    expect(resumedStart(p, [], '2027-01-21')).toBe('2027-01-18');
    expect(resumedStart(p, [], '2027-01-06')).toBe('2026-12-28');
    expect(resumedStart({ ...p, startDate: '2027-03-01', pausedOn: undefined }, [], '2027-01-21')).toBe('2027-03-01');
  });
  it('keeps what was done', async () => {
    await db.programmes.add(programme());
    await db.workouts.add(session('1-0', '2026-12-28'));
    await pauseProgramme('p', '2026-12-29');
    expect(await db.workouts.count()).toBe(1);
  });
  it('runs again under the next free number', () => {
    const next = programmeAgain(programme({ name: 'Block 2', dated: true }), ['Block', 'Block 2'], '2027-02-03');
    expect(next).toMatchObject({ name: 'Block 3', startDate: '2027-02-08', deloadWeeks: [4], active: false });
    expect(next.id).not.toBe('p');
  });
});

it('fills every week from the weekly plan, A and B by turns', () => {
  const b = { ...routine, id: 'b', name: 'Other', daysB: [1] };
  const turns = [{ monday: '2026-12-28', letter: 'A' as const }];
  const slots = slotsFromWeek(programme({ weeks: 3 }), [{ ...routine, days: [0, 2] }, b], turns);
  expect(slots.map((s) => `${s.week}-${s.day} ${s.title}`)).toEqual(['1-0 Strength', '1-2 Strength', '2-1 Other', '3-0 Strength', '3-2 Strength']);
});

it('fills a dated programme by its real dates, whatever day it starts on', () => {
  const b = { ...routine, id: 'b', name: 'Other', daysB: [1] };
  // From Wednesday 30 December, in a week that is B: the Mondays and Tuesdays fall in the calendar week after.
  const p = programme({ dated: true, startDate: '2026-12-30', weeks: 2 });
  const slots = slotsFromWeek(p, [{ ...routine, days: [0, 2] }, b], [{ monday: '2026-12-28', letter: 'B' }]);
  expect(slots.map((s) => `${slotDate(p, s)} ${s.title}`)).toEqual(['2027-01-04 Strength', '2027-01-06 Strength', '2027-01-12 Other']);
});

describe('the programme on the week strip', () => {
  it('shows the week it is up to', () => {
    const done = [session('1-0', '2026-12-28'), session('1-2', '2026-12-30')];
    expect(programmeWeek(programme(), done, '2026-12-28').map((r) => [r.date, r.workout?.status])).toEqual([['2026-12-28', 'done'], ['2026-12-30', 'done']]);
    expect(programmeWeek(programme(), done, '2027-01-04').map((r) => r.slot.week)).toEqual([2, 2]);
    expect(programmeWeek(programme({ active: false }), done, '2027-01-04')).toEqual([]);
  });
  it('gives a routine on both plans one dot', () => {
    const strip = weekStrip([{ ...routine, days: [0] }], [], '2026-12-28', undefined, [programme()]);
    expect(strip.map((d) => d.dots.length)).toEqual([1, 0, 1, 0, 0, 0, 0]);
  });
});

describe('results', () => {
  const workouts = [session('1-0', '2026-12-28'), session('3-0', '2027-01-11'), session('4-0', '2027-01-18', { deload: 80 })];
  const sets = [set('1-0', 60, 5), set('3-0', 72, 5), set('4-0', 57.5, 5), set('elsewhere', 200, 5)];
  it('adds up each week and compares the first session with the latest, deloads aside', () => {
    const r = programmeResults(programme(), workouts, sets, [squat, { ...squat, id: 'other' }]);
    expect(r.weeks.map((w) => [w.week, w.volume, w.deload])).toEqual([[1, 300, false], [2, 0, false], [3, 360, false], [4, 287.5, true]]);
    expect(r.lifts).toHaveLength(1);
    expect(r.lifts[0]).toMatchObject({ metric: 'e1rm', first: 70, latest: 84, sessions: 2 });
  });
});
