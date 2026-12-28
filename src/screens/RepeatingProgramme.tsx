import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Programme } from '../db/schema';
import { copyProgramme, deleteProgramme, ensureSpace, getWeeks, newRoutine } from '../actions';
import { activityOf } from '../lib/activities';
import { displayColour } from '../lib/colours';
import { routinesOf, programmePath } from '../lib/schedule';
import { isoDate } from '../lib/dates';
import { inTurns, nextInTurn, turnDaysOf } from '../lib/turns';
import { weeksLabel } from '../lib/weeks';
import { useSessionLength } from '../useSessionLength';
import { useSwitchProgramme } from '../useSwitchProgramme';
import { ActivityIcon } from '../icons';
import { Field, Icon, Page, SectionTitle, Sheet, useBusy, useFeedback } from '../ui';
import { RoutinePicker } from './RoutinePicker';
import { WeekBoard } from './WeekBoard';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** A programme that is the same every week (`/programme/:id`): whether it is in use, its week, and its routines. */
export function RepeatingProgramme({ programme: p }: { programme: Programme }) {
  const nav = useNavigate();
  const { confirm } = useFeedback();
  const { busy, run } = useBusy();
  const toggle = useSwitchProgramme();
  const lengthOf = useSessionLength();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<'ask' | 'copy'>();
  const data = useLiveQuery(async () => {
    const [spaces, routines, programmes, weeks] = await Promise.all([db.spaces.orderBy('order').toArray(), db.routines.toArray(), db.programmes.toArray(), getWeeks()]);
    const ids = routines.filter((r) => r.programmeId === p.id).map((r) => r.id);
    return { spaces, routines, programmes, weeks, workouts: await db.workouts.where('routineId').anyOf(ids).toArray() };
  }, [p.id]);
  if (!data) return null;
  const { spaces, routines, programmes, weeks, workouts } = data;
  const logged = workouts.length;
  const mine = routinesOf(p, routines);
  const turns = inTurns(p);
  const training = turnDaysOf(p);
  const next = turns ? nextInTurn(mine, workouts, isoDate()) : undefined;
  /** To turns: the days it had become the training days. Back again, the routines' own days still stand. */
  const setTurns = (on: boolean) =>
    db.programmes.update(p.id, {
      turns: on || undefined,
      ...(on && !training.length ? { turnDays: [...new Set(mine.flatMap((r) => [...(r.days ?? []), ...((weeks && r.daysB) ?? [])]))].sort((a, b) => a - b) } : {}),
    });
  const spaceById = new Map(spaces.map((s) => [s.id, s]));
  const spaceId = async () => (spaceById.has(p.spaceId) ? p.spaceId : ensureSpace());

  const add = run(async (from?: (typeof routines)[number]) => {
    const id = await newRoutine({ spaceId: from?.spaceId ?? (await spaceId()), programmeId: p.id }, from);
    setAdding(undefined);
    if (!from) nav(`/routine/${id}`);
  });
  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${p.name}?`,
      body: mine.length ? `Its ${mine.length === 1 ? 'routine goes' : `${mine.length} routines go`} too. Sessions already logged are kept in history.` : 'Sessions already logged are kept in history.',
      action: 'Delete programme',
      danger: true,
    });
    if (!ok) return;
    await deleteProgramme(p.id);
    nav('/plan', { replace: true });
  };

  return (
    <Page
      title={p.name}
      back="/plan"
      actions={
        <button className="icon-btn" aria-label="Edit programme" onClick={() => setEditing(true)}>
          {Icon.pencil}
        </button>
      }
    >
      <div className={logged ? 'grid-2' : undefined}>
        <button type="button" className={`btn block${p.active ? '' : ' primary'}`} disabled={busy} onClick={() => void toggle(p)}>
          {p.active ? Icon.pause : Icon.check}
          {p.active ? 'Pause' : 'Use this programme'}
        </button>
        {logged > 0 && (
          <Link className="btn" to={`${programmePath(p.id)}/results`}>
            Results
          </Link>
        )}
      </div>

      {(mine.length > 1 || turns) && (
        <div className="seg" role="group" aria-label="How the days are set">
          {[true, false].map((on) => (
            <button key={String(on)} type="button" className={turns === on ? 'on' : undefined} aria-pressed={turns === on} onClick={() => turns !== on && void setTurns(on)}>
              {on ? 'In turn' : 'Fixed days'}
            </button>
          ))}
        </div>
      )}
      {turns ? (
        <div className="field">
          <div className="re-days" role="group" aria-label="Training days">
            {DAYS.map((day, d) => {
              const on = training.includes(d);
              return (
                <button
                  key={day}
                  type="button"
                  className={`re-day${on ? ' on' : ''}`}
                  aria-pressed={on}
                  aria-label={day}
                  onClick={() => void db.programmes.update(p.id, { turnDays: on ? training.filter((x) => x !== d) : [...training, d].sort((a, b) => a - b) })}
                >
                  {day[0]}
                </button>
              );
            })}
          </div>
          <p className="sub">Miss one and it waits for the next training day.</p>
        </div>
      ) : (
        <WeekBoard routines={routinesOf(p, routines, true)} spaces={spaces} weeks={weeks} programme={p} />
      )}

      <SectionTitle
        action={
          <button className="add" aria-label="Add a routine" onClick={() => setAdding('ask')}>
            {Icon.plus}
          </button>
        }
      >
        Routines
      </SectionTitle>
      <div className="card flush">
        {mine.map((r) => {
          const space = spaceById.get(r.spaceId);
          return (
            <Link key={r.id} to={`/routine/${r.id}`} className="row" style={{ ['--space' as string]: displayColour(space?.color) }}>
              <span className="space-ico">{ActivityIcon[activityOf(undefined, r, { programme: p.name, space: space?.name })]}</span>
              <div className="grow">
                <div className="title">{r.name}</div>
                <div className="sub">{[!turns && weeksLabel(r, weeks), lengthOf(r.items, r.id, r)].filter(Boolean).join(' · ') || 'No exercises yet'}</div>
              </div>
              {r === next && mine.length > 1 && <span className="badge">Next</span>}
              {Icon.chevRight}
            </Link>
          );
        })}
        {!mine.length && <div className="empty">A routine is a set of exercises saved as one session.</div>}
      </div>
      {p.notes && <p className="sub">{p.notes}</p>}

      {adding === 'ask' && (
        <Sheet title="Add a routine" onClose={() => setAdding(undefined)}>
          <button className="btn primary block" disabled={busy} onClick={() => void add()}>
            New routine
          </button>
          {routines.some((r) => !r.single) && (
            <button className="btn block" onClick={() => setAdding('copy')}>
              Copy one of mine
            </button>
          )}
        </Sheet>
      )}
      {adding === 'copy' && (
        <Sheet title="Copy a routine" full onClose={() => setAdding(undefined)}>
          <RoutinePicker programmes={programmes} routines={routines} spaces={spaces} disabled={busy} onPick={(r) => void add(r)} />
        </Sheet>
      )}
      {editing && (
        <Sheet title="Edit programme" onClose={() => setEditing(false)}>
          <Field label="Name">
            <input defaultValue={p.name} onBlur={(e) => e.target.value.trim() && void db.programmes.update(p.id, { name: e.target.value.trim() })} />
          </Field>
          <Field label="Notes">
            <textarea defaultValue={p.notes ?? ''} onBlur={(e) => void db.programmes.update(p.id, { notes: e.target.value.trim() || undefined })} />
          </Field>
          <button
            className="btn block"
            onClick={run(async () => {
              const id = await copyProgramme(p);
              setEditing(false);
              nav(programmePath(id));
            })}
          >
            Duplicate
          </button>
          <button
            className="btn ghost danger block"
            onClick={() => {
              setEditing(false);
              void remove();
            }}
          >
            Delete programme
          </button>
        </Sheet>
      )}
    </Page>
  );
}
