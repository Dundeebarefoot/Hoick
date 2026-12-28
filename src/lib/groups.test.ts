import { describe, expect, it } from 'vitest';
import { readBar } from './bar';
import { EQUIPMENT, EQUIPMENT_GROUPS, kitAcross } from './equipment';
import { MUSCLE_GROUPS, MUSCLE_KEYS } from './muscles';

describe('the filter’s groups', () => {
  it('hold every body part and every kind of equipment once', () => {
    expect(MUSCLE_GROUPS.flatMap((g) => g.keys).sort()).toEqual([...MUSCLE_KEYS].sort());
    expect(EQUIPMENT_GROUPS.flatMap((g) => g.keys).sort()).toEqual(EQUIPMENT.map((e) => e.key).sort());
  });
  it('are in alphabetical order', () => {
    for (const groups of [MUSCLE_GROUPS, EQUIPMENT_GROUPS]) {
      const labels = groups.map((g) => g.label);
      expect(labels).toEqual([...labels].sort());
    }
  });
});

describe('the equipment across your places', () => {
  const home = { equipment: ['kettlebell'] };
  const pool = { equipment: ['pool'], off: true };
  it('adds up the places switched on', () => {
    expect(kitAcross([home, pool], undefined)).toEqual(['kettlebell']);
    expect(kitAcross([home, { ...pool, off: undefined }], undefined)).toEqual(['kettlebell', 'pool']);
  });
  it('uses the older list on Profile for a place that has not said', () => {
    expect(kitAcross([{}, home], ['bands'])).toEqual(['kettlebell', 'bands']);
    expect(kitAcross([], ['bands'])).toEqual(['bands']);
    expect(kitAcross([{}], undefined)).toBeUndefined();
  });
  it('tells a place with nothing from one that has not said', () => {
    expect(kitAcross([{ equipment: [] }], undefined)).toEqual([]);
  });
});

it('the bottom bar takes two buttons it knows', () => {
  expect(readBar(['scan', 'nonsense', 'pass', 'review'])).toEqual(['pass', 'scan']);
  expect(readBar(undefined)).toEqual([]);
});
