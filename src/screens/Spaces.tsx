import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, SPACE_COLORS, uid, type Space } from '../db/schema';
import { guessSpaceIcon, SPACE_ICONS, knownSpaceIcon, spaceIconOf, type SpaceIconKey } from '../lib/activities';
import { SPACE_ICON_OPTIONS, SpaceIcon } from '../icons';
import { Field, Icon, IconPicker, Page, SectionTitle, Sheet, useBusy } from '../ui';
import { kitList, kitOf, MY_KIT_KEY, readMyKit, USUAL_KIT, type EquipmentKey } from '../lib/equipment';
import { getSetting } from '../actions';
import { LISTED_KIT, type OwnedWeights } from '../lib/weights';
import { displayColour } from '../lib/colours';
import { KitField } from './KitField';
import { PAPERS, paperFor, paperStyle } from '../lib/paper';

export function SpaceForm({ space, onClose }: { space?: Space; onClose: () => void }) {
  const count = useLiveQuery(() => db.spaces.count(), []) ?? 0;
  const [name, setName] = useState(space?.name ?? '');
  const [color, setColor] = useState(displayColour(space?.color) ?? SPACE_COLORS[count % SPACE_COLORS.length]);
  // Until one is picked, the icon follows the name as it is typed.
  const [icon, setIcon] = useState<SpaceIconKey | undefined>(knownSpaceIcon(space?.icon));
  const shown = icon ?? guessSpaceIcon(name);
  // A place that has not said goes by the list once kept on Profile, so that is what it starts from.
  const mine = useLiveQuery(async () => ({ kit: readMyKit(await getSetting(MY_KIT_KEY)) }), []);
  const [ticked, setKit] = useState<EquipmentKey[] | undefined>(kitOf(space));
  const kit = ticked ?? mine?.kit;
  const [weights, setWeights] = useState<OwnedWeights>(space?.weights ?? {});
  const save = async () => {
    const n = name.trim();
    if (!n) return;
    // Sizes go with their equipment: unticking kettlebells takes theirs too.
    const listed = LISTED_KIT.filter((k) => kit?.includes(k) && weights[k]?.length);
    const sizes = listed.length ? Object.fromEntries(listed.map((k) => [k, weights[k]])) : undefined;
    if (space) await db.spaces.update(space.id, { name: n, color, icon: shown, equipment: kit ?? [], weights: sizes });
    else await db.spaces.add({ id: uid(), name: n, color, icon: shown, equipment: kit ?? [], weights: sizes, order: count });
    onClose();
  };
  return (
    <Sheet title={space ? 'Edit place' : 'New place'} onClose={onClose}>
      <Field label="Name">
        <input value={name} autoFocus={!space} placeholder="Home, Gym, Outdoors…" onChange={(e) => setName(e.target.value)} />
      </Field>
      <div style={{ ['--space' as string]: color, display: 'contents' }}>
        <IconPicker
          label="Icon"
          options={SPACE_ICON_OPTIONS}
          value={shown}
          onChange={setIcon}
          hint={icon ? undefined : 'Guessed from the name'}
        />
      </div>
      <KitField value={kit} onChange={setKit} weights={weights} onWeights={setWeights} />
      <div className="field">
        <span>Colour</span>
        {/* The six post-it papers. The space stores the paper's strong colour, as before. */}
        <div className="papers" role="group" aria-label="Colour">
          {PAPERS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={paperFor(color).key === p.key}
              className={`paper-pick${paperFor(color).key === p.key ? ' on' : ''}`}
              style={{ ['--c' as string]: p.strong }}
              onClick={() => setColor(p.strong)}
            >
              <span className="postit" style={paperStyle(p.strong)} aria-hidden="true" />
              {p.name}
            </button>
          ))}
        </div>
      </div>
      <button className="btn primary block" disabled={!name.trim()} onClick={save}>
        Save
      </button>
      {space && (
        <Link to={`/space/${space.id}`} className="quiet-link">
          Routines and history here
        </Link>
      )}
    </Sheet>
  );
}

/** The kinds of place offered to add in one tap, by name. The rest are under "Other". */
const QUICK: SpaceIconKey[] = ['gym', 'home', 'outdoors', 'pool', 'studio', 'travel'];

/**
 * Where you train (`/places`): the first step of setting up, and where to change it later. A switched-on
 * place lends its equipment to the exercises you are shown; one switched off keeps everything but stops
 * counting. A kind of place is added in a tap with the equipment it usually has.
 */
export function PlacesScreen() {
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const { busy, run } = useBusy();
  const data = useLiveQuery(async () => ({ places: await db.spaces.orderBy('order').toArray(), mine: readMyKit(await getSetting(MY_KIT_KEY)) }), []);
  if (!data) return null;
  const { places, mine } = data;
  const edited = places.find((p) => p.id === editing);
  const quick = SPACE_ICONS.filter((k) => QUICK.includes(k.key) && !places.some((p) => spaceIconOf(p) === k.key)).sort((a, b) => a.label.localeCompare(b.label));
  const add = run(async (icon: SpaceIconKey, name: string) => {
    const id = uid();
    await db.spaces.add({ id, name, icon, color: SPACE_COLORS[(places.length + 3) % SPACE_COLORS.length], equipment: [...(USUAL_KIT[icon] ?? [])], order: places.length });
    // Straight to its equipment, unless there is nothing to say about it.
    if (icon !== 'pool' && icon !== 'outdoors') setEditing(id);
  });
  const said = (p: Space): string => {
    const kit = kitOf(p) ?? mine;
    if (!kit) return 'Tap to say what it has';
    return kit.length ? (kit.length <= 2 ? kitList(kit) : `${kit.length} kinds of equipment`) : 'No equipment';
  };

  return (
    <Page title="Places" back>
      <p className="muted">You see exercises you can do at the places switched on.</p>
      {places.length > 0 && (
        <div className="card flush">
          {places.map((p) => (
            <div key={p.id} className={`row place-row${p.off ? ' off' : ''}`} style={{ ['--space' as string]: displayColour(p.color) }}>
              <button type="button" className="place-open" onClick={() => setEditing(p.id)}>
                <span className="space-ico">{SpaceIcon[spaceIconOf(p)]}</span>
                <span className="grow">
                  <span className="title">{p.name}</span>
                  <span className="sub">{said(p)}</span>
                </span>
              </button>
              <button type="button" role="switch" aria-checked={!p.off} aria-label={`Train at ${p.name}`} className="switch" onClick={() => void db.spaces.update(p.id, { off: p.off ? undefined : true })} />
            </div>
          ))}
        </div>
      )}
      <SectionTitle>Add</SectionTitle>
      <div className="place-add">
        {quick.map((k) => (
          <button key={k.key} type="button" disabled={busy} onClick={() => void add(k.key, k.label)}>
            {SpaceIcon[k.key]}
            {k.label}
          </button>
        ))}
        <button type="button" onClick={() => setAdding(true)}>
          {Icon.plus}
          Other
        </button>
      </div>
      {adding && <SpaceForm onClose={() => setAdding(false)} />}
      {edited && <SpaceForm key={edited.id} space={edited} onClose={() => setEditing(undefined)} />}
    </Page>
  );
}
