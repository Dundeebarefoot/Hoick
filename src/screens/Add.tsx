import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise, type Routine } from '../db/schema';
import { startWorkout } from '../actions';
import { activityOf } from '../lib/activities';
import { sessionPath } from '../lib/today';
import { useSessionLength } from '../useSessionLength';
import { Icon, Page, useBusy } from '../ui';
import { ExerciseBrowser } from './RoutineEdit';
import { RoutinePicker } from './RoutinePicker';

/**
 * What Today's "+" opens, as full screens: an exercise or a routine, done once, today. Neither
 * touches the weekly plan. A routine that is on today's schedule counts for today's card (`startWorkout`).
 */
export function AddScreen() {
  return (
    <Page title="Add to today" back backRight>
      <Link to="/add/exercise" state={{ step: true }} className="add-card">
        {Icon.exercises}
        <span>Exercise</span>
      </Link>
      <Link to="/add/routine" state={{ step: true }} className="add-card">
        {Icon.plan}
        <span>Routine</span>
      </Link>
    </Page>
  );
}

/**
 * Open a session in place of the choosing screens, so Back from it goes to Today rather than to
 * the choice again. From "+" there are two of them, so one step back is taken first.
 */
function useOpenSession() {
  const nav = useNavigate();
  const { state } = useLocation();
  return async (workoutId: string) => {
    const w = await db.workouts.get(workoutId);
    if (!w) return;
    if ((state as { step?: boolean } | null)?.step) {
      await new Promise<void>((done) => {
        window.addEventListener('popstate', () => setTimeout(done), { once: true });
        nav(-1);
        setTimeout(done, 400); // should the browser have nowhere to step back to
      });
    }
    nav(sessionPath(w), { replace: true });
  };
}

export function AddExerciseScreen() {
  const open = useOpenSession();
  // One session per tap, however fast the taps.
  const { run } = useBusy();
  const start = run(async (exercise: Exercise) => open(await startWorkout({ exercise })));
  return (
    <Page title="Exercise" back backRight>
      <ExerciseBrowser onPick={(e) => void start(e)} />
    </Page>
  );
}

export function AddRoutineScreen() {
  const open = useOpenSession();
  const lengthOf = useSessionLength();
  const { busy, run } = useBusy();
  const data = useLiveQuery(async () => {
    const [programmes, routines, spaces] = await Promise.all([db.programmes.toArray(), db.routines.toArray(), db.spaces.orderBy('order').toArray()]);
    return { programmes, routines, spaces };
  }, []);
  const start = run(async (r: Routine) =>
    open(await startWorkout({ spaceId: r.spaceId, routine: r, activity: activityOf(undefined, r, { space: data?.spaces.find((s) => s.id === r.spaceId)?.name }) })),
  );
  if (!data) return null;
  return (
    <Page title="Routine" back backRight>
      <RoutinePicker
        {...data}
        disabled={busy}
        sub={(r) => lengthOf(r.items, r.id, r)}
        onPick={(r) => void start(r)}
        empty={
          <Link to="/programme/new" className="btn primary block">
            Choose a programme
          </Link>
        }
      />
    </Page>
  );
}
