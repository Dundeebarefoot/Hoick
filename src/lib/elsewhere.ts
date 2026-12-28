/**
 * Doing today's session at another place: what that place has no equipment for is swapped for something
 * alike, for this session only. The routine is never changed.
 */
import { getMyKit, ownExercise } from '../actions';
import { db } from '../db/schema';
import { hasValue } from '../db/queries';
import { kitOf, missingFrom } from './equipment';
import { swapItem } from './logging';
import { bestSwap } from './swap';

/**
 * Move an open session to a place. An exercise the place can do stays, or goes back to the routine's own if
 * it was swapped before; one with sets logged is left alone. Gives back how many changed, and the names of
 * those with nothing alike to do there.
 */
export async function moveSession(workoutId: string, spaceId: string): Promise<{ swapped: number; left: string[] }> {
  const left: string[] = [];
  let swapped = 0;
  const [w, space, mine] = await Promise.all([db.workouts.get(workoutId), db.spaces.get(spaceId), getMyKit()]);
  if (!w || !space) return { swapped, left };
  const kit = kitOf(space) ?? mine;
  const routine = w.routineId ? await db.routines.get(w.routineId) : undefined;
  const logged = new Set((await db.sets.where('workoutId').equals(workoutId).toArray()).filter(hasValue).map((s) => s.itemId));
  const inUse = w.items.map((i) => i.exerciseId);
  for (const [n, item] of w.items.entries()) {
    if (logged.has(item.id) || w.checked?.includes(item.id)) continue;
    const own = await db.exercises.toArray();
    const now = own.find((e) => e.id === item.exerciseId);
    const planned = routine?.items.find((i) => i.id === item.id);
    const first = own.find((e) => e.id === planned?.exerciseId) ?? now;
    if (!first) continue;
    const to = [first, ...(now ? [now] : [])].find((e) => !missingFrom(e, kit).length) ?? bestSwap(first, own, kit, inUse);
    if (!to) {
      left.push(first.name);
      continue;
    }
    const { id } = await ownExercise(to);
    if (id === item.exerciseId) continue;
    await swapItem(workoutId, item.id, id);
    // Back to the routine's own exercise: its weight and note come back too, unless this is an easier week.
    if (planned?.exerciseId === id && !w.deload) {
      await db.workouts.where('id').equals(workoutId).modify((x) => {
        x.items = x.items.map((i) => (i.id === item.id ? { ...planned } : i));
      });
    }
    inUse[n] = id;
    swapped++;
  }
  await db.workouts.update(workoutId, { spaceId });
  return { swapped, left };
}
