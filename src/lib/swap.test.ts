import { describe, expect, it } from 'vitest';
import type { Exercise } from '../db/schema';
import { LADDERS } from '../data/ladders';
import { EQUIPMENT, needsOf, type EquipmentKey } from './equipment';
import { BUILT_IN, builtInFor, worksOf } from './library';
import { kitForSwap, swapsFor } from './swap';

const ex = (name: string) => builtInFor({ name })!;
const GYM = EQUIPMENT.map((e) => e.key);
const said = (name: string, kit: EquipmentKey[], own: Exercise[] = [], leaveOut: string[] = []) =>
  swapsFor(ex(name), own, kit, leaveOut).map((c) => `${c.exercise.name}${c.effort ? `: ${c.effort}` : ''}`);

describe('the ladders', () => {
  const names = LADDERS.flat().flatMap((r) => r.split(';').map((n) => n.trim()));

  it('name only exercises that come with the app, each on one rung', () => {
    expect(names.filter((n) => !builtInFor({ name: n }))).toEqual([]);
    const ids = names.map((n) => ex(n).libraryId);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});

describe('smart swap', () => {
  it('offers an easier, a similar and a harder one where there is a ladder', () => {
    expect(said('Push-up', [])).toEqual(['Knee push-up: easier', 'Wide push-up: similar', 'Decline push-up: harder']);
    expect(said('Bodyweight squat', [])).toEqual(['Assisted squat: easier', 'Paused bodyweight squat: similar', 'Bodyweight split squat: harder']);
  });

  it('offers steps up from the bottom of a ladder', () => {
    expect(said('Wall push-up', []).every((s) => s.endsWith(': harder'))).toBe(true);
  });

  it('calls weighted ones similar, and says nothing when there is no telling', () => {
    expect(said('Bench press', ['dumbbell', 'bench'])[0]).toBe('Dumbbell bench press: similar');
    expect(said('Bench press', [])).toContain('Push-up');
  });

  it('keeps to the kit, the way of counting and the muscles, right through the list', () => {
    for (const kit of [GYM, ['kettlebell', 'pullup'], []] as EquipmentKey[][]) {
      // One in five is plenty, and quick.
      for (const e of BUILT_IN.filter((_, n) => n % 5 === 0)) {
        const got = swapsFor(e, [], kit).map((c) => c.exercise);
        expect(got.length, e.name).toBeLessThanOrEqual(3);
        expect(new Set(got.map((g) => g.id)).size).toBe(got.length);
        for (const g of got) {
          expect(g.id).not.toBe(e.id);
          expect(needsOf(g).filter((k) => !kit.includes(k)), `${e.name} → ${g.name}`).toEqual([]);
          expect([g.measure === 'weight_reps' ? 'reps' : g.measure]).toEqual([e.measure === 'weight_reps' ? 'reps' : e.measure]);
          const all = [...worksOf(g).main, ...worksOf(g).also];
          expect(all.some((m) => worksOf(e).main.includes(m)), `${e.name} → ${g.name}`).toBe(true);
        }
      }
    }
  });

  it('leaves out what is in the session, and offers your own copy rather than a second one', () => {
    const mine: Exercise = { id: 'mine', name: 'Knee press-ups', libraryId: 'knee-push-up', measure: 'reps', needs: [], links: [] };
    expect(swapsFor(ex('Push-up'), [mine], [])[0].exercise.id).toBe('mine');
    expect(said('Push-up', [], [mine], ['mine'])).not.toContain('Knee press-ups: easier');
    expect(said('Push-up', [], [mine], ['mine'])).not.toContain('Knee push-up: easier');
  });

  it('has nothing to offer for an exercise it knows nothing about', () => {
    expect(swapsFor({ id: 'x', name: 'Mystery', measure: 'reps', links: [] }, [], GYM)).toEqual([]);
  });

  it('goes by the space, then your kit, then what the session already uses', () => {
    const session = [ex('Bench press'), ex('Pull-up')];
    expect(kitForSwap([], ['barbell'], session)).toEqual([]);
    expect(kitForSwap(undefined, ['bands'], session)).toEqual(['bands']);
    expect(kitForSwap(undefined, undefined, session)).toEqual(['barbell', 'bench', 'pullup']);
  });
});
