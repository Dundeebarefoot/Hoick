import { useState, type ReactNode } from 'react';
import type { Exercise, Space } from '../db/schema';
import { EQUIPMENT_GROUPS, equipmentLabel, kitOf, type EquipmentKey } from '../lib/equipment';
import { NO_FILTER, type Filter, type KitChoice } from '../lib/library';
import { MOVEMENT_LABEL, MOVEMENTS, type Movement } from '../lib/movement';
import { MUSCLE_GROUPS, muscleLabel, type Muscle } from '../lib/muscles';
import { Chips, Icon } from '../ui';
import { GroupedChoices, type ChoiceGroup } from './GroupedChoices';

const kitLabel = (k: KitChoice): string => (k === 'none' ? 'No equipment' : equipmentLabel(k));
// "Other" says little as a filter: swings, carries, complexes and cardio are what is in it.
const groupLabel = (g: Movement): string => (g === 'other' ? 'Whole body' : MOVEMENT_LABEL[g]);

const MOVEMENT_GROUP: ChoiceGroup<Movement>[] = [{ label: 'Movement', keys: MOVEMENTS }];

/** Filters left on, by screen, while the app is open: Back from an exercise returns to the same list. */
const kept = new Map<string, Filter>();

export function useFilter(screen?: string): [Filter, (f: Filter) => void] {
  const [filter, setFilter] = useState<Filter>((screen && kept.get(screen)) || NO_FILTER);
  return [
    filter,
    (f) => {
      if (screen) kept.set(screen, f);
      setFilter(f);
    },
  ];
}

/**
 * Two buttons, Body part and Equipment. Each opens a short list of groups (Movement, Arms, Back…), and a
 * group opens its own choices, so no long list is ever spread out. A button says what is picked. With
 * `kit` (what there is to use) only that is offered, and anything already picked. `places` adds a
 * choice of where you are.
 */
export function ExerciseFilter({
  value,
  onChange,
  kit: have,
  places = [],
  count,
  startOpen,
}: {
  value: Filter;
  onChange: (f: Filter) => void;
  kit?: readonly EquipmentKey[];
  places?: Space[];
  /** How many exercises fit, said on the button that closes the choices. */
  count: number;
  /** Open on the body parts. */
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState<'body' | 'kit' | undefined>(startOpen ? 'body' : undefined);
  // With a place picked, that is usually choice enough: its equipment is folded away under one row.
  const [more, setMore] = useState(value.kit.length > 0);
  const offer = (k: EquipmentKey) => !have || have.includes(k) || value.kit.includes(k);
  const kitGroups: ChoiceGroup<KitChoice>[] = [
    { label: 'No equipment', keys: ['none'] },
    ...EQUIPMENT_GROUPS.map((g) => ({ label: g.label, keys: g.keys.filter(offer) })),
  ];
  const where = places.filter((p) => !p.off && kitOf(p));
  const place = where.find((p) => p.id === value.place);
  const body = [...value.groups.map(groupLabel), ...value.muscles.map(muscleLabel)];
  const kit = [...(place ? [place.name] : []), ...value.kit.map(kitLabel)];
  const picked = open === 'body' ? body : kit;

  const button = (which: 'body' | 'kit', label: string, said: string[], clear: Partial<Filter>) => (
    <div className={`filter-btn${said.length ? ' on' : ''}`}>
      <button type="button" className="filter-open" aria-expanded={open === which} aria-label={said.length ? `${label}: ${said.join(', ')}` : label} onClick={() => setOpen(open === which ? undefined : which)}>
        <span>{said.join(', ') || label}</span>
        {!said.length && Icon.chevDown}
      </button>
      {said.length > 0 && (
        <button type="button" className="filter-clear" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange({ ...value, ...clear })}>
          {Icon.close}
        </button>
      )}
    </div>
  );

  return (
    <div className="filters">
      {button('body', 'Body part', body, { muscles: [], groups: [] })}
      {button('kit', 'Equipment', kit, { kit: [], place: undefined })}
      {open && (
        <div className="card flush filter-panel">
          {/* Keyed, so each button's groups start closed. */}
          {open === 'body' ? (
            <div key="body">
              <GroupedChoices<Movement> groups={MOVEMENT_GROUP} value={value.groups} label={groupLabel} onChange={(groups) => onChange({ ...value, groups })} />
              <GroupedChoices<Muscle> groups={MUSCLE_GROUPS} value={value.muscles} label={muscleLabel} onChange={(muscles) => onChange({ ...value, muscles })} />
            </div>
          ) : (
            <div key="kit">
              {where.length > 1 && (
                <div className="filter-places">
                  <Chips options={where.map((p) => p.id)} value={place?.id} onChange={(id) => {
                    setMore(false);
                    onChange({ ...value, place: id });
                  }} label={(id) => where.find((p) => p.id === id)!.name} />
                </div>
              )}
              {place && where.length > 1 && (
                <button type="button" className="row choice-row" aria-expanded={more} onClick={() => setMore(!more)}>
                  <span className="title grow">Equipment here</span>
                  <span className={`chev${more ? ' open' : ''}`}>{Icon.chevDown}</span>
                </button>
              )}
              {(more || !place || where.length < 2) && (
                <GroupedChoices<KitChoice> groups={kitGroups} value={value.kit} label={kitLabel} onChange={(k) => onChange({ ...value, kit: k })} />
              )}
            </div>
          )}
          {picked.length > 0 && (
            <button type="button" className="btn primary filter-done" onClick={() => setOpen(undefined)}>
              Show {count}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** One quiet line under a list held to your equipment: it shows the exercises held back, or hides them again. */
export function KitLine({ showAll, heldBack, onToggle }: { showAll: boolean; heldBack: number; onToggle: () => void }) {
  if (!showAll && !heldBack) return null;
  return (
    <button type="button" className="kit-filter" onClick={onToggle}>
      {showAll ? 'Only what I have equipment for' : `Show ${heldBack} that ${heldBack === 1 ? 'needs' : 'need'} other equipment`}
    </button>
  );
}

/** How many rows a long list starts with, and adds each time, so a phone never draws hundreds at once. */
const STEP = 20;

/** The first rows of a list, with a button for more. */
export function SomeRows({ list, row }: { list: Exercise[]; row: (e: Exercise) => ReactNode }) {
  const [count, setCount] = useState(STEP);
  return (
    <>
      {list.slice(0, count).map(row)}
      {list.length > count && (
        <button className="row quiet-row" onClick={() => setCount(count + STEP)}>
          <div className="grow">Show more ({list.length - count})</div>
        </button>
      )}
    </>
  );
}

/** Exercises found: those that fit best, then, under "Also works it", those that do so less. */
export function ExerciseRows({ main, also, row, empty = 'No matches.' }: { main: Exercise[]; also: Exercise[]; row: (e: Exercise) => ReactNode; empty?: string }) {
  if (!main.length && !also.length) return <div className="card flush"><div className="empty">{empty}</div></div>;
  return (
    <>
      {main.length > 0 && (
        <div className="card flush">
          <SomeRows list={main} row={row} />
        </div>
      )}
      {also.length > 0 && (
        <>
          <div className="group-label">Also works it</div>
          <div className="card flush">
            <SomeRows list={also} row={row} />
          </div>
        </>
      )}
    </>
  );
}
