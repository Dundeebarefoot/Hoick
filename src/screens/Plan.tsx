import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Programme, type Routine } from '../db/schema';
import { weeksLabel } from '../lib/weeks';
import { programmePath, programmesInOrder, routineGroups } from '../lib/schedule';
import { useSwitchProgramme } from '../useSwitchProgramme';
import { getWeeks } from '../actions';
import { FoldCard, Icon, Page, SectionTitle } from '../ui';

/** One programme: just its name, and a tick in the corner when it is in use. The corner switches it; the rest opens it. */
function ProgrammeCard({ programme: p, onToggle }: { programme: Programme; onToggle: () => void }) {
  return (
    <div className={`prog-card${p.active ? ' on' : ''}`}>
      <Link to={programmePath(p.id)} className="pc-open">
        {p.name}
      </Link>
      <button type="button" className="pc-use" aria-pressed={p.active} aria-label={p.active ? `${p.name} is in use. Pause it` : `Use ${p.name}`} onClick={onToggle}>
        <span>{p.active && Icon.check}</span>
      </button>
    </div>
  );
}

/** The Plan tab: your programmes by name, those in use first. Everything else is inside one. */
export default function PlanScreen({
  embedded,
}: {
  /** The left column of the wide workspace, beside the routine being edited. */
  embedded?: boolean;
} = {}) {
  // In the workspace, the routine open beside this list.
  const { id: openId } = useParams();
  const toggle = useSwitchProgramme();
  const data = useLiveQuery(async () => {
    const [routines, programmes, weeks] = await Promise.all([
      db.routines.toArray(),
      db.programmes.toArray(),
      getWeeks(),
    ]);
    return { routines, programmes, weeks };
  }, []);
  if (!data) return null;
  const { routines, programmes, weeks } = data;
  const sorted = programmesInOrder(programmes);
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
      {sorted.map((p) => (
        <ProgrammeCard key={p.id} programme={p} onToggle={() => void toggle(p)} />
      ))}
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

  // The wide workspace: the programmes, then the routines beside the one that is open.
  const beside = routineGroups(programmes, routines).find((g) => g.routines.some((r) => r.id === openId));
  return (
    <aside className="ws-col ws-plan" aria-label="Plan">
      <div className="ws-head">
        <h2>Plan</h2>
      </div>
      <div className="content">
        {list}
        {beside && (
          <>
            <SectionTitle>{beside.programme?.name ?? 'Not in a programme'}</SectionTitle>
            <div className="card flush">{beside.routines.map(routineRow)}</div>
          </>
        )}
      </div>
    </aside>
  );
}
