import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type RoutineItem } from '../db/schema';
import { CLASSICS, CLASSIC_STYLES, type Classic, type ClassicStyle } from '../data/routines';
import { classicFits, classicItems, classicLength } from '../lib/classics';
import { builtInById } from '../lib/library';
import { addPreset, getMyKit, newProgramme } from '../actions';
import { ActivityIcon } from '../icons';
import { Chips, Field, FoldCard, Icon, Page, SectionTitle, useBusy } from '../ui';

const KINDS = ['week', 'plan'] as const;

/** The style chip last picked, kept while the app is open, so Back from a preset returns to the same list. */
let lastStyle: ClassicStyle | undefined;

/**
 * A new programme (`/programme/new`): name one and start from scratch, or take a preset. Presets your
 * places do not have the equipment for are folded away.
 */
export function NewProgramme() {
  const nav = useNavigate();
  const { busy, run } = useBusy();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('week');
  const [style, setStyle] = useState(lastStyle);
  const saved = useLiveQuery(async () => ({ kit: await getMyKit(), places: (await db.spaces.orderBy('order').toArray()).filter((s) => !s.off) }), []);
  const [place, setPlace] = useState<string>();
  if (!saved) return null;
  const { kit, places } = saved;
  const spaceId = place ?? places[0]?.id;
  const list = CLASSICS.filter((c) => !style || c.style === style).sort((a, b) => a.name.localeCompare(b.name));
  const fits = kit ? list.filter((c) => classicFits(c, kit)) : list;
  const rest = list.filter((c) => !fits.includes(c));
  const create = run(async () => nav(`/programme/${await newProgramme({ name, spaceId, weekByWeek: kind === 'plan' })}`, { replace: true }));
  const row = (c: Classic) => (
    <Link key={c.key} to={`/classics/${c.key}`} className="row">
      <span className="space-ico">{ActivityIcon[c.activity]}</span>
      <div className="grow">
        <div className="title">{c.name}</div>
        <div className="sub">{c.sub}</div>
      </div>
      {Icon.chevRight}
    </Link>
  );
  return (
    <Page title="New programme" back>
      <SectionTitle>Start from scratch</SectionTitle>
      <div className="card stack">
        <input className="input" aria-label="Name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="seg" role="group" aria-label="How it runs">
          {KINDS.map((k) => (
            <button key={k} type="button" className={kind === k ? 'on' : undefined} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'week' ? 'Same every week' : 'Week by week'}
            </button>
          ))}
        </div>
        {places.length > 1 && <Chips options={places.map((s) => s.id)} value={spaceId} onChange={(id) => id && setPlace(id)} label={(id) => places.find((s) => s.id === id)?.name ?? ''} />}
        <button className="btn primary block" disabled={busy} onClick={() => void create()}>
          Create
        </button>
      </div>
      <SectionTitle>Or a preset</SectionTitle>
      <Chips
        options={CLASSIC_STYLES}
        value={style}
        onChange={(v) => {
          lastStyle = v;
          setStyle(v);
        }}
      />
      {fits.length > 0 && <div className="card flush">{fits.map(row)}</div>}
      {rest.length > 0 && (
        <FoldCard key={style} title="Need more equipment" count={rest.length}>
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

/** One preset (`/classics/:key`): what is in it, and a button that makes it a programme of yours, under the name you give it. */
export function ClassicScreen() {
  const { key = '' } = useParams();
  const nav = useNavigate();
  const { busy, run } = useBusy();
  const spaces = useLiveQuery(() => db.spaces.orderBy('order').toArray(), []);
  const [picked, setPicked] = useState<string>();
  const [name, setName] = useState<string>();
  const classic = CLASSICS.find((c) => c.key === key);
  if (!spaces) return null;
  if (!classic) {
    return (
      <Page title="Preset" back="/programme/new">
        <div className="empty">This preset no longer exists.</div>
      </Page>
    );
  }
  const places = spaces.filter((s) => !s.off);
  const space = places.find((s) => s.id === picked) ?? places[0];
  const add = run(async () => nav(`/programme/${await addPreset(classic, { name, spaceId: space?.id })}`, { replace: true }));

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
      <Field label="Name">
        <input value={name ?? classic.name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {places.length > 1 && (
        <div className="field">
          <span>Place</span>
          <Chips options={places.map((s) => s.id)} value={space?.id} onChange={(id) => id && setPicked(id)} label={(id) => places.find((s) => s.id === id)?.name ?? ''} />
        </div>
      )}
      <button className="btn primary block" disabled={busy} onClick={() => void add()}>
        Add to my programmes
      </button>
    </Page>
  );
}
