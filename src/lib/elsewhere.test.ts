import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db, TABLES, type Space } from '../db/schema';
import { addPreset, startWorkout } from '../actions';
import { CLASSICS } from '../data/routines';
import { missingIn } from './equipment';
import { moveSession } from './elsewhere';

const GYM: Space = { id: 'gym', name: 'Gym', color: '#000', order: 0, equipment: ['barbell', 'bench', 'plates', 'dumbbell'] };
const HOME: Space = { id: 'home', name: 'Home', color: '#000', order: 1, equipment: ['kettlebell'] };

beforeEach(async () => {
  await Promise.all(TABLES.map((t) => db.table(t).clear()));
  await db.spaces.bulkAdd([GYM, HOME]);
});

async function start() {
  await addPreset(CLASSICS.find((c) => c.key === 'starting-strength')!, { spaceId: 'gym' });
  const routine = (await db.routines.toArray()).find((r) => r.order === 0)!;
  routine.items[0].load = '60 kg';
  await db.routines.put(routine);
  return { routine, id: await startWorkout({ spaceId: 'gym', routine }) };
}

it('swaps what the other place cannot do, for today only, and swaps it back', async () => {
  const { routine, id } = await start();
  const { swapped, left } = await moveSession(id, 'home');
  expect(swapped + left.length).toBe(3);
  expect(swapped).toBeGreaterThan(1);
  const there = (await db.workouts.get(id))!;
  expect(there.spaceId).toBe('home');
  const now = await db.exercises.bulkGet(there.items.map((i) => i.exerciseId));
  expect(now.filter((e) => missingIn(e!, HOME).length)).toHaveLength(left.length);
  expect(new Set(there.items.map((i) => i.exerciseId)).size).toBe(3);
  expect((await db.routines.get(routine.id))!.items).toEqual(routine.items);

  await moveSession(id, 'gym');
  expect((await db.workouts.get(id))!.items).toEqual(routine.items);
});

it('leaves an exercise with sets logged as it is', async () => {
  const { id } = await start();
  const w = (await db.workouts.get(id))!;
  await db.sets.add({ id: 's1', workoutId: id, itemId: w.items[0].id, exerciseId: w.items[0].exerciseId, setNo: 1, reps: 5, date: w.date } as never);
  await moveSession(id, 'home');
  expect((await db.workouts.get(id))!.items[0].exerciseId).toBe(w.items[0].exerciseId);
  expect(await db.sets.count()).toBe(1);
});
