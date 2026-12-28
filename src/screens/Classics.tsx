import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Exercise, type RoutineItem, type Space } from '../db/schema';
import { CLASSICS, CLASSIC_STYLES, type Classic, type ClassicStyle } from '../data/routines';
import { classicItems, classicLength, classicMissing } from '../lib/classics';
import { kitList, kitOf, missingFrom, type EquipmentKey } from '../lib/equipment';
import { builtInById } from '../lib/library';
import { bestSwap } from '../lib/swap';
import { programmePath } from '../lib/schedule';
import { addPreset, getMyKit, newProgramme } from '../actions';
import { ActivityIcon } from '../icons';
import { Chips, Field, FoldCard, Icon, Page, SectionTitle, Sheet, useBusy } from '../ui';
import { SwapSheet } from './SwapSheet';

const KINDS = ['week', 'plan'] as const;

/** The place and style last picked, kept while the app is open, so Back from a preset returns to the same list. */
let lastStyle: ClassicStyle | undefined;
let lastPlace: string | undefined;

/** The places trained at, the one picked, and what it has (undefined when nothing has been said: all is possible). */
function usePlace() {
  const [picked, setPicked] = useState(lastPlace);
  const saved = useLiveQuery(async () => ({ mine: await getMyKit(), places: (await db.spaces.orderBy('order').toArray()).filter((s) => !s.off) }), []);
  if (!saved) return undefined;
  const { places, mine } = saved;
  const place = places.find((s) => s.id === picked) ?? places[0];
  const kit: EquipmentKey[] | undefined = place ? (kitOf(place) ?? mine) : mine;
  return {
    places,
    place,
    kit,
    pick: (id: string) => {
      lastPlace = id;
      setPicked(id);
    },
  };
}

/** Where it will be done, first: everything below follows from it. */
function PlaceChips({ places, place, onPick }: { places: Space[]; place?: Space; onPick: (id: string) => void }) {
  if (!places.length)
    return (
      <Link to="/places" className="btn block">
        {Icon.place}
        Where do you train?
      </Link>
    );
  // Always one: tapping the one that is on leaves it on.
  return <Chips options={places.map((s) => s.id)} value={place?.id} onChange={(id) => id && onPick(id)} label={(id) => places.find((s) => s.id === id)!.name} />;
}

/**
 * A new programme (`/programme/new`): the place first, then the presets it has the equipment for, those
 * that need something swapped, and starting from scratch.
 */
export function NewProgramme() {
  const nav = useNavigate();
  const { busy, run } = useBusy();
  const [scratch, setScratch] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('week');
  const [style, setStyle] = useState(lastStyle);
  const at = usePlace();
  if (!at) return null;
  const { places, place, kit } = at;
  const all = CLASSICS.map((c) => ({ c, missing: classicMissing(c, kit).length })).sort((a, b) => a.missing - b.missing || a.c.name.localeCompare(b.c.name));
  // Only the kinds this place can do as they are: the rest are found under "Needs a swap".
  const styles = CLASSIC_STYLES.filter((s) => all.some((x) => x.c.style === s && !x.missing));
  const shown = style && styles.includes(style) ? all.filter((x) => x.c.style === style) : all;
  const fits = shown.filter((x) => !x.missing);
  const rest = shown.filter((x) => x.missing);
  const create = run(async () => nav(programmePath(await newProgramme({ name, spaceId: place?.id, weekByWeek: kind === 'plan' })), { replace: true }));
  const row = ({ c, missing }: { c: Classic; missing: number }) => (
    <Link key={c.key} to={`/classics/${c.key}`} className="row">
      <span className="space-ico">{ActivityIcon[c.activity]}</span>
      <div className="grow">
        <div className="title">{c.name}</div>
        {/* The place has settled the equipment, so only how often is left to say. */}
        <div className="sub">{c.sub.split(' · ').pop()!.replace(/^\w/, (l) => l.toUpperCase())}</div>
      </div>
      {missing > 0 && (
        <span className="badge warn" aria-label={`${missing} to swap`}>
          {Icon.swap}
          {missing}
        </span>
      )}
      {Icon.chevRight}
    </Link>
  );
  return (
    <Page title="New programme" back>
      <PlaceChips places={places} place={place} onPick={at.pick} />
      <button type="button" className="prog-new" onClick={() => setScratch(true)}>
        {Icon.plus}
        Start from scratch
      </button>
      <SectionTitle>Presets</SectionTitle>
      {styles.length > 1 && (
        <Chips
          options={styles}
          value={style}
          onChange={(v) => {
            lastStyle = v;
            setStyle(v);
          }}
        />
      )}
      {fits.length > 0 && <div className="card flush">{fits.map(row)}</div>}
      {rest.length > 0 && (
        <FoldCard key={`${place?.id}${style}`} title="Needs a swap" count={rest.length}>
          {rest.map(row)}
        </FoldCard>
      )}
      {scratch && (
        <Sheet title="Start from scratch" onClose={() => setScratch(false)}>
          <Field label="Name">
            <input value={name} autoFocus onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="seg" role="group" aria-label="How it runs">
            {KINDS.map((k) => (
              <button key={k} type="button" className={kind === k ? 'on' : undefined} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k === 'week' ? 'Same every week' : 'Week by week'}
              </button>
            ))}
          </div>
          <button className="btn primary block" disabled={busy} onClick={() => void create()}>
            Create
          </button>
        </Sheet>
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

/**
 * One preset (`/classics/:key`): the place, what is in it with anything the place cannot do marked, and a
 * button that saves it as a programme of yours. Tapping an exercise swaps it; the preset itself never changes.
 */
export function ClassicScreen() {
  const { key = '' } = useParams();
  const nav = useNavigate();
  const { busy, run } = useBusy();
  const at = usePlace();
  const own = useLiveQuery(() => db.exercises.toArray(), []);
  const [typed, setName] = useState<string>();
  /** What to do instead, by the id of the exercise replaced: one swap counts in every session it is in. */
  const [swaps, setSwaps] = useState<Record<string, Exercise>>({});
  const [swapping, setSwapping] = useState<string>();
  const classic = CLASSICS.find((c) => c.key === key);
  if (!at || !own) return null;
  if (!classic) {
    return (
      <Page title="Preset" back="/programme/new">
        <div className="empty">This preset no longer exists.</div>
      </Page>
    );
  }
  const { places, place, kit } = at;
  const sessions = classic.sessions.map((s) => ({ s, items: classicItems(s) }));
  const ids = [...new Set(sessions.flatMap(({ items }) => items.map((i) => i.exerciseId)))];
  const nowOf = (id: string): Exercise => swaps[id] ?? builtInById(id)!;
  const cannot = ids.filter((id) => missingFrom(nowOf(id), kit).length);
  const inUse = (but: Record<string, Exercise> = swaps) => ids.map((id) => (but[id] ?? builtInById(id)!).id);
  const swapAll = () => {
    const next = { ...swaps };
    for (const id of cannot) {
      const to = bestSwap(builtInById(id)!, own, kit, inUse(next));
      if (to) next[id] = to;
    }
    setSwaps(next);
  };
  const swapped = Object.keys(swaps).length > 0;
  // A changed one is your own version, so it says where it is for.
  const name = typed ?? (swapped && place ? `${classic.name}, ${place.name}` : classic.name);
  const add = run(async () => nav(programmePath(await addPreset(classic, { name, spaceId: place?.id, swaps })), { replace: true }));
  const target = swapping && builtInById(swapping);

  return (
    <Page title={classic.name} back>
      <PlaceChips
        places={places}
        place={place}
        onPick={(id) => {
          // Swaps made for one place mean nothing at another.
          if (id !== place?.id) setSwaps({});
          at.pick(id);
        }}
      />
      {cannot.length > 0 && (
        <button type="button" className="btn block" onClick={swapAll}>
          {Icon.swap}
          Swap {cannot.length === 1 ? 'the one' : `the ${cannot.length}`} {place?.name ?? 'you'} can’t do
        </button>
      )}
      {sessions.map(({ s, items }) => (
        <div key={s.name} style={{ display: 'contents' }}>
          {classic.sessions.length > 1 && <SectionTitle>{s.name}</SectionTitle>}
          <p className="sub">{classicLength(s)}</p>
          {/* Exercises done in turn have a card of their own, as in the session. */}
          {listsOf(items).map((list) => (
            <div key={list[0].id} style={{ display: 'contents' }}>
              {list[0].group && <div className="group-label">{list.length > 2 ? 'Circuit' : 'Superset'}</div>}
              <div className="card flush">
                {list.map((i) => {
                  const now = nowOf(i.exerciseId);
                  const missing = missingFrom(now, kit);
                  return (
                    <button key={i.id} type="button" className="row" aria-label={`Swap ${now.name}`} onClick={() => setSwapping(i.exerciseId)}>
                      <div className="grow">
                        <div className="title">{now.name}</div>
                        {missing.length > 0 ? (
                          <div className="sub preset-need">Needs {kitList(missing).toLowerCase()}</div>
                        ) : (
                          swaps[i.exerciseId] && <div className="sub">For {builtInById(i.exerciseId)!.name.toLowerCase()}</div>
                        )}
                      </div>
                      <span className="sub">
                        {i.sets} × {i.reps}
                      </span>
                      {missing.length > 0 && <span className="preset-need">{Icon.swap}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
      <p className="muted">{classic.how}</p>
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <button className="btn primary block" disabled={busy} onClick={() => void add()}>
        Add to my programmes
      </button>
      {target && swapping && (
        <SwapSheet
          ids={inUse()}
          spaceId={place?.id}
          exercise={target}
          exercises={own}
          space={place}
          original={swaps[swapping] ? target.name : undefined}
          onOriginal={() => {
            setSwaps(({ [swapping]: _gone, ...others }) => others);
            setSwapping(undefined);
          }}
          onClose={() => setSwapping(undefined)}
          onPick={(e) => {
            setSwaps({ ...swaps, [swapping]: e });
            setSwapping(undefined);
          }}
        />
      )}
    </Page>
  );
}
