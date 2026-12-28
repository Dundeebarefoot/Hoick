/**
 * A repeating programme taken in turn: its routines follow each other in order over the training days,
 * so one that is missed is still the next to do. Which routine is on which day is worked out from what has
 * been logged, never stored. Pure.
 */
import type { Programme, Routine, Workout } from '../db/schema';
import { scheduleDayOf } from '../db/queries';
import { addDays, inWeek, weekDates, weekdayIndex } from './dates';
import { ownerOf, routinesOf } from './schedule';

/** Whether a programme goes by turn. */
export const inTurns = (p: Pick<Programme, 'repeats' | 'turns'> | undefined): boolean => !!p?.repeats && !!p.turns;

/** The weekdays it is trained on. */
export const turnDaysOf = (p: Pick<Programme, 'turnDays'>): number[] => (Array.isArray(p.turnDays) ? p.turnDays : []);

/** Its sessions so far, whatever became of them, oldest first. */
const sessionsIn = (list: Routine[], workouts: Workout[]): Workout[] => {
  const ids = new Set(list.map((r) => r.id));
  return workouts.filter((w) => !w.programmeId && !!w.routineId && ids.has(w.routineId)).sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
};

/** The routine that comes after the last one done or skipped: the first when none has been. */
export function nextInTurn(list: Routine[], workouts: Workout[], today: string): Routine | undefined {
  const last = sessionsIn(list, workouts).filter((w) => w.date <= today).pop();
  return list[(list.findIndex((r) => r.id === last?.routineId) + 1) % (list.length || 1)];
}

/**
 * The routines with the days they have in the week starting `monday`, for `scheduleWeek` to go by. Those of a
 * programme in turns sit where they were logged, then from today on take the training days one after
 * another. The rest are given back as they are.
 */
export function withTurns(routines: Routine[], programmes: Programme[], workouts: Workout[], monday: string, today: string): Routine[] {
  const taking = programmes.filter(inTurns);
  if (!taking.length) return routines;
  const days = new Map<string, Set<number>>();
  for (const p of taking) {
    const list = routinesOf(p, routines);
    for (const r of list) days.set(r.id, new Set());
    const mine = sessionsIn(list, workouts);
    for (const w of mine) if (inWeek(w.date, monday)) days.get(w.routineId!)!.add(scheduleDayOf(w));
    const training = turnDaysOf(p);
    const next = nextInTurn(list, workouts, today);
    if (!next || !training.length) continue;
    let turn = list.indexOf(next);
    const end = addDays(monday, 6);
    const week = weekDates(monday);
    // Today is taken once anything of the programme has been started on it.
    for (let date = mine.some((w) => w.date === today) ? addDays(today, 1) : today; date <= end; date = addDays(date, 1)) {
      if (!training.includes(weekdayIndex(date))) continue;
      if (week.includes(date)) days.get(list[turn].id)!.add(weekdayIndex(date));
      turn = (turn + 1) % list.length;
    }
  }
  return routines.map((r) => {
    const on = days.get(r.id);
    if (!on || !inTurns(ownerOf(r, programmes))) return r;
    const list = [...on].sort((a, b) => a - b);
    return { ...r, days: list, daysB: list };
  });
}

/** Whether anything at all is planned on a weekday, by the week or by turns. `off` are the routines not on the schedule. */
export const anyDays = (routines: Routine[], programmes: Programme[], off: ReadonlySet<string>): boolean =>
  routines.some((r) => !off.has(r.id) && !inTurns(ownerOf(r, programmes)) && (r.days?.length || r.daysB?.length)) ||
  programmes.some((p) => p.active && inTurns(p) && turnDaysOf(p).length > 0 && routinesOf(p, routines).length > 0);
