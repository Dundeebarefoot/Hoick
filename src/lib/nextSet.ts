// What weight the exercise screen offers for a set that is not logged yet.
//
// The rule (owner's report, 2 December 2026: "I changed it from 24 kg to 20 kg
// and it went back to 24"): follow last time, set by set, unless the weight was
// changed today. Once a set today was logged at a different weight from the one
// last time suggested for it, the sets after it follow today's weight instead.
// A pyramid repeated as it was (16, 20, 24) still follows last time.

import type { Side } from '../db/schema';

/** The parts of a logged set this needs. */
export interface LoggedSet {
  setNo: number;
  side?: Side;
  weight?: number;
  /** The other hand's, when the two differ. */
  weight2?: number;
}

/** Last time's set for a slot: the same set and side, else the same set, else last time's final set. */
export function lastTimeSet<T extends LoggedSet>(last: readonly T[] | undefined, setNo: number, side?: Side): T | undefined {
  if (!last?.length) return undefined;
  return (
    last.find((p) => p.setNo === setNo && p.side === side) ??
    last.find((p) => p.setNo === setNo) ??
    last[last.length - 1]
  );
}

/**
 * "Same as last time": which of the open slots to fill, each with the set it repeats. Only sets
 * really done last time, so one set done of three planned is repeated as one. A set logged without
 * sides stands for both, and either side for a set without; left alone never becomes right.
 */
export function setsToRepeat<S extends { setNo: number; side?: Side }, T extends LoggedSet>(slots: readonly S[], last: readonly T[]): { slot: S; from: T }[] {
  return slots.flatMap((slot) => {
    const same = last.filter((p) => p.setNo === slot.setNo);
    const from = same.find((p) => p.side === slot.side) ?? same.find((p) => !p.side || !slot.side);
    return from ? [{ slot, from }] : [];
  });
}

/**
 * The weight to offer for set `setNo` (and side), with the other hand's when the two differ.
 * - `last`: last time's sets of this exercise (empty or undefined if none);
 * - `today`: the sets already logged in this session for this exercise;
 * - `plan`: the routine's load as a number, used when there is no last time.
 */
export function expectedLoad(
  setNo: number,
  side: Side | undefined,
  last: readonly LoggedSet[] | undefined,
  today: readonly LoggedSet[],
  plan: number | undefined,
): { weight?: number; weight2?: number } {
  const suggested = (n: number, s?: Side) => {
    const prev = lastTimeSet(last, n, s);
    return prev?.weight != null ? { weight: prev.weight, weight2: prev.weight2 } : { weight: plan };
  };
  // The latest set logged today before this one, on the same side if there is one.
  const earlier = today
    .filter((e) => e.setNo < setNo && e.weight != null)
    .sort((a, b) => b.setNo - a.setNo || Number(b.side === side) - Number(a.side === side))[0];
  if (earlier) {
    const was: LoggedSet = { setNo, ...suggested(earlier.setNo, earlier.side) };
    if (earlier.weight !== was.weight || earlier.weight2 !== was.weight2) return { weight: earlier.weight, weight2: earlier.weight2 };
  }
  return suggested(setNo, side);
}
