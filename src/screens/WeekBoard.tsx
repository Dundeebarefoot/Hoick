import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db, type Programme, type Routine, type Space } from '../db/schema';
import { weekStart } from '../lib/dates';
import { daysChange, daysIn, letterOf, type WeekLetter, type WeekStart } from '../lib/weeks';
import { activityOf } from '../lib/activities';
import { displayColour } from '../lib/colours';
import { paperStyle, tiltFor } from '../lib/paper';
import { movedDay, routinesByDay, withDay } from '../lib/planning';
import { ensureSpace, makeFullRoutine, newRoutine, newSingleRoutine, takeOffDay } from '../actions';
import { useToday } from '../useToday';
import { ActivityIcon } from '../icons';
import { Icon, Sheet } from '../ui';
import { ExercisePicker } from './RoutineEdit';
import { WeekTabs } from './WeekTabs';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * One routine on one day of the week: open it, move it to another day, or take it off. A single
 * exercise can also be made a full routine; taken off its last day, it is deleted (`takeOffDay`).
 */
function OnDaySheet({ routine, day, letter, onClose }: { routine: Routine; day: number; letter: WeekLetter; onClose: () => void }) {
  const nav = useNavigate();
  const move = async (to: number) => {
    await db.routines.update(routine.id, daysChange(letter, movedDay(daysIn(routine, letter), day, to)));
    onClose();
  };
  const takeOff = async () => {
    await takeOffDay(routine, day, letter);
    onClose();
  };
  const makeFull = async () => {
    await makeFullRoutine(routine.id);
    onClose();
    nav(`/routine/${routine.id}`);
  };
  return (
    <Sheet title={routine.name} onClose={onClose}>
      <div className="field">
        <span>Move {DAYS[day]}'s to</span>
        <div className="chips days">
          {SHORT.map((label, d) => (
            <button
              key={d}
              type="button"
              className={`chip${d === day ? ' on' : ''}`}
              aria-label={d === day ? `${DAYS[d]}, where it is now` : `Move to ${DAYS[d]}`}
              disabled={d === day}
              onClick={() => move(d)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <Link to={`/routine/${routine.id}`} className="btn block">
        {routine.single ? 'Sets and reps' : 'Open the routine'}
      </Link>
      {routine.single && (
        <button className="btn block" onClick={makeFull}>
          Make it a full routine
        </button>
      )}
      <button className="btn ghost danger block" onClick={takeOff}>
        Take it off {DAYS[day]}s
      </button>
    </Sheet>
  );
}

/** The day's "+": one of these routines, a new one, or a single exercise. */
function AddToDaySheet({ day, routines, onRoutine, onNew, onSingle, onClose }: { day: number; routines: Routine[]; onRoutine: (r: Routine) => void; onNew: () => void; onSingle: () => void; onClose: () => void }) {
  return (
    <Sheet title={`Add to ${DAYS[day]}`} onClose={onClose}>
      {routines.length > 0 && (
        <div className="card flush">
          {routines.map((r) => (
            <button key={r.id} className="row" onClick={() => onRoutine(r)}>
              <span className="space-ico">{ActivityIcon[activityOf(undefined, r)]}</span>
              <div className="grow title">{r.name}</div>
              {Icon.plus}
            </button>
          ))}
        </div>
      )}
      <div className="grid-2">
        <button className="btn" onClick={onNew}>
          New routine
        </button>
        <button className="btn" onClick={onSingle}>
          One exercise
        </button>
      </div>
    </Sheet>
  );
}

/** The week tab last looked at, kept while the app is open. Until one is picked, it is this week's. */
let lastTab: WeekLetter | undefined;

/**
 * A repeating week to arrange: a grey day label, then a small post-it per routine in its place's
 * paper (docs/plans/warmer-look.md), then a dashed "+". An empty day is one wide "+". What is added goes in
 * `programme`, when it is one programme's week.
 */
export function WeekBoard({ routines, spaces, weeks, programme }: { routines: Routine[]; spaces: Space[]; weeks?: WeekStart[]; programme?: Programme }) {
  const nav = useNavigate();
  const today = useToday();
  const current = weeks && letterOf(weekStart(today), weeks);
  const [tab, setTab] = useState<WeekLetter | undefined>(lastTab);
  const letter: WeekLetter = weeks ? (tab ?? current ?? 'A') : 'A';
  const [onDay, setOnDay] = useState<{ routineId: string; day: number }>();
  const [adding, setAdding] = useState<number>();
  const [pickingFor, setPickingFor] = useState<number>();
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const chosen = onDay && routines.find((r) => r.id === onDay.routineId);
  const place = async () => (programme && spaceById.has(programme.spaceId) ? programme.spaceId : ensureSpace());

  return (
    <WeekTabs
      letter={letter}
      current={current}
      onPick={(l) => {
        lastTab = l;
        setTab(l);
      }}
    >
      <div className="jig-week" role="list" aria-label="Weekly schedule">
        {routinesByDay(routines, letter).map((list, day) => (
          <div key={day} className="jig-day" role="listitem">
            <span className="jig-label" aria-label={DAYS[day]}>
              {SHORT[day]}
            </span>
            {/* A busy day wraps onto a second line; the day label stretches beside both. */}
            <div className="jig-run">
              {list.map((r) => {
                const space = spaceById.get(r.spaceId);
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="jig-piece paper"
                    style={{ ...paperStyle(space?.color), ['--space' as string]: displayColour(space?.color), ['--tilt' as string]: `${tiltFor(`${day}${r.id}`)}deg` }}
                    aria-label={`${r.name} on ${DAYS[day]}, move`}
                    title={r.name}
                    onClick={() => setOnDay({ routineId: r.id, day })}
                  >
                    {ActivityIcon[activityOf(undefined, r, { space: space?.name })]}
                    <span className="jig-name">{r.name}</span>
                  </button>
                );
              })}
              <button type="button" className={`jig-add${list.length ? '' : ' wide'}`} aria-label={`Add to ${DAYS[day]}`} onClick={() => setAdding(day)}>
                {Icon.plus}
              </button>
            </div>
          </div>
        ))}
      </div>

      {chosen && onDay && <OnDaySheet routine={chosen} day={onDay.day} letter={letter} onClose={() => setOnDay(undefined)} />}
      {adding !== undefined && (
        <AddToDaySheet
          day={adding}
          routines={routines.filter((r) => !r.single && !daysIn(r, letter)?.includes(adding))}
          onRoutine={(r) => {
            void db.routines.update(r.id, daysChange(letter, withDay(daysIn(r, letter), adding)));
            setAdding(undefined);
          }}
          onNew={async () => nav(`/routine/${await newRoutine({ spaceId: await place(), programmeId: programme?.id, days: [adding], letter })}`)}
          onSingle={() => {
            setPickingFor(adding);
            setAdding(undefined);
          }}
          onClose={() => setAdding(undefined)}
        />
      )}
      {pickingFor !== undefined && (
        <ExercisePicker
          title={`Add to ${DAYS[pickingFor]}`}
          onClose={() => setPickingFor(undefined)}
          onPick={async (exercise) => {
            const day = pickingFor;
            setPickingFor(undefined);
            await newSingleRoutine(exercise, { spaceId: await place(), programmeId: programme?.id, days: [day], letter });
          }}
        />
      )}
    </WeekTabs>
  );
}
