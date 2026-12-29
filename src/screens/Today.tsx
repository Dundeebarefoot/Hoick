import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type RoutineItem, type Space } from '../db/schema';
import { programmeDue, type WeekCell } from '../db/queries';
import { isDeload, lightItem } from '../lib/deload';
import { dayMonth, inWeek, parseIso, weekRangeLabel, weekStart, weekdayIndex, weekdayLong } from '../lib/dates';
import { activityLabel, activityOf, knownActivity, type ActivityKey as Activity } from '../lib/activities';
import { cardLine, doneLine, nextUpIndex, oneOffs, sessionPath, todaysCells, weekStrip, type StripDay } from '../lib/today';
import { anyDays, withTurns } from '../lib/turns';
import { weekTitle } from '../lib/weeks';
import { offSchedule, programmePath } from '../lib/schedule';
import { firstRoutine, getWeeks, startWorkout } from '../actions';
import { useToday } from '../useToday';
import { InstallRow, installIcon } from '../install';
import { BackupNudge, BackupStep } from './AutoBackup';
import { useTrack } from '../trackContext';
import { ActivityIcon } from '../icons';
import { Icon, SectionTitle, useBusy } from '../ui';
import { displayColour } from '../lib/colours';
import { paperStyle, tiltFor } from '../lib/paper';
import { useSessionLength } from '../useSessionLength';
import { useWide } from '../useWide';

const STATE_WORD: Record<WeekCell['state'], string> = { open: '', done: ', done', skipped: ', skipped', resume: ', in progress' };

/**
 * A fresh install: three ways to begin, then what is worth setting up. Adding to the home screen comes
 * first of all, because on an iPhone the one there keeps its own log. It all goes once there is a
 * session, or a routine with something in it.
 */
function FirstSteps({ hasPlaces, onMake }: { hasPlaces: boolean; onMake: () => void }) {
  return (
    <>
      <InstallRow>
        {(tap) => (
          <div className="card flush">
            <button type="button" className="row" onClick={tap}>
              {installIcon}
              <div className="grow">
                <div className="title">Add to home screen</div>
                <div className="sub">Opens like an app, with no signal too</div>
              </div>
              {Icon.chevRight}
            </button>
          </div>
        )}
      </InstallRow>
      <SectionTitle>Start training</SectionTitle>
      <div className="start-ways">
        <Link to="/add/exercise" className="add-card">
          {Icon.exercises}
          <span>Log one exercise</span>
        </Link>
        <Link to="/programme/new" className="add-card">
          {Icon.plan}
          <span>Pick a programme</span>
        </Link>
        <button type="button" className="add-card" onClick={onMake}>
          {Icon.pencil}
          <span>Make a routine</span>
        </button>
      </div>
      <SectionTitle>Set up</SectionTitle>
      <div className="card flush">
        <Link to="/places" className="row">
          {Icon.place}
          <div className="grow">
            <div className="title">Where do you train?</div>
            <div className="sub">So you only see exercises you can do</div>
          </div>
          {hasPlaces ? Icon.check : Icon.chevRight}
        </Link>
        <BackupStep />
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
  const nav = useNavigate();
  const lengthOf = useSessionLength();
  // One session per tap on a one-exercise card, however fast the taps.
  const { run } = useBusy();
  const startOnce = run(async (start: () => Promise<void>) => start());

  const data = useLiveQuery(async () => {
    const [spaces, routines, workouts, weeks] = await Promise.all([db.spaces.orderBy('order').toArray(), db.routines.toArray(), db.workouts.toArray(), getWeeks()]);
    // What was done in this week's finished one-exercise sessions, for their cards.
    const single = workouts.filter((w) => w.status === 'done' && w.items.length === 1 && inWeek(w.date, weekStart(today)));
    const [sets, exercises] = await Promise.all([
      db.sets.where('workoutId').anyOf(single.map((w) => w.id)).toArray(),
      db.exercises.bulkGet(single.map((w) => w.items[0].exerciseId)),
    ]);
    const lines = new Map(single.map((w, i) => [w.id, doneLine(w, sets, exercises[i])]));
    return { spaces, routines, workouts, weeks, lines, programmes: await db.programmes.toArray() };
  }, [today]);

  if (!data) return null;
  const { spaces, workouts, weeks, programmes, lines } = data;
  // Programmes taken in turn have their days worked out from what has been done.
  const routines = withTurns(data.routines, programmes, workouts, weekStart(today), today);
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const routineById = new Map(routines.map((r) => [r.id, r]));
  // The active programmes' sessions for today that are not started yet. Once started, one is a
  // session like any other and shows with those.
  const due = programmes.flatMap((p) => {
    const slot = programmeDue(p, workouts, today);
    return slot ? [{ p, slot, routine: routineById.get(slot.routineId ?? '') }] : [];
  });
  // The routines of programmes not in use keep their days, but are not on the schedule.
  const off = offSchedule(routines, programmes);
  // A routine both on the week and due from a programme is one thing to do: the programme's card
  // stands for both, and doing it ticks both.
  const covered = new Set(due.map((d) => d.routine?.id));
  const cells = todaysCells(routines, workouts, today, weeks, off).filter((c) => c.state !== 'open' || !covered.has(c.routine.id));
  const extras = oneOffs(routines, workouts, today, weeks);
  const strip = weekStrip(routines, workouts, weekStart(today), weeks, programmes, today);
  // A fresh install: nothing planned and nothing ever logged. A routine begun but left empty is still nothing.
  const firstRun = !routines.some((r) => r.items.length) && !programmes.length && !workouts.length;
  const makeRoutine = run(async () => nav(`/routine/${await firstRoutine()}`));
  // Routines, but none on any day: an empty Today is a step not taken yet, not a day of rest.
  const noDays = !programmes.some((p) => p.active && !p.repeats) && !anyDays(routines, programmes, off);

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
            // Its place today, which a session can change for the day.
            const space = spaceById.get(c.workout?.spaceId ?? c.routine.spaceId);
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
              c.workout && lines.get(c.workout.id),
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
              programmePath(p.id),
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
            return card(w.id, to, w.title, a, state, space, w.items, cells.length + due.length + i === taped, `One-off: ${w.title}, ${activityLabel(a)}${STATE_WORD[state]}`, undefined, lines.get(w.id));
          })}

          {/* On a fresh install the rest panel offers the first session instead. */}
          {firstRun ? (
            <FirstSteps hasPlaces={spaces.length > 0} onMake={() => void makeRoutine()} />
          ) : (
            !cells.length &&
            !due.length &&
            !extras.length &&
            (noDays ? (
              <Link to="/plan" className="today-rest first">
                {Icon.plan}
                <p>Plan your week</p>
              </Link>
            ) : (
              <div className="today-rest">
                {ActivityIcon.rest}
                <p>Rest day</p>
              </div>
            ))
          )}

          {!firstRun && (
            <Link to="/add" className="today-add" aria-label="Add an exercise or a routine">
              {Icon.plus}
            </Link>
          )}
        </div>
        <BackupNudge />
      </main>
    </>
  );
}
