/**
 * Which routines belong to which programme, and which of them are on the schedule. A repeating
 * programme owns its routines (`Routine.programmeId`); one that changes week by week names them in
 * its days, and can share them. Pure.
 */
import type { Programme, Routine } from '../db/schema';

/** The repeating programme a routine belongs to, if there is one. One since deleted counts as none. */
export const ownerOf = (r: Pick<Routine, 'programmeId'>, programmes: Programme[]): Programme | undefined =>
  r.programmeId ? programmes.find((p) => p.repeats && p.id === r.programmeId) : undefined;

/** The routines whose days do not count now: those of repeating programmes that are not in use. */
export const offSchedule = (routines: Routine[], programmes: Programme[]): Set<string> =>
  new Set(routines.filter((r) => ownerOf(r, programmes)?.active === false).map((r) => r.id));

/** The page of a programme. Some ids start with "#", which an address would take for its end. */
export const programmePath = (id: string): string => `/programme/${encodeURIComponent(id)}`;

const byOrder = (a: Routine, b: Routine): number => a.order - b.order || a.name.localeCompare(b.name);

/** A programme's routines, in order. Single exercises on its week count only with `singles`. */
export function routinesOf(p: Programme, routines: Routine[], singles = false): Routine[] {
  const named = new Set(p.repeats ? [] : p.slots.map((s) => s.routineId));
  return routines.filter((r) => (p.repeats ? r.programmeId === p.id : named.has(r.id)) && (singles || !r.single)).sort(byOrder);
}

/** Programmes for a list: those in use first, then by name. */
export const programmesInOrder = (programmes: Programme[]): Programme[] =>
  [...programmes].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));

export interface RoutineGroup {
  /** None for the routines that are in no programme. */
  programme?: Programme;
  routines: Routine[];
}

/**
 * Every routine under the programme it belongs to, for choosing the programme first: programmes in
 * use at the top, routines in none at the end. A search narrows the routines by their own name, or
 * keeps all of a programme's when the programme is what was typed. Empty groups are left out.
 */
export function routineGroups(programmes: Programme[], routines: Routine[], search = ''): RoutineGroup[] {
  const typed = search.trim().toLowerCase();
  const inOne = new Set<string>();
  const groups: RoutineGroup[] = programmesInOrder(programmes).map((programme) => {
    const list = routinesOf(programme, routines);
    for (const r of list) inOne.add(r.id);
    return { programme, routines: list };
  });
  groups.push({ routines: routines.filter((r) => !r.single && !inOne.has(r.id)).sort(byOrder) });
  return groups
    .map((g) => (!typed || g.programme?.name.toLowerCase().includes(typed) ? g : { ...g, routines: g.routines.filter((r) => r.name.toLowerCase().includes(typed)) }))
    .filter((g) => g.routines.length);
}
