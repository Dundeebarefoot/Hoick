import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addPreset, addWeekB, getWeeks, ownExercise } from './actions';
import { CLASSICS } from './data/routines';
import { db } from './db/schema';
import { BUILT_IN, builtInFor } from './lib/library';

const swing = builtInFor({ name: 'Kettlebell swing' })!;

beforeEach(async () => {
  await Promise.all([db.exercises.clear(), db.routines.clear(), db.spaces.clear(), db.programmes.clear(), db.settings.clear()]);
});

describe('using a built-in exercise', () => {
  it('saves nothing until one is used, then one copy however often it is used', async () => {
    expect(await db.exercises.count()).toBe(0);
    const [a, b] = await Promise.all([ownExercise(swing), ownExercise(swing)]);
    expect(a.id).toBe(b.id);
    expect(a.id).not.toBe(swing.id);
    expect(await db.exercises.toArray()).toEqual([expect.objectContaining({ name: 'Kettlebell swing', libraryId: 'kettlebell-swing', needs: ['kettlebell'] })]);
  });

  it('uses the one you already have, under your name for it', async () => {
    await db.exercises.add({ id: 'mine', name: 'Two-hand swings', measure: 'reps', links: [] });
    expect((await ownExercise(swing)).id).toBe('mine');
    expect(await db.exercises.count()).toBe(1);
  });
});

describe('presets', () => {
  it('use only exercises that come with the app, by their own names', () => {
    const known = new Set(BUILT_IN.map((e) => e.name));
    expect(CLASSICS.flatMap((c) => c.sessions.flatMap((s) => s.items.map((i) => i.exercise))).filter((n) => !known.has(n))).toEqual([]);
  });

  it('are added as a programme, on their days, in a new Home when there is no place', async () => {
    const preset = CLASSICS.find((c) => c.key === 'starting-strength')!;
    const id = await addPreset(preset, { name: 'Winter' });
    expect(await db.programmes.get(id)).toMatchObject({ name: 'Winter', repeats: true, active: true, turns: true, turnDays: [0, 2, 4] });
    expect((await db.spaces.toArray()).map((s) => s.name)).toEqual(['Home']);
    const [a, b] = (await db.routines.toArray()).sort((x, y) => x.order - y.order);
    expect(a).toMatchObject({ name: 'Starting Strength A', programmeId: id });
    expect([a.days, b.days]).toEqual([undefined, undefined]); // The programme has the days: they are taken in turn.
    expect(await getWeeks()).toBeUndefined();
    expect(a.items[0].exerciseId).toBe(b.items[0].exerciseId); // The squat is one exercise in both.
    expect(await db.exercises.count()).toBe(4);

    // A second waits behind the first, shares its exercises and has a name of its own.
    const again = await addPreset(preset, { name: 'Winter' });
    expect(await db.programmes.get(again)).toMatchObject({ name: 'Winter 2', active: false });
    expect(await db.exercises.count()).toBe(4);
  });

  it('with one session have it on their days, in Week B too when there is one', async () => {
    const preset = CLASSICS.find((c) => c.key === 'machines')!;
    await addPreset(preset);
    expect((await db.routines.toArray())[0]).toMatchObject({ days: [0, 3] });
    expect((await db.routines.toArray())[0].daysB).toBeUndefined();
    await addWeekB();
    await addPreset(preset, { name: 'Again' });
    expect((await db.routines.toArray()).map((r) => r.daysB)).toEqual([[0, 3], [0, 3]]);
  });

  it('are saved with what was swapped, in every session it is in', async () => {
    const preset = CLASSICS.find((c) => c.key === 'starting-strength')!;
    const [squat, goblet] = ['Back squat', 'Goblet squat'].map((name) => BUILT_IN.find((e) => e.name === name)!);
    await addPreset(preset, { swaps: { [squat.id]: goblet } });
    const names = new Map((await db.exercises.toArray()).map((e) => [e.id, e.name]));
    expect((await db.routines.toArray()).map((r) => names.get(r.items[0].exerciseId))).toEqual(['Goblet squat', 'Goblet squat']);
    expect([...names.values()]).not.toContain('Back squat');
  });

  it('keep their supersets', async () => {
    await addPreset(CLASSICS.find((c) => c.key === 'recommended-routine')!);
    const items = (await db.routines.toArray())[0].items;
    expect(items[0].group).toBeTruthy();
    expect(items[0].group).toBe(items[1].group);
    expect(items[2].group).not.toBe(items[1].group);
    expect(items[1].eachSide).toBe(true);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });
});
