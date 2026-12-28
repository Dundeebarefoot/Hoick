import { useLiveQuery } from 'dexie-react-hooks';
import { db, type RoutineItem } from './db/schema';
import { lengthLabel, sessionMinutes, type SessionKind } from './lib/length';

/**
 * About how long a list of exercises takes, as "~45 min". Give the routine's id too and your own
 * pace in its past sessions counts, and the routine or session itself, for how it is logged. Undefined until it has loaded, or when there is no telling.
 */
export function useSessionLength(): (items: RoutineItem[], routineId?: string, kind?: SessionKind) => string | undefined {
  const data = useLiveQuery(async () => {
    const [exercises, timers, workouts] = await Promise.all([db.exercises.toArray(), db.timers.toArray(), db.workouts.where('status').equals('done').toArray()]);
    return { info: { exercises: new Map(exercises.map((e) => [e.id, e])), timers }, workouts };
  }, []);
  return (items, routineId, kind) => data && lengthLabel(sessionMinutes(items, data.info, routineId ? data.workouts.filter((w) => w.routineId === routineId) : [], kind));
}
