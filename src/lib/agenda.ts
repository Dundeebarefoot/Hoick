/**
 * What is on each day, in one place, so Today, the week strip, the Week page and the calendar always
 * give the same answer: the routines on the week, and the sessions of programmes that change week by
 * week. Pure.
 */
import type { Programme, ProgrammeSlot, Routine, Workout } from '../db/schema';
import { closedSlots, isDated, nextSlot, programmeDue, scheduleWeek, slotDate, slotKey, trainingSlots, type CellState } from '../db/queries';
import { addDays, inWeek, weekStart } from './dates';
import { offSchedule } from './schedule';
import { withTurns } from './turns';
import type { WeekStart } from './weeks';

/** One session of a programme, on the day it was done or is to be done. */
export interface ProgrammeDay {
  slot: ProgrammeSlot;
  date: string;
  state: CellState;
  workout?: Workout;
}

const stateOf = (w: Workout): CellState => (w.status === 'in_progress' ? 'resume' : w.status);

/**
 * A week-by-week programme's sessions in the calendar week starting `monday`. What was logged sits on
 * the day it was logged. With calendar dates, the rest sit on theirs. Without, the next one still to do
 * is on the day Today offers it, and those after it follow, one a day, never before their own weekday;
 * later weeks show the programme weeks that come next, and a past week only what was logged.
 */
export function programmeDays(p: Programme, workouts: Workout[], monday: string, today: string): ProgrammeDay[] {
  if (!p.active || p.repeats) return [];
  const mine = workouts.filter((w) => w.programmeId === p.id && w.slotKey && !w.replaced);
  const closed = closedSlots(p, mine);
  const slots = trainingSlots(p);
  const going = new Map(mine.filter((w) => w.status === 'in_progress').map((w) => [w.slotKey!, w]));
  /** The session that settles a day of the programme: the one going, else the finished or skipped one. */
  const logged = (s: ProgrammeSlot) => closed.get(slotKey(s)) ?? going.get(slotKey(s));
  const here = slots.flatMap((slot): ProgrammeDay[] => {
    const workout = logged(slot);
    if (workout && inWeek(workout.date, monday)) return [{ slot, date: workout.date, state: stateOf(workout), workout }];
    if (!isDated(p) || !inWeek(slotDate(p, slot), monday)) return [];
    // A dated one done in another week still ticks its own day.
    return [{ slot, date: slotDate(p, slot), state: workout ? stateOf(workout) : 'open', workout }];
  });
  const inOrder = (list: ProgrammeDay[]) => list.sort((a, b) => a.date.localeCompare(b.date) || a.slot.week - b.slot.week || a.slot.day - b.slot.day);
  const thisMonday = weekStart(today);
  if (isDated(p) || monday < thisMonday) return inOrder(here);

  // The programme week worked on in these days, else the next one with something to do.
  const worked = mine.filter((w) => inWeek(w.date, thisMonday)).map((w) => Number(w.slotKey!.split('-')[0]));
  const week = worked.length ? Math.max(...worked) : nextSlot(p, mine)?.week;
  if (week === undefined) return inOrder(here);
  const open = (n: number) => slots.filter((s) => s.week === n && !logged(s));
  if (monday > thisMonday) {
    const ahead = Math.round((Date.parse(monday) - Date.parse(thisMonday)) / (7 * 86_400_000));
    return inOrder([...here, ...open(week + ahead).map((slot) => ({ slot, date: addDays(monday, slot.day), state: 'open' as const }))]);
  }
  const due = programmeDue(p, mine, today);
  const queue = open(week).filter((s) => s !== due);
  if (due) queue.unshift(due);
  let from = due ? today : addDays(today, 1);
  for (const slot of queue) {
    const own = addDays(monday, slot.day);
    const date = own > from ? own : from;
    if (!inWeek(date, monday)) break;
    here.push({ slot, date, state: 'open' });
    from = addDays(date, 1);
  }
  return inOrder(here);
}

/** One thing on one day: a routine of the week, or a programme's session. */
export interface AgendaItem {
  key: string;
  date: string;
  title: string;
  spaceId: string;
  state: CellState;
  workout?: Workout;
  /** The routine it does, if any. */
  routine?: Routine;
  /** Set for a session of a week-by-week programme. */
  programme?: Programme;
  slot?: ProgrammeSlot;
}

export interface AgendaData {
  routines: Routine[];
  programmes: Programme[];
  workouts: Workout[];
  weeks?: WeekStart[];
}

/**
 * Everything on the week starting `monday`, a list for each day. A routine that is on the week and also
 * the programme's session that day is one thing to do: once, as the programme's until it is done.
 */
export function agendaWeek({ routines, programmes, workouts, weeks }: AgendaData, monday: string, today: string): AgendaItem[][] {
  const cells = scheduleWeek(withTurns(routines, programmes, workouts, monday, today), workouts, monday, weeks, offSchedule(routines, programmes));
  const byId = new Map(routines.map((r) => [r.id, r]));
  const sessions = programmes.flatMap((p) => programmeDays(p, workouts, monday, today).map((d) => ({ p, ...d })));
  return cells.map((list, day) => {
    const date = addDays(monday, day);
    const mine = sessions.filter((s) => s.date === date);
    const shown = list.filter((c) => c.state !== 'open' || !mine.some((s) => s.slot.routineId === c.routine.id));
    return [
      ...shown.map((c): AgendaItem => ({ key: c.routine.id, date, title: c.routine.name, spaceId: c.workout?.spaceId ?? c.routine.spaceId, state: c.state, workout: c.workout, routine: c.routine })),
      ...mine
        .filter((s) => !shown.some((c) => (s.workout ? c.workout?.id === s.workout.id : c.routine.id === s.slot.routineId)))
        .map((s): AgendaItem => ({
          key: `${s.p.id}:${slotKey(s.slot)}`,
          date,
          title: s.slot.title,
          spaceId: s.workout?.spaceId ?? s.p.spaceId,
          state: s.state,
          workout: s.workout,
          routine: byId.get(s.slot.routineId ?? ''),
          programme: s.p,
          slot: s.slot,
        })),
    ];
  });
}

/**
 * What the calendar shows as planned in the weeks starting on these Mondays: everything from today on,
 * and what a programme with calendar dates still has open from before (missed).
 */
export const plannedItems = (data: AgendaData, mondays: string[], today: string): AgendaItem[] =>
  mondays.flatMap((m) => agendaWeek(data, m, today).flat()).filter((i) => i.state === 'open' && (i.date >= today || (!!i.programme && isDated(i.programme))));
