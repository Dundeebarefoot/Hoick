import { useState } from 'react';
import type { Exercise, RoutineItem, SetEntry, Side, Space, Workout } from '../db/schema';
import { db } from '../db/schema';
import { hasResult } from '../db/queries';
import { columnsFor, saveSet, SIDES, type SetValues } from '../lib/logging';
import { shownAs } from '../lib/bodyweight';
import { needsOf } from '../lib/equipment';
import { ownedFor, sizesFor, stepSize } from '../lib/weights';
import { Chips, Sheet, useFeedback } from '../ui';
import { HeroStepper, heroColumn, LineStepper } from './Steppers';

/**
 * Put right a set just logged, over the rest screen: the rest carries on underneath. Nothing is
 * changed until Save, and closing the sheet leaves the set as it was.
 */
export function FixSet({
  workout,
  item,
  exercise,
  entries,
  weights,
  onClose,
}: {
  workout: Workout;
  item: RoutineItem;
  exercise: Exercise;
  /** The set's entries: one, or its left and right. */
  entries: SetEntry[];
  /** The sizes the place has, when they are listed. */
  weights?: Space['weights'];
  onClose: () => void;
}) {
  const { toast } = useFeedback();
  // The set as it was when the sheet opened, so nothing that happens meanwhile changes what is being corrected.
  const [was] = useState({ workout, item, exercise, entries });
  const [side, setSide] = useState<Side | undefined>(was.entries[was.entries.length - 1].side);
  const [changes, setChanges] = useState<Record<string, SetValues>>({});
  const entry = was.entries.find((e) => e.side === side) ?? was.entries[0];
  const vals: SetValues = { ...entry, ...changes[side ?? ''] };
  const cols = columnsFor(was.exercise);
  const hero = heroColumn(cols);
  const bodyweight = shownAs(was.exercise) === 'bodyweight';
  const owned = ownedFor(needsOf(was.exercise), weights);
  const uneven = entry.weight2 != null;

  const least = (key: keyof SetValues) => (bodyweight && key === 'weight' ? -(entry.bodyWeight ?? 300) : 0);
  // Reads the latest change inside the update, so a value typed a moment ago is where a tap starts from.
  const change = (key: keyof SetValues, next: (now: SetValues) => number | undefined) =>
    setChanges((all) => {
      const mine = all[side ?? ''];
      const v = next({ ...entry, ...mine });
      return { ...all, [side ?? '']: { ...mine, [key]: v == null ? v : Math.max(least(key), v) } };
    });
  const bump = (key: keyof SetValues, by: number) =>
    change(key, (now) => {
      const from = now[key] ?? 0;
      if (!owned || (key !== 'weight' && key !== 'weight2')) return Math.round((from + by) * 100) / 100;
      return stepSize(sizesFor(owned, { pair: entry.count === 2 && !uneven, other: now[key === 'weight' ? 'weight2' : 'weight'] }), from, by > 0);
    });

  const save = async () => {
    const changed = was.entries.filter((e) => changes[e.side ?? '']);
    if (changed.some((e) => !hasResult({ ...e, ...changes[e.side ?? ''] }))) {
      toast(`Enter the ${hero.label.toLowerCase()} first.`);
      return;
    }
    try {
      await db.transaction('rw', db.sets, db.settings, async () => {
        for (const e of changed) await saveSet(was.workout, was.item, was.exercise, e.setNo, changes[e.side ?? ''], e.side);
      });
      onClose();
    } catch {
      toast('That did not save. Try again.');
    }
  };

  const line = (col: (typeof cols)[number], key: keyof SetValues, hand?: string) => (
    <LineStepper
      key={`${side}${key}`}
      col={col}
      name={was.exercise.name}
      value={vals[key]}
      body={bodyweight ? {} : undefined}
      hand={hand}
      times={!uneven && !bodyweight && col.key === 'weight' && entry.count ? entry.count : undefined}
      onType={(v) => change(key, () => v)}
      onBump={(by) => bump(key, by)}
    />
  );

  return (
    <Sheet title={`${was.exercise.name}, set ${entry.setNo}`} onClose={onClose}>
      {was.entries.length > 1 && <Chips className="two" options={SIDES} value={side} onChange={(s) => s && setSide(s)} label={(s) => (s === 'L' ? 'Left' : 'Right')} />}
      <div className="ex-values fix-set">
        <HeroStepper key={side} col={hero} name={was.exercise.name} value={vals[hero.key]} onType={(v) => change(hero.key, () => v)} onBump={(by) => bump(hero.key, by)} />
        {cols.filter((c) => c !== hero).flatMap((c) => (c.key === 'weight' && uneven ? [line(c, 'weight', 'one hand'), line(c, 'weight2', 'other hand')] : [line(c, c.key)]))}
      </div>
      <button type="button" className="btn primary big block" onClick={() => void save()}>
        Save
      </button>
    </Sheet>
  );
}
