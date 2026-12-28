/**
 * The log as a spreadsheet someone else can read: what was done in each session (a row for each
 * exercise), what each week added up to, and every set. Finished sessions only, oldest first.
 *
 * Meant to be shared, so it leaves out the body weight and the answers about your back (or
 * whichever part is asked about). Session notes are in it. Pure.
 */
import type { Exercise, Programme, RoutineItem, SetEntry, Track, Workout } from '../db/schema';
import { formatSeconds, hasValue, itemIn, methodIn, setsLine, setVolume, straightIn } from '../db/queries';
import { shownAs } from './bodyweight';
import { loggedLine } from './method';
import { targetLine } from './prescription';
import { shortOf } from './shortfall';
import { e1rm, summarise } from './stats';
import type { SheetTable } from './xlsx';

export interface LogData {
  exercises: Exercise[];
  programmes: Programme[];
  workouts: Workout[];
  sets: SetEntry[];
  tracks: Track[];
}

export interface LogScope {
  /** First date to count, inclusive. */
  since?: string;
  /** Only this programme's sessions. */
  programmeId?: string;
}

const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places;
/** What was logged, in one line. "5-4" is only written for a planned ladder: in a table it would read as a range. */
const lineOf = (sets: SetEntry[], e: Exercise, w: Workout, item?: RoutineItem) =>
  item && !item.repsBySet?.length && !item.method && !straightIn(w, sets) ? setsLine(sets, shownAs(e)) : loggedLine(sets, shownAs(e), methodIn(w, sets), straightIn(w, sets));
/** Nothing rather than 0, for a column that does not apply. */
const some = (n: number) => (n ? round(n) : undefined);

export function logTables(data: LogData, scope: LogScope, today: string): SheetTable[] {
  const workouts = data.workouts
    .filter((w) => w.status === 'done' && (!scope.since || w.date >= scope.since) && (!scope.programmeId || w.programmeId === scope.programmeId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
  const exercises = new Map(data.exercises.map((e) => [e.id, e]));
  const programmes = new Map(data.programmes.map((p) => [p.id, p]));
  const setsOf = new Map<string, SetEntry[]>();
  for (const s of data.sets) if (hasValue(s)) setsOf.set(s.workoutId, [...(setsOf.get(s.workoutId) ?? []), s]);

  const done: SheetTable['rows'] = [];
  const every: SheetTable['rows'] = [];
  for (const w of workouts) {
    const programme = programmes.get(w.programmeId ?? '');
    const from = programme && (w.slotKey ? `${programme.name}, week ${w.slotKey.split('-')[0]}${w.deload ? ' (deload)' : ''}` : programme.name);
    const about = (first: boolean) => (first ? [w.minutes, w.rpe, w.notes] : [undefined, undefined, undefined]);
    const start = done.length;

    // One group for each place in the session, in its order; sets from before places were kept go by exercise.
    const groups = new Map<string, SetEntry[]>(w.items.map((i) => [i.id, []]));
    for (const s of setsOf.get(w.id) ?? []) {
      const key = itemIn(w, [s])?.id ?? s.exerciseId;
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    for (const [key, unsorted] of groups) {
      const sets = unsorted.sort((a, b) => a.setNo - b.setNo || (a.side ?? '').localeCompare(b.side ?? ''));
      const item = w.items.find((i) => i.id === key);
      const e = exercises.get(item?.exerciseId ?? sets[0]?.exerciseId);
      const ticked = !!item && !!w.checked?.includes(item.id);
      // A session ticked off rather than logged still says what was done; anything else with no sets was not done.
      if (!sets.length && !(ticked && w.logStyle === 'session')) continue;
      const name = e?.name ?? 'Deleted exercise';
      const planned = item && targetLine(item);
      const best = e?.measure === 'weight_reps' && shownAs(e) !== 'bodyweight' ? Math.max(0, ...sets.map((s) => e1rm(s) ?? 0)) : 0;
      done.push([
        { date: w.date },
        w.title,
        name,
        !sets.length ? 'Done' : e ? lineOf(sets, e, w, item) : `${sets.length} sets`,
        planned,
        e && sets.length && shortOf(item, e, sets) ? 'Yes' : undefined,
        some(sets.reduce((a, s) => a + setVolume(s), 0)),
        some(best),
        from,
        ...about(done.length === start),
      ]);
      for (const s of sets) {
        every.push([
          { date: w.date },
          w.title,
          name,
          s.setNo,
          s.side === 'L' ? 'Left' : s.side === 'R' ? 'Right' : undefined,
          s.weight,
          s.weight != null ? (s.count ?? 1) : undefined,
          s.reps,
          s.seconds != null ? formatSeconds(s.seconds) : undefined,
          s.metres,
          some(setVolume(s)),
          ...(s.weight2 != null ? [s.weight2] : []),
        ]);
      }
    }
    // A session with nothing listed (a run, say) still has its row.
    if (done.length === start) {
      const metres = data.tracks.filter((t) => t.workoutId === w.id && t.endedAt).reduce((a, t) => a + t.metres, 0);
      done.push([{ date: w.date }, w.title, undefined, metres ? `${round(metres / 1000, 2)} km` : undefined, undefined, undefined, undefined, undefined, from, ...about(true)]);
    }
  }

  const col = (title: string, width: number) => ({ title, width });
  const everySet = [col('Date', 16), col('Session', 20), col('Exercise', 26), col('Set', 6), col('Side', 7), col('Weight (kg)', 12), col('How many', 10), col('Reps or rounds', 14), col('Time', 8), col('Metres', 8), col('Weight moved (kg)', 17)];
  // Only for someone who has used a different weight in each hand.
  const uneven = every.some((row) => row.length > everySet.length);

  const weeks = summarise({ workouts, sets: data.sets, tracks: data.tracks }, { since: scope.programmeId ? undefined : scope.since }, today).weeks;
  // Start with the first session, not with empty weeks before it.
  while (weeks.length && !weeks[0].sessions) weeks.shift();
  // A programme finished long ago ends with its last session, not with empty weeks up to today.
  while (scope.programmeId && weeks.length && !weeks[weeks.length - 1].sessions) weeks.pop();

  return [
    {
      name: 'Workouts',
      columns: [col('Date', 16), col('Session', 20), col('Exercise', 26), col('Done', 30), col('Planned', 16), col('Fell short', 10), col('Weight moved (kg)', 17), col('Est. 1RM (kg)', 13), col('Programme', 24), col('Minutes', 9), col('Effort (1–10)', 12), col('Notes', 40)],
      rows: done,
    },
    {
      name: 'Weeks',
      columns: [col('Week starting', 16), col('Sessions', 10), col('Minutes', 10), col('Weight moved (kg)', 17)],
      rows: weeks.map((k) => [{ date: k.start }, k.sessions, k.minutes, round(k.volume)]),
    },
    {
      name: 'Every set',
      columns: uneven ? [...everySet, col('Other hand (kg)', 14)] : everySet,
      rows: every,
    },
  ];
}
