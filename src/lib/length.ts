/**
 * About how long a session takes, to show before it starts: its sets, rests and rounds added up,
 * then put right by how long you really took the last few times. Pure.
 */
import type { Exercise, LogStyle, RoutineItem, TimerPreset, Workout } from '../db/schema';
import { targetMetres, targetSeconds } from '../db/queries';
import { attachedFormat } from './deload';
import { attachedTimer } from './exerciseTimer';
import { runsOf } from './logging';
import { asTimed, isStraight, ladderTotal, methodPhases, tickOffPlan } from './method';
import { weekTargets } from './prescription';
import { totalSeconds } from './timer';

/** Guesses for what a routine does not say, all in seconds. */
const REP = 3;
/** Between sets, when no rest is given: nobody goes straight on. */
const REST = 60;
/** Getting to the next exercise and setting it up. */
const CHANGE = 60;
/** Between the exercises of a superset. */
const TURN = 15;
/** Reps in a set that names none. */
const REPS = 10;
/** Carries and sleds go at about walking pace: 1 metre a second. */
const CARRY_LIMIT = 400;

/** What the sums need besides the list: the exercises by id, and the saved timers. */
export interface LengthInfo {
  exercises: ReadonlyMap<string, Exercise>;
  timers: TimerPreset[];
}

/** How the session is done, which decides what an attached timer does: a routine or a session has both. */
export interface SessionKind {
  logStyle?: LogStyle;
  deload?: number | boolean;
}

/** An exercise with its attached timer's rounds, as the screen it is done on will have it. */
function withTimer(item: RoutineItem, preset: TimerPreset | undefined, inGroup: boolean, kind: SessionKind): RoutineItem {
  if (kind.logStyle !== 'sets') return tickOffPlan(item, preset, inGroup);
  const m = attachedFormat(item, preset, inGroup, !!kind.deload);
  return m ? asTimed(item, m) : item;
}

/** One set of an exercise, or undefined for a distance too far to guess the pace of. */
function setSeconds(item: RoutineItem, e: Exercise, set: number): number | undefined {
  // "5 each side" says it in words; `eachSide` says it as a tick.
  const sides = item.eachSide || /side/i.test(item.reps ?? '') ? 2 : 1;
  if (isStraight(item)) return ladderTotal(item.rungs!, item.eachSide) * REP;
  const text = weekTargets(item.reps)?.weeks[0].text ?? item.reps;
  if (!item.repsBySet?.length) {
    const time = targetSeconds(text);
    if (time) return time * sides;
    const metres = targetMetres(text);
    if (metres || e.measure === 'distance') return metres && metres < CARRY_LIMIT ? metres * sides : undefined;
    if (e.measure === 'time') return 30 * sides;
  }
  // "8–12" is about 10. A set of a complex is so many rounds, each with its own reps.
  const range = text?.match(/(\d+)(?:\s*[–-]\s*(\d+))?/);
  const middle = range ? (Number(range[1]) + Number(range[2] ?? range[1])) / 2 : undefined;
  const round = e.measure === 'rounds' ? Math.max(1, (e.parts ?? []).reduce((n, p) => n + p.reps, 0)) : 1;
  const reps = item.repsBySet?.[set] ?? middle ?? (e.measure === 'rounds' ? 1 : REPS);
  return reps * round * REP * sides;
}

/** A whole list of exercises, in seconds. Undefined when it is empty or part of it can't be told. */
export function planSeconds(items: RoutineItem[], { exercises, timers }: LengthInfo, kind: SessionKind = {}): number | undefined {
  const known = items.filter((i) => exercises.has(i.exerciseId));
  if (!known.length) return undefined;
  let total = 0;
  for (const run of runsOf(known)) {
    // As the exercise screen has it: one with no rest of its own takes the superset's.
    const shared = run.find((i) => i.rest)?.rest ?? REST;
    const plans = run.map((i) => {
      const e = exercises.get(i.exerciseId)!;
      return { e, item: withTimer(i, attachedTimer(e, timers), run.length > 1, kind) };
    });
    const setsOf = (i: RoutineItem) => i.repsBySet?.length || Math.max(1, i.sets ?? 1);
    const rounds = Math.max(...plans.map((p) => setsOf(p.item)));
    const alone = plans.length === 1 ? plans[0].item.method : undefined;
    if (alone) total += totalSeconds(methodPhases(alone));
    else {
      for (let n = 0; n < rounds; n++) {
        const now = plans.filter((p) => n < setsOf(p.item));
        for (const p of now) {
          const s = setSeconds(p.item, p.e, n);
          if (s === undefined) return undefined;
          total += s;
        }
        total += (now.length - 1) * TURN;
        if (n < rounds - 1) total += now[now.length - 1].item.rest ?? shared;
      }
    }
  }
  return total + (known.length - 1) * CHANGE;
}

/** How many finished sessions it takes to know your own pace, and how many of the latest to go by. */
const ENOUGH = 2;
const LATEST = 5;

const median = (list: number[]): number => {
  const s = [...list].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2;
};

/**
 * Minutes for a list of exercises. `past` are the sessions of the same routine: your usual pace
 * there beside what their own lists add up to, so it still holds after the routine is changed. A
 * list that can't be added up (a long run) goes by the minutes alone. Undefined when unknown.
 */
export function sessionMinutes(items: RoutineItem[], info: LengthInfo, past: Workout[] = [], kind: SessionKind = {}): number | undefined {
  const plan = planSeconds(items, info, kind);
  // One the app closed itself has minutes that may stop at the last set, or run on.
  const done = past
    .filter((w) => w.status === 'done' && !w.autoClosed && w.minutes)
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt)
    .slice(0, LATEST);
  if (plan === undefined) {
    return items.length && done.length >= ENOUGH ? median(done.map((w) => w.minutes!)) : undefined;
  }
  const pace = done.flatMap((w) => {
    const planned = planSeconds(w.items, info, w);
    return planned ? [(w.minutes! * 60) / planned] : [];
  });
  // A session typed in afterwards, or left open over lunch, says little: stay near the sums.
  const own = pace.length >= ENOUGH ? Math.min(1.8, Math.max(0.6, median(pace))) : 1;
  return (plan * own) / 60;
}

/** "~45 min": to the nearest 5 minutes, since it is only a guess. Under 5 it says 5. */
export function lengthLabel(minutes: number | undefined): string | undefined {
  if (minutes === undefined) return undefined;
  const m = Math.max(5, Math.round(minutes / 5) * 5);
  if (m < 90) return `~${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `~${h} h ${m % 60} min` : `~${h} h`;
}
