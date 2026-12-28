/**
 * Running a programme: starting, pausing, picking it up again, running it a second time, and what
 * came of it. Nothing logged is ever changed by any of these. The last part is pure.
 */
import { db, type Exercise, type Programme, type ProgrammeSlot, type Routine, type SetEntry, type Workout } from '../db/schema';
import { closedSlots, hasValue, isDated, setVolume, slotDate, slotKey, trainingSlots } from '../db/queries';
import { addDays, daysBetween, isoDate, weekdayIndex, weekStart } from './dates';
import { programmeCopy, routinesByDay } from './planning';
import { isDeload } from './deload';
import { letterOf, type WeekStart } from './weeks';
import { usesBodyWeight } from './bodyweight';
import { e1rm, metricValue, type Metric } from './stats';

/**
 * Where a dated programme starts from when picked up again: moved on by whole weeks, so that
 * the first session it had still to do when it was paused is not in the past.
 */
export function resumedStart(p: Programme, workouts: Workout[], today: string): string {
  if (!isDated(p)) return p.startDate;
  const closed = closedSlots(p, workouts);
  const next = trainingSlots(p).find((s) => !closed.has(slotKey(s)) && (!p.pausedOn || slotDate(p, s) >= p.pausedOn));
  const late = next ? daysBetween(slotDate(p, next), today) : 0;
  return late > 0 ? addDays(p.startDate, Math.ceil(late / 7) * 7) : p.startDate;
}

/** Make a programme the one in use. `pauseOthers` pauses every other one that is active. */
export async function activateProgramme(id: string, pauseOthers: boolean, today: string = isoDate()): Promise<void> {
  await db.transaction('rw', db.programmes, db.workouts, async () => {
    const p = await db.programmes.get(id);
    if (!p) return;
    if (pauseOthers) for (const o of await db.programmes.toArray()) if (o.active && o.id !== id) await pauseProgramme(o.id, today);
    const startDate = resumedStart(p, await db.workouts.where('programmeId').equals(id).toArray(), today);
    await db.programmes.update(id, { active: true, startDate, pausedOn: undefined });
  });
}

/** Set it aside. Its sessions, done and to come, stay as they are. */
export async function pauseProgramme(id: string, today: string = isoDate()): Promise<void> {
  await db.programmes.update(id, { active: false, pausedOn: today });
}

/**
 * The same programme again from the start, as its own programme, so the first run keeps its
 * results. "Block" is followed by "Block 2". A dated one begins on the same weekday as before.
 */
export function programmeAgain(p: Programme, names: string[], today: string): Programme {
  const base = p.name.replace(/ \d+$/, '');
  let n = 2;
  while (names.includes(`${base} ${n}`)) n++;
  const behind = daysBetween(p.startDate, today);
  const startDate = isDated(p) ? addDays(p.startDate, Math.max(0, Math.ceil(behind / 7)) * 7) : weekStart(today);
  return { ...programmeCopy(p, startDate), name: `${base} ${n}` };
}

/**
 * Every week of a programme filled from the weekly plan: Week A and Week B by turns, when there is
 * a Week B. A dated one may start on any day, so each of its days is looked up by its real date.
 */
export function slotsFromWeek(p: Programme, routines: Routine[], weeks: WeekStart[] | undefined): ProgrammeSlot[] {
  const plan = { A: routinesByDay(routines, 'A'), B: routinesByDay(routines, 'B') };
  return Array.from({ length: p.weeks * 7 }, (_, n) => {
    const slot = { week: Math.floor(n / 7) + 1, day: n % 7 };
    const date = slotDate(p, slot);
    const list = isDated(p) ? plan[letterOf(weekStart(date), weeks)][weekdayIndex(date)] : plan[weeks && slot.week % 2 === 0 ? 'B' : 'A'][slot.day];
    // A programme's day holds one session: the first on the list.
    return list.slice(0, 1).map((r) => ({ ...slot, title: r.name, routineId: r.id }));
  }).flat();
}

/* ── What came of it ── */

export interface LiftResult {
  exercise: Exercise;
  metric: Metric;
  /** The best of the first and of the latest session, by `metric`. */
  first: number;
  latest: number;
  /** How many sessions it was done in, leaving out deload weeks. */
  sessions: number;
}

export interface ProgrammeResults {
  weeks: { week: number; volume: number; sessions: number; deload: boolean }[];
  lifts: LiftResult[];
}

/**
 * The sessions that count for a programme. A repeating one owns no slots, so its sessions are those of its
 * routines, given a week number counted from the first; the others already carry theirs.
 */
export function sessionsOf(p: Programme, workouts: Workout[], routines: Pick<Routine, 'id' | 'programmeId'>[]): Workout[] {
  if (!p.repeats) return workouts.filter((w) => w.programmeId === p.id);
  const own = new Set(routines.filter((r) => r.programmeId === p.id).map((r) => r.id));
  const mine = workouts.filter((w) => w.routineId && own.has(w.routineId) && !w.programmeId);
  const first = weekStart(mine.reduce((min, w) => (w.date < min ? w.date : min), mine[0]?.date ?? isoDate()));
  return mine.map((w) => ({ ...w, programmeId: p.id, slotKey: `${Math.floor(daysBetween(first, w.date) / 7) + 1}-${weekdayIndex(w.date)}` }));
}

/** What a lift is compared by: its estimated one-rep max, or the reps, time or distance in all. */
function metricFor(e: Exercise, sets: SetEntry[]): Metric {
  if (e.measure === 'time') return 'time';
  if (e.measure === 'distance') return 'distance';
  return e.measure === 'weight_reps' && !usesBodyWeight(e) && sets.some((s) => e1rm(s) != null) ? 'e1rm' : 'reps';
}

/** The weight moved in each programme week so far, and each exercise's first session against its latest. */
export function programmeResults(p: Programme, workouts: Workout[], sets: SetEntry[], exercises: Exercise[]): ProgrammeResults {
  const done = workouts
    .filter((w) => w.programmeId === p.id && w.status === 'done' && w.slotKey)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
  const logged = new Map<string, SetEntry[]>(done.map((w) => [w.id, []]));
  for (const s of sets) if (hasValue(s)) logged.get(s.workoutId)?.push(s);
  const weekOf = (w: Workout) => Number(w.slotKey!.split('-')[0]);

  const last = done.reduce((m, w) => Math.max(m, weekOf(w)), 0);
  const weeks = Array.from({ length: last }, (_, i) => {
    const mine = done.filter((w) => weekOf(w) === i + 1);
    return {
      week: i + 1,
      volume: mine.flatMap((w) => logged.get(w.id)!).reduce((a, s) => a + setVolume(s), 0),
      sessions: mine.length,
      deload: mine.length ? mine.some((w) => w.deload) : isDeload(p, i + 1),
    };
  });

  const lifts = exercises.flatMap((exercise): LiftResult[] => {
    // Deload sessions are light on purpose, so they are neither where you began nor where you got to.
    const by = done.filter((w) => !w.deload).map((w) => logged.get(w.id)!.filter((s) => s.exerciseId === exercise.id));
    const metric = metricFor(exercise, by.flat());
    const values = by.map((s) => (s.length ? metricValue(s, metric) : undefined)).filter((v): v is number => v != null);
    return values.length ? [{ exercise, metric, first: values[0], latest: values[values.length - 1], sessions: values.length }] : [];
  });
  return { weeks, lifts: lifts.sort((a, b) => b.sessions - a.sessions || a.exercise.name.localeCompare(b.exercise.name)) };
}
