import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise, type Routine, type RoutineItem, type Space } from '../db/schema';
import { programmeDue, type WeekCell } from '../db/queries';
import { isDeload, lightItem } from '../lib/deload';
import { dayMonth, parseIso, weekRangeLabel, weekStart, weekdayIndex, weekdayLong } from '../lib/dates';
import { activityLabel, activityOf, knownActivity, type ActivityKey as Activity } from '../lib/activities';
import { cardLine, nextUpIndex, oneOffs, sessionPath, todaysCells, weekStrip, type StripDay } from '../lib/today';
import { weekTitle } from '../lib/weeks';
import { routinesBySpace } from '../lib/routinesBySpace';
import { getMyKit, getWeeks, startWorkout } from '../actions';
import { useToday } from '../useToday';
import { InstallRow, installIcon } from '../install';
import { BackupNudge, BackupStep } from './AutoBackup';
import { useTrack } from '../trackContext';
import { ActivityIcon } from '../icons';
import { Icon, Sheet, useBusy } from '../ui';
import { displayColour } from '../lib/colours';
import { paperStyle, tiltFor } from '../lib/paper';
import { ExercisePicker } from './RoutineEdit';
import { RoutinesBySpace } from './RoutinesBySpace';
import { useSessionLength } from '../useSessionLength';
import { useWide } from '../useWide';

const STATE_WORD: Record<WeekCell['state'], string> = { open: '', done: ', done', skipped: ', skipped', resume: ', in progress' };

/**
 * The "+" sheet: everything off the schedule. A single exercise, or any routine (its space first), run once; neither
 * touches the routine or the weekly schedule (that is Plan's job),
 * `single` opens straight at choosing an exercise, as the first steps do. And a routine on today's schedule counts for today's card (`startWorkout`). Then the gym pass
 * and tracking a route. A space's own page is at the end of its routines.
 */
function OneOffSheet({ spaces, routines, single = false, onClose }: { spaces: Space[]; routines: Routine[]; single?: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const lengthOf = useSessionLength();
  const [picking, setPicking] = useState(single);
  // The space whose routines are showing, once one is tapped.
  const [openId, setOpenId] = useState<string>();
  const groups = routinesBySpace(spaces, routines);
  const open = groups.find((g) => g.space.id === openId);

  // One session per tap, however fast the taps: later ones are ignored while the first saves.
  const { busy, run } = useBusy();
  const go = run(async (start: () => Promise<string>) => {
    const workoutId = await start();
    onClose();
    nav(`/workout/${workoutId}`);
  });
  // A single exercise goes straight to its inputs, skipping the one-item list. Back comes here.
  const goSingle = run(async (exercise: Exercise) => {
    const workoutId = await startWorkout({ exercise });
    const item = (await db.workouts.get(workoutId))?.items[0];
    onClose();
    nav(item ? `/workout/${workoutId}/exercise/${item.id}` : `/workout/${workoutId}`);
  });

  // Choosing the exercise takes the sheet's place; closing it comes back to this sheet.
  if (picking) return <ExercisePicker title="Single exercise" onClose={() => (single ? onClose() : setPicking(false))} onPick={(e) => void goSingle(e)} />;

  const choose = (
    <RoutinesBySpace
      groups={groups}
      openId={openId}
      onOpen={setOpenId}
      disabled={busy}
      sub={(r) => lengthOf(r.items, r.id, r) ?? ''}
      onPick={(r) => {
        const space = groups.find((g) => g.space.id === r.spaceId)?.space;
        void go(() => startWorkout({ spaceId: r.spaceId, routine: r, activity: activityOf(undefined, r, { space: space?.name }) }));
      }}
      foot={({ space }) => (
        <Link to={`/space/${space.id}`} className="row quiet-row">
          <div className="grow">Open this space</div>
          {Icon.chevRight}
        </Link>
      )}
    />
  );

  // A space's routines take the sheet's place, with a way back.
  if (open)
    return (
      <Sheet title={open.space.name} onClose={onClose}>
        {choose}
      </Sheet>
    );

  return (
    <Sheet title="Something else" onClose={onClose}>
      <p className="sub">Just for today; your plan is unchanged.</p>
      {/* A single exercise goes in the first space, or a new "Home" on a fresh install (startWorkout).
          "Quick session" (an empty session by name) was here until 2 December 2026. */}
      <div className="card flush">
        <button className="row" disabled={busy} onClick={() => setPicking(true)}>
          {Icon.plus}
          <div className="grow">
            <div className="title">Single exercise</div>
          </div>
          {Icon.chevRight}
        </button>
      </div>
      {groups.length > 0 && (
        <>
          <div className="group-label">Or a routine</div>
          {choose}
        </>
      )}

      {/* Off the schedule altogether (moved here from the Week page, so there is one "+"). */}
      <div className="group-label">More</div>
      <div className="card flush">
        <Link to="/pass" className="row">
          {Icon.pass}
          <div className="grow">
            <div className="title">Gym pass</div>
          </div>
          {Icon.chevRight}
        </Link>
        <Link to="/track/new" className="row">
          {Icon.route}
          <div className="grow">
            <div className="title">Track a run, walk or ride</div>
          </div>
          {Icon.chevRight}
        </Link>
      </div>
    </Sheet>
  );
}


/**
 * A fresh install: the few things worth doing first, in the order they help. Each is optional, and
 * the whole list goes once there is a routine or a session.
 */
function FirstSteps({ hasKit, onSingle }: { hasKit: boolean; onSingle: () => void }) {
  return (
    <>
      <div className="card flush">
        <InstallRow>
          {(tap) => (
            <button type="button" className="row" onClick={tap}>
              {installIcon}
              <div className="grow">
                <div className="title">Add to home screen</div>
                <div className="sub">Opens like an app, with no signal too</div>
              </div>
              {Icon.chevRight}
            </button>
          )}
        </InstallRow>
        <BackupStep />
        <Link to="/profile" className="row">
          {Icon.exercises}
          <div className="grow">
            <div className="title">Tick the kit you have</div>
            <div className="sub">Hides exercises you can’t do</div>
          </div>
          {hasKit ? Icon.check : Icon.chevRight}
        </Link>
        <Link to="/classics" className="row">
          {Icon.plan}
          <div className="grow">
            <div className="title">Choose a routine</div>
            <div className="sub">Yours to change</div>
          </div>
          {Icon.chevRight}
        </Link>
        <button type="button" className="row" onClick={onSingle}>
          {Icon.plus}
          <div className="grow">
            <div className="title">Or log one exercise</div>
          </div>
          {Icon.chevRight}
        </button>
      </div>
      <Link to="/settings" className="quiet-link">
        Restore a backup
      </Link>
    </>
  );
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * The week strip under the date: Monday to Sunday, today in a filled circle, and a dot for each
 * routine on that day (solid when done, a ring when not). The whole strip is one link to Week.
 */
function WeekStrip({ days, today, spaceById }: { days: StripDay[]; today: string; spaceById: Map<string, Space> }) {
  return (
    <Link to="/week" className="week-strip" aria-label={`This week, ${weekRangeLabel(days[0].date)}`}>
      {days.map((d) => (
        <span key={d.date} className={`ws-day${d.date === today ? ' today' : ''}${d.dots.length ? '' : ' ws-rest'}`} aria-hidden="true">
          <span className="ws-letter">{DAY_LETTERS[d.day]}</span>
          <span className="ws-num">{parseIso(d.date).getDate()}</span>
          <span className="ws-dots">
            {d.dots.map((dot) => (
              <span
                key={dot.routineId}
                className={`ws-dot${dot.done ? ' done' : ''}`}
                style={{ ['--space' as string]: displayColour(spaceById.get(dot.spaceId)?.color) }}
              />
            ))}
          </span>
        </span>
      ))}
    </Link>
  );
}

/**
 * What sits on the right of a card: a play button, or a stamp (a tick when done, a dash when
 * skipped). In progress keeps the play button with a ring round it in the space's colour (design
 * review, question 4).
 */
function CardMark({ state }: { state: WeekCell['state'] }) {
  if (state === 'done') return <span className="postit-stamp">{Icon.check}</span>;
  if (state === 'skipped') return <span className="postit-stamp skipped">{Icon.dash}</span>;
  return <span className={`tc-mark play${state === 'resume' ? ' resume' : ''}`}>{Icon.play}</span>;
}

/**
 * The front page (`/`): today and nothing else. The date and the week strip, one card per routine
 * scheduled today, then today's one-off sessions, then a dashed "+" for another. It moves on by
 * itself at midnight and when the app comes back on screen (`useToday`).
 */
export default function Today() {
  const today = useToday();
  // On the phone Settings lives under More; on a wide window it stays here.
  const wide = useWide();
  const { recording } = useTrack();
  const [adding, setAdding] = useState<'any' | 'single'>();
  const nav = useNavigate();
  const lengthOf = useSessionLength();
  // One session per tap on a one-exercise card, however fast the taps.
  const { run } = useBusy();
  const startOnce = run(async (start: () => Promise<void>) => start());

  const data = useLiveQuery(async () => {
    const [spaces, routines, workouts, weeks] = await Promise.all([db.spaces.orderBy('order').toArray(), db.routines.toArray(), db.workouts.toArray(), getWeeks()]);
    const [kit, programmes] = await Promise.all([getMyKit(), db.programmes.toArray()]);
    return { spaces, routines, workouts, weeks, hasKit: kit !== undefined, programmes };
  }, []);

  if (!data) return null;
  const { spaces, routines, workouts, weeks, hasKit, programmes } = data;
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const routineById = new Map(routines.map((r) => [r.id, r]));
  // The active programmes' sessions for today that are not started yet. Once started, one is a
  // session like any other and shows with those.
  const due = programmes.flatMap((p) => {
    const slot = programmeDue(p, workouts, today);
    return slot ? [{ p, slot, routine: routineById.get(slot.routineId ?? '') }] : [];
  });
  // A routine both on the week and due from a programme is one thing to do: the programme's card
  // stands for both, and doing it ticks both.
  const covered = new Set(due.map((d) => d.routine?.id));
  const cells = todaysCells(routines, workouts, today, weeks).filter((c) => c.state !== 'open' || !covered.has(c.routine.id));
  const extras = oneOffs(routines, workouts, today, weeks);
  const strip = weekStrip(routines, workouts, weekStart(today), weeks, programmes);
  // A fresh install: nothing planned and nothing ever logged.
  const firstRun = !routines.length && !workouts.length;
  // Routines, but none on any day: an empty Today is a step not taken yet, not a day of rest.
  const noDays = routines.length > 0 && !programmes.length && !routines.some((r) => r.days?.length || r.daysB?.length);

  // The next one to do is taped on: the session already going, else the first not started.
  const taped = nextUpIndex([...cells.map((c) => c.state), ...due.map(() => 'open' as const), ...extras.map((w) => (w.status === 'done' ? 'done' : 'resume'))]);

  /**
   * One card, a post-it in its space's paper (docs/plans/warmer-look.md): the space and kind as
   * its tag, the name, one line, and its mark on the right. Done and skipped have the name crossed
   * through. `go` replaces the link.
   */
  const card = (
    key: string,
    to: string,
    name: string,
    a: Activity,
    state: WeekCell['state'],
    space: Space | undefined,
    items: RoutineItem[],
    isTaped: boolean,
    label: string,
    go?: () => void,
    /** Said instead of the usual line about its exercises. */
    line?: string,
  ) => (
    <Link
      key={key}
      to={to}
      className={`today-card postit ${state}${state === 'done' || state === 'skipped' ? ' done' : ''}${isTaped ? ' taped' : ''}`}
      style={{ ...paperStyle(space?.color), ['--space' as string]: displayColour(space?.color), ['--tilt' as string]: `${tiltFor(key)}deg` }}
      aria-label={label}
      onClick={go && ((e) => (e.preventDefault(), go()))}
    >
      <span className="tc-text">
        <span className="postit-tag">{space ? `${space.name} · ${activityLabel(a)}` : activityLabel(a)}</span>
        <b className="postit-title">{name}</b>
        <span className="postit-line">{line ?? cardLine(items, state, state === 'open' ? lengthOf(items, key) : undefined)}</span>
      </span>
      <CardMark state={state} />
    </Link>
  );

  return (
    <>
      <header className="header today-head">
        <div className="titles">
          <h1>{weekdayLong(today)}</h1>
          <p className="today-date">
            {dayMonth(today)}
            {weeks && ` · ${weekTitle(weekStart(today), weeks)}`}
          </p>
        </div>
        {wide && (
          <Link to="/settings" className="icon-btn quiet" aria-label="Settings">
            {Icon.settings}
          </Link>
        )}
      </header>
      <main className="content">
        <WeekStrip days={strip} today={today} spaceById={spaceById} />

        <div className="today-cards">
          {cells.map((c, i) => {
            const space = spaceById.get(c.routine.spaceId);
            const a = activityOf(undefined, c.routine, { space: space?.name });
            // A session already going opens like a one-off; a one-exercise routine not started yet
            // starts on the tap and opens its exercise; anything else shows the routine's list.
            const to = c.workout ? sessionPath(c.workout) : `/day/${today}/${c.routine.id}`;
            const startSole =
              !c.workout && c.routine.items.length === 1
                ? () =>
                    void startOnce(async () => {
                      const id = await startWorkout({ spaceId: c.routine.spaceId, routine: c.routine, activity: a, scheduleDay: weekdayIndex(today) });
                      const w = await db.workouts.get(id);
                      if (w) nav(sessionPath(w));
                    })
                : undefined;
            return card(
              c.routine.id,
              to,
              c.routine.name,
              a,
              c.state,
              space,
              c.workout?.items ?? c.routine.items,
              i === taped,
              `${c.routine.name}, ${activityLabel(a)}${STATE_WORD[c.state]}`,
              startSole,
            );
          })}

          {/* An active programme's session for today: the tap starts it. */}
          {due.map(({ p, slot, routine }, i) => {
            const space = spaceById.get(p.spaceId);
            const a = activityOf(slot, routine, { programme: p.name, space: space?.name });
            // The programme's own target when it has one. It comes first, so a long name can't push it off.
            const planned = routine?.items.map((x) => (isDeload(p, slot.week) ? lightItem(x) : x)) ?? [];
            const length = slot.targetMinutes ? `${slot.targetMinutes} min` : lengthOf(planned, routine?.id, { logStyle: routine?.logStyle, deload: isDeload(p, slot.week) });
            return card(
              `${p.id}:${slot.week}-${slot.day}`,
              `/programme/${p.id}`,
              slot.title,
              a,
              'open',
              space,
              routine?.items ?? [],
              cells.length + i === taped,
              `${slot.title}, ${p.name}, week ${slot.week} of ${p.weeks}`,
              () =>
                void startOnce(async () => {
                  const w = await db.workouts.get(await startWorkout({ spaceId: p.spaceId, routine, programme: p, slot }));
                  if (w) nav(sessionPath(w));
                }),
              [length, p.name, `week ${slot.week} of ${p.weeks}`, isDeload(p, slot.week) && 'deload'].filter(Boolean).join(' · '),
            );
          })}

          {/* Today's one-offs look the same; a run still being recorded opens its recording. */}
          {extras.map((w, i) => {
            const space = spaceById.get(w.spaceId);
            const a = knownActivity(w.activity) ?? activityOf({ title: w.title }, routineById.get(w.routineId ?? ''), { space: space?.name });
            const state = w.status === 'done' ? 'done' : 'resume';
            const to = recording?.workoutId === w.id ? `/track/${w.id}` : sessionPath(w);
            return card(w.id, to, w.title, a, state, space, w.items, cells.length + due.length + i === taped, `One-off: ${w.title}, ${activityLabel(a)}${STATE_WORD[state]}`);
          })}

          {/* On a fresh install the rest panel offers the first session instead. */}
          {firstRun ? (
            <FirstSteps hasKit={hasKit} onSingle={() => setAdding('single')} />
          ) : (
            !cells.length &&
            !due.length &&
            !extras.length &&
            (noDays ? (
              <Link to="/plan" className="today-rest first">
                {Icon.plan}
                <p>Choose your days</p>
              </Link>
            ) : (
              <div className="today-rest">
                {ActivityIcon.rest}
                <p>Rest day</p>
              </div>
            ))
          )}

          {!firstRun && (
            <button className="today-add" aria-label="Start something else" onClick={() => setAdding('any')}>
              {Icon.plus}
            </button>
          )}
        </div>
        <BackupNudge />
      </main>

      {adding && <OneOffSheet spaces={spaces} routines={routines} single={adding === 'single'} onClose={() => setAdding(undefined)} />}
    </>
  );
}
