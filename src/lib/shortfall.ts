/**
 * Whether what was logged fell short of the plan, so a missed rep or set is there to see the next
 * time ("60 kg × 5, 5, 3 · short of 3 × 5"). Pure.
 */
import type { Exercise, RoutineItem, SetEntry } from '../db/schema';
import { hasResult, targetMetres, targetSeconds } from '../db/queries';
import { usesBodyWeight } from './bodyweight';
import { sidesOf } from './logging';
import { isStraight, ladderTotal } from './method';
import { targetLine } from './prescription';

/**
 * The fewest reps a target asks for: "5", "5+" and "5 each side" → 5, "8–12" → 8. Undefined for
 * anything less plain ("10/8/6", "AMRAP", "30 s"): better to say nothing than to call it a miss.
 */
export function leastReps(text: string | undefined): number | undefined {
  const m = /^\s*(\d+)\s*(?:[-–]\s*\d+\s*)?\+?\s*(?:reps?)?\s*(?:(?:each|per|a|\/)\s*(?:side|arm|leg))?\s*$/i.exec(text ?? '');
  return m ? Number(m[1]) : undefined;
}

/** The most reps a target asks for: "8–12" → 12, "5" → 5. */
function mostReps(text: string | undefined): number | undefined {
  const least = leastReps(text);
  return least && Number(/[-–]\s*(\d+)/.exec(text!)?.[1] ?? least);
}

/**
 * Whether an exercise is ready for more: last time, every planned set reached the top of its reps. Only for
 * plain sets of reps; a timed format, a hold or a distance says nothing here.
 */
export function readyToGoUp(last: { sets: SetEntry[]; item?: RoutineItem } | undefined, exercise: Pick<Exercise, 'name' | 'measure' | 'bodyweight'>): boolean {
  const item = last?.item;
  if (!last || !item?.sets || item.method || item.rungs || item.repsBySet?.length) return false;
  if (exercise.measure !== 'weight_reps' && exercise.measure !== 'reps') return false;
  const most = mostReps(item.reps);
  if (!most || shortOf(item, exercise, last.sets)) return false;
  return last.sets.filter((s) => hasResult(s) && s.setNo <= item.sets!).every((s) => (s.reps ?? 0) >= most);
}

/** The least one set should hold, and which of its values says so. Undefined when the plan does not say. */
function leastFor(item: RoutineItem, measure: Exercise['measure'], setNo: number): { key: 'reps' | 'seconds' | 'metres'; least: number } | undefined {
  const as = (key: 'reps' | 'seconds' | 'metres', least: number | undefined) => (least ? { key, least } : undefined);
  // A timed format's rounds are saved at whatever number was shown at Start, so only the count of rounds is a target.
  if (item.method) return undefined;
  if (isStraight(item)) return as('reps', ladderTotal(item.rungs!, item.eachSide));
  if (item.repsBySet?.length) return as('reps', item.repsBySet[setNo - 1]);
  if (measure === 'time') return as('seconds', targetSeconds(item.reps));
  if (measure === 'distance') return as('metres', targetMetres(item.reps));
  return measure === 'rounds' ? undefined : as('reps', leastReps(item.reps));
}

/** What the sets fell short of, as the plan reads ("3 × 5"), or undefined when they did not, or nothing was logged. */
export function shortOf(item: RoutineItem | undefined, exercise: Pick<Exercise, 'name' | 'measure' | 'bodyweight'>, sets: SetEntry[]): string | undefined {
  const logged = sets.filter(hasResult);
  // An AMRAP has no number to reach.
  if (!item || !logged.length || item.method?.kind === 'amrap') return undefined;
  const planned = item.method ? item.method.rounds : (item.sets ?? item.repsBySet?.length ?? 1);
  // A body weight exercise is counted in reps, whatever its measure.
  const measure = usesBodyWeight(exercise) ? 'reps' : exercise.measure;
  for (let setNo = 1; setNo <= planned; setNo++) {
    const target = leastFor(item, measure, setNo);
    for (const side of sidesOf(item)) {
      const s = logged.find((e) => e.setNo === setNo && e.side === side);
      if (!s || (target && (s[target.key] ?? 0) < target.least)) return item.method ? `${planned} rounds` : targetLine(item) || undefined;
    }
  }
  return undefined;
}
