import type { Classic } from '../data/routines';
import type { RoutineItem } from '../db/schema';
import { missingFrom, type EquipmentKey } from './equipment';
import { BUILT_IN, builtInFor, type BuiltIn } from './library';
import { lengthLabel, sessionMinutes } from './length';
import { normaliseGroups } from './logging';

type ClassicSession = Classic['sessions'][number];

/** A classic session's exercises as a routine has them, still pointing at the built-in ones. */
export function classicItems(session: ClassicSession): RoutineItem[] {
  const items = session.items.flatMap(({ exercise: name, pair, ...target }, n): RoutineItem[] => {
    const e = builtInFor({ name });
    // A test checks every name, so none is ever left out.
    return e ? [{ id: `${n}`, exerciseId: e.id, ...target, eachSide: e.unilateral || undefined, ...(pair ? { group: pair } : {}) }] : [];
  });
  return normaliseGroups(items);
}

/** The exercises in a classic that this kit is not enough for, each once, by id. No kit said holds nothing back. */
export const classicMissing = (c: Classic, kit: readonly EquipmentKey[] | undefined): string[] => [
  ...new Set(c.sessions.flatMap((s) => s.items.map((i) => builtInFor({ name: i.exercise })!)).filter((e) => missingFrom(e, kit).length).map((e) => e.id)),
];

/** Whether every exercise in a classic can be done with this kit. */
export const classicFits = (c: Classic, kit: readonly EquipmentKey[]): boolean => !classicMissing(c, kit).length;

const BY_ID = new Map<string, BuiltIn>(BUILT_IN.map((e) => [e.id, e]));

/** About how long a classic session takes: "~45 min". */
export const classicLength = (session: ClassicSession): string | undefined => lengthLabel(sessionMinutes(classicItems(session), { exercises: BY_ID, timers: [] }));
