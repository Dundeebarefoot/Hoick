import type { RoutineItem, SetEntry } from '../db/schema';
import { hasResult } from '../db/queries';

/**
 * The exercise to do now, by id, or undefined when all are finished: the unfinished one logged most
 * recently, else the first unfinished. In a superset or circuit it is the one whose turn it is,
 * which is the first with the fewest sets done. Pure.
 */
export function nextItem(items: RoutineItem[], sets: SetEntry[], finished: (i: RoutineItem) => boolean): string | undefined {
  const open = items.filter((i) => !finished(i));
  const mine = (i: RoutineItem) => sets.filter((s) => s.itemId === i.id && hasResult(s));
  const lastAt = (i: RoutineItem) => Math.max(0, ...mine(i).map((s) => s.at ?? 0));
  const latest = open.reduce<RoutineItem | undefined>((best, i) => (lastAt(i) > (best ? lastAt(best) : 0) ? i : best), undefined);
  const now = latest ?? open[0];
  if (!now?.group) return now?.id;
  // A set of left and right is two entries, but one set.
  const done = (i: RoutineItem) => new Set(mine(i).map((s) => s.setNo)).size;
  return open.filter((i) => i.group === now.group).reduce((best, i) => (done(i) < done(best) ? i : best)).id;
}
