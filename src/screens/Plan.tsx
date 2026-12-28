import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Programme, type Routine } from '../db/schema';
import { closedSlots, currentWeek, programmeProgress, programmeWeek } from '../db/queries';
import { weekStart, weekdayIndex } from '../lib/dates';
import { daysOn, weeksLabel } from '../lib/weeks';
import { offSchedule, programmesInOrder, routineGroups, routinesOf } from '../lib/schedule';
import { useToday } from '../useToday';
import { useSwitchProgramme } from '../useSwitchProgramme';
import { getWeeks } from '../actions';
import { FoldCard, Icon, Page, SectionTitle } from '../ui';
import { WeekBoard } from './WeekBoard';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * One programme: its name, what is in it, and the days it fills this week. The round button puts it on
 * the schedule (a tick) or takes it off; the rest of the card opens it.
 */
function ProgrammeCard({ programme: p, line, days, today, onToggle }: { programme: Programme; line: string; days: ReadonlySet<number>; today: number; onToggle: () => void }) {
  return (
    <div className={`prog-card${p.active ? ' on' : ''}`}>
      <Link to={`/programme/${p.id}`} className="pc-open">
        <b className="pc-name">{p.name}</b>
        {line && <span className="pc-line">{line}</span>}
        <span className="pc-days" role="img" aria-label={days.size ? `${days.size} ${days.size === 1 ? 'day' : 'days'} this week` : 'No days yet'}>
          {LETTERS.map((l, d) => (
            <span key={d} className={`${days.has(d) ? 'has' : ''}${p.active && d === today ? ' now' : ''}`}>
              {l}
            </span>
          ))}
        </span>
      </Link>
      <button type="button" className="pc-use" aria-pressed={p.active} aria-label={p.active ? `${p.name} is in use. Pause it` : `Use ${p.name}`} onClick={onToggle}>
        {p.active && Icon.check}
      </button>
    </div>
  );
}

/** The Plan tab: your programmes as cards, those on the schedule first. Everything else is inside one. */
export default function PlanScreen({
  embedded,
}: {
  /** The left column of the wide workspace, beside the routine being edited. */
  embedded?: boolean;
} = {}) {
  // In the workspace, the routine open beside this list.
  const { id: openId } = useParams();
  const today = useToday();
  const toggle = useSwitchProgramme();
  const data = useLiveQuery(async () => {
    const [spaces, routines, programmes, workouts, weeks] = await Promise.all([
      db.spaces.orderBy('order').toArray(),
      db.routines.toArray(),
      db.programmes.toArray(),
      db.workouts.where('programmeId').notEqual('').toArray(),
      getWeeks(),
    ]);
    return { spaces, routines, programmes, workouts, weeks };
  }, []);
  if (!data) return null;
  const { spaces, routines, programmes, workouts, weeks } = data;
  const monday = weekStart(today);

  /** The weekdays a programme fills this week, in use or not. */
  const daysOf = (p: Programme): Set<number> =>
    new Set(
      p.repeats
        ? routinesOf(p, routines, true).flatMap((r) => daysOn(r, monday, weeks) ?? [])
        : programmeWeek({ ...p, active: true }, workouts, monday).map((x) => weekdayIndex(x.date)),
    );
  const lineOf = (p: Programme): string => {
    if (p.repeats) {
      const names = routinesOf(p, routines).map((r) => r.name);
      if (!names.length) return 'No routines yet';
      // The programme's name is just above, so "Starting Strength A" need only say "A".
      return names.map((n) => (n.startsWith(p.name) ? n.slice(p.name.length).trim() : n)).filter(Boolean).join(', ');
    }
    const { done, total } = programmeProgress(p, workouts);
    if (total && done >= total) return `Finished, ${total} sessions`;
    return `Week ${currentWeek(p, closedSlots(p, workouts))} of ${p.weeks}`;
  };
  const cards = (list: Programme[]) =>
    list.map((p) => <ProgrammeCard key={p.id} programme={p} line={lineOf(p)} days={daysOf(p)} today={weekdayIndex(today)} onToggle={() => void toggle(p)} />);

  const sorted = programmesInOrder(programmes);
  const using = sorted.filter((p) => p.active);
  const waiting = sorted.filter((p) => !p.active);
  const loose = routineGroups(programmes, routines).find((g) => !g.programme)?.routines ?? [];
  const routineRow = (r: Routine) => (
    <Link key={r.id} to={`/routine/${r.id}`} className={`row${r.id === openId ? ' selected' : ''}`} aria-current={r.id === openId ? 'page' : undefined}>
      <div className="grow title">{r.name}</div>
      <span className="sub">{weeksLabel(r, weeks)}</span>
      {Icon.chevRight}
    </Link>
  );

  const list = (
    <>
      {using.length > 0 && <SectionTitle>In use</SectionTitle>}
      {cards(using)}
      {waiting.length > 0 && <SectionTitle>{using.length ? 'Ready to switch to' : 'Your programmes'}</SectionTitle>}
      {cards(waiting)}
      <Link to="/programme/new" className="prog-new">
        {Icon.plus}
        New programme
      </Link>
    </>
  );

  if (!embedded) {
    return (
      <Page title="Plan">
        {list}
        {loose.length > 0 && (
          <FoldCard title="Not in a programme" count={loose.length}>
            {loose.map(routineRow)}
          </FoldCard>
        )}
      </Page>
    );
  }

  // The wide workspace: the week as it stands across the programmes in use, then every routine under its programme.
  const off = offSchedule(routines, programmes);
  return (
    <aside className="ws-col ws-plan" aria-label="Plan">
      <div className="ws-head">
        <h2>Plan</h2>
      </div>
      <div className="content">
        {list}
        <SectionTitle>This week</SectionTitle>
        {/* One programme in use: what is added to the week goes in it. */}
        <WeekBoard routines={routines.filter((r) => !off.has(r.id))} spaces={spaces} weeks={weeks} programme={using.length === 1 && using[0].repeats ? using[0] : undefined} />
        {routineGroups(programmes, routines).map((g) => (
          <div key={g.programme?.id ?? 'none'} style={{ display: 'contents' }}>
            <SectionTitle>{g.programme?.name ?? 'Not in a programme'}</SectionTitle>
            <div className="card flush">{g.routines.map(routineRow)}</div>
          </div>
        ))}
      </div>
    </aside>
  );
}
