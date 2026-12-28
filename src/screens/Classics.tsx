import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type RoutineItem } from '../db/schema';
import { CLASSICS, type Classic } from '../data/routines';
import { classicFits, classicItems, classicLength } from '../lib/classics';
import { builtInById } from '../lib/library';
import { addClassic, getMyKit } from '../actions';
import { kitOf } from '../lib/equipment';
import { ActivityIcon } from '../icons';
import { Chips, FoldCard, Icon, Page, SectionTitle, useBusy, useFeedback } from '../ui';

/**
 * The classic routines that come with the app: the ones your kit is enough for, with the rest folded
 * away. `?space=` remembers the space it was opened from, whose own kit then counts.
 */
export function ClassicList() {
  const [params] = useSearchParams();
  const space = params.get('space');
  const saved = useLiveQuery(async () => ({ kit: kitOf(space ? await db.spaces.get(space) : undefined) ?? (await getMyKit()) }), [space]);
  if (!saved) return null;
  const { kit } = saved;
  const fits = kit ? CLASSICS.filter((c) => classicFits(c, kit)) : [];
  // No kit said, or none that fit: nothing is held back.
  const first = fits.length ? fits : CLASSICS;
  const rest = CLASSICS.filter((c) => !first.includes(c));
  const row = (c: Classic) => (
    <Link key={c.key} to={`/classics/${c.key}${space ? `?space=${space}` : ''}`} className="row">
      <span className="space-ico">{ActivityIcon[c.activity]}</span>
      <div className="grow">
        <div className="title">{c.name}</div>
        <div className="sub">{c.sub}</div>
      </div>
      {Icon.chevRight}
    </Link>
  );
  return (
    <Page title="Classic routines" back>
      <div className="card flush">{first.map(row)}</div>
      {rest.length > 0 && (
        <FoldCard title="Need more kit" count={rest.length}>
          {rest.map(row)}
        </FoldCard>
      )}
    </Page>
  );
}

/** The exercises as cards: a superset or circuit on its own, the ones between them together. */
function listsOf(items: RoutineItem[]): RoutineItem[][] {
  const lists: RoutineItem[][] = [];
  for (const i of items) {
    const list = lists[lists.length - 1];
    if (list && list[0].group === i.group) list.push(i);
    else lists.push([i]);
  }
  return lists;
}

/** One classic: what is in it, and a button that puts a copy in a space. */
export function ClassicScreen() {
  const { key = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { toast } = useFeedback();
  const { busy, run } = useBusy();
  const spaces = useLiveQuery(() => db.spaces.orderBy('order').toArray(), []);
  const [picked, setPicked] = useState(params.get('space') ?? undefined);
  const classic = CLASSICS.find((c) => c.key === key);
  if (!spaces) return null;
  if (!classic) {
    return (
      <Page title="Classic routines" back="/classics">
        <div className="empty">This routine no longer exists.</div>
      </Page>
    );
  }
  const space = spaces.find((s) => s.id === picked) ?? spaces[0];
  // With no space yet, one called Home is made (`ensureSpace`).
  const where = space?.name ?? 'Home';
  const add = run(async () => {
    const { spaceId, routineIds } = await addClassic(classic, space?.id);
    toast(`Added to ${where}`);
    nav(routineIds.length === 1 ? `/routine/${routineIds[0]}` : `/space/${spaceId}`, { replace: true });
  });

  return (
    <Page title={classic.name} back>
      <p className="muted">{classic.how}</p>
      {classic.sessions.map((s) => (
        <div key={s.name} style={{ display: 'contents' }}>
          {classic.sessions.length > 1 && <SectionTitle>{s.name}</SectionTitle>}
          <p className="sub">{classicLength(s)}</p>
          {/* Exercises done in turn have a card of their own, as in the session. */}
          {listsOf(classicItems(s)).map((list) => (
            <div key={list[0].id} style={{ display: 'contents' }}>
              {list[0].group && <div className="group-label">{list.length > 2 ? 'Circuit' : 'Superset'}</div>}
              <div className="card flush">
                {list.map((i) => (
                  <div key={i.id} className="row">
                    <div className="grow">
                      <div className="title">{builtInById(i.exerciseId)?.name}</div>
                    </div>
                    <span className="sub">{i.sets} × {i.reps}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
      {spaces.length > 1 && (
        <Chips options={spaces.map((s) => s.id)} value={space?.id} onChange={(id) => id && setPicked(id)} label={(id) => spaces.find((s) => s.id === id)?.name ?? ''} />
      )}
      <button className="btn primary block" disabled={busy} onClick={() => void add()}>
        Add a copy to {where}
      </button>
    </Page>
  );
}
