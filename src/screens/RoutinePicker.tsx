import { useState, type ReactNode } from 'react';
import type { Programme, Routine, Space } from '../db/schema';
import { activityOf } from '../lib/activities';
import { displayColour } from '../lib/colours';
import { routineGroups } from '../lib/schedule';
import { ActivityIcon } from '../icons';
import { Chips, Icon } from '../ui';

/**
 * Choose a routine, its programme first: a row for each programme, the first in use open, and its
 * routines inside. The search finds a routine or a programme by name; with several places,
 * chips narrow it to one.
 */
export function RoutinePicker({
  programmes,
  routines,
  spaces,
  onPick,
  sub,
  disabled,
  empty,
}: {
  programmes: Programme[];
  routines: Routine[];
  spaces: Space[];
  onPick: (r: Routine) => void;
  /** A second line under a routine's name. */
  sub?: (r: Routine) => string | undefined;
  disabled?: boolean;
  /** What to show when there are no routines at all. */
  empty?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const [place, setPlace] = useState<string>();
  const [toggled, setToggled] = useState<string>();
  // Only places that have a routine are worth offering.
  const where = spaces.filter((s) => routines.some((r) => r.spaceId === s.id && !r.single));
  const groups = routineGroups(programmes, place ? routines.filter((r) => r.spaceId === place) : routines, q);
  const idOf = (p?: Programme) => p?.id ?? 'none';
  const open = toggled ?? idOf(groups[0]?.programme);
  const searching = !!q.trim();
  if (!routines.some((r) => !r.single)) return <>{empty ?? <div className="empty">No routines yet.</div>}</>;

  return (
    <>
      <input className="input" type="search" aria-label="Search routines" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      {where.length > 1 && <Chips options={where.map((s) => s.id)} value={place} onChange={setPlace} label={(id) => where.find((s) => s.id === id)!.name} />}
      {groups.map(({ programme, routines: list }) => {
        const id = idOf(programme);
        const isOpen = searching || open === id;
        return (
          <div key={id} className="card flush">
            <button type="button" className="row section-row" aria-expanded={isOpen} disabled={searching} onClick={() => setToggled(open === id ? '' : id)}>
              <div className="grow title">{programme?.name ?? 'Not in a programme'}</div>
              {programme?.active && <span className="in-use" role="img" aria-label="In use">{Icon.check}</span>}
              <span className="sub">{list.length}</span>
              <span className={`chev${isOpen ? ' open' : ''}`}>{Icon.chevDown}</span>
            </button>
            {isOpen &&
              list.map((r) => {
                const space = spaces.find((s) => s.id === r.spaceId);
                const line = sub?.(r);
                return (
                  <button key={r.id} type="button" className="row" disabled={disabled} style={{ ['--space' as string]: displayColour(space?.color) }} onClick={() => onPick(r)}>
                    <span className="space-ico">{ActivityIcon[activityOf(undefined, r, { space: space?.name })]}</span>
                    <div className="grow">
                      <div className="title">{r.name}</div>
                      {line && <div className="sub">{line}</div>}
                    </div>
                    {Icon.chevRight}
                  </button>
                );
              })}
          </div>
        );
      })}
      {!groups.length && <div className="empty">No matches.</div>}
    </>
  );
}
