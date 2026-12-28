import { useState } from 'react';
import { programmePath } from '../lib/schedule';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { formatSeconds, programmeProgress } from '../db/queries';
import { BarChart } from '../charts';
import { programmeResults, sessionsOf, type LiftResult } from '../lib/programmeRun';
import { formatVolume } from '../lib/stats';
import { Icon, InfoTip, Page, SectionTitle } from '../ui';
import { SpreadsheetSheet } from './SpreadsheetSheet';

const trim = (n: number) => String(Math.round(n * 10) / 10);
/** One of a lift's two numbers. Only the last of the pair carries the unit. */
const amount = (l: LiftResult, n: number, unit: boolean): string =>
  l.metric === 'time' ? formatSeconds(Math.round(n)) : `${trim(n)}${unit ? { e1rm: ' kg', distance: ' m' }[l.metric as string] ?? ' reps' : ''}`;

/** What came of a programme, during it or years after: the weight moved by week, and each lift's first session against its latest. */
export default function ProgrammeResults() {
  const { id = '' } = useParams();
  const [exporting, setExporting] = useState(false);
  const data = useLiveQuery(async () => {
    const programme = await db.programmes.get(id);
    if (!programme) return { programme: undefined };
    const workouts = sessionsOf(programme, await db.workouts.toArray(), await db.routines.toArray());
    const [sets, exercises] = await Promise.all([db.sets.where('workoutId').anyOf(workouts.map((w) => w.id)).toArray(), db.exercises.toArray()]);
    return { programme, progress: programmeProgress(programme, workouts), ...programmeResults(programme, workouts, sets, exercises) };
  }, [id]);
  if (!data) return null;
  if (!data.programme) {
    return (
      <Page title="Results" back="/plan">
        <div className="empty">This programme no longer exists.</div>
      </Page>
    );
  }
  const { programme: p, progress, weeks, lifts } = data;
  const moved = weeks.reduce((a, w) => a + w.volume, 0);
  return (
    <Page title="Results" kicker={p.name} back={programmePath(id)}>
      <div className="stat-grid">
        <div className="stat">
          <b>
            {p.repeats ? weeks.reduce((a, w) => a + w.sessions, 0) : `${progress.done} of ${progress.total}`}
          </b>
          <span>sessions</span>
        </div>
        <div className="stat">
          <b>{formatVolume(moved)}</b>
          <span>weight moved</span>
        </div>
      </div>

      {moved > 0 && (
        <>
          <SectionTitle>Weight moved by week</SectionTitle>
          <div className="card">
            <BarChart
              name="Weight moved"
              unit="kg"
              points={weeks.map((w) => ({ label: `${w.week}`, title: `Week ${w.week}${w.deload ? ', deload' : ''}`, value: Math.round(w.volume) }))}
            />
          </div>
        </>
      )}

      {lifts.length > 0 && (
        <>
          <SectionTitle>
            <span className="with-tip">
              First to latest
            <InfoTip
              label="What are these numbers?"
              text="The first session of each exercise against the latest. Weights are the most you could probably lift once, worked out from your best set, so 60 kg × 8 counts for more than 60 kg × 5. Deload weeks are left out."
            />
            </span>
          </SectionTitle>
          <div className="card flush">
            {lifts.map((l) => (
              <Link key={l.exercise.id} to={`/exercise/${l.exercise.id}`} className="row">
                <div className="grow">
                  <div className="title">{l.exercise.name}</div>
                  <div className="sub">
                    {l.metric === 'e1rm' && 'Est. max '}
                    {l.sessions === 1 ? `${amount(l, l.first, true)}, one session` : `${amount(l, l.first, false)} to ${amount(l, l.latest, true)}`}
                  </div>
                </div>
                {l.sessions > 1 && l.first > 0 && <span className="sub">{change(l)}</span>}
                {Icon.chevRight}
              </Link>
            ))}
          </div>
        </>
      )}

      {weeks.length ? (
        <button className="btn block" onClick={() => setExporting(true)}>
          {Icon.table}
          Spreadsheet
        </button>
      ) : (
        <div className="empty">Nothing done yet.</div>
      )}
      {exporting && <SpreadsheetSheet programme={p} onClose={() => setExporting(false)} />}
    </Page>
  );
}

/** "+8%", "−3%" or "same". */
function change(l: LiftResult): string {
  const pct = Math.round((l.latest / l.first - 1) * 100);
  return pct ? `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%` : 'same';
}
