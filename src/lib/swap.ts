/**
 * Smart swap: up to three exercises to do instead of one, that work much the same muscles, are
 * counted the same way, and need only the kit there is. Where the exercise is on a ladder
 * (`src/data/ladders.ts`), one is the next step easier and one the next step harder. Pure.
 */
import type { Exercise } from '../db/schema';
import { SECTIONS } from '../data/exercises';
import { LADDERS } from '../data/ladders';
import { knownEquipment, missingFrom, needsOf, type EquipmentKey } from './equipment';
import { builtInById, builtInFor, wholeLibrary, worksOf } from './library';
import { movementOf } from './movement';
import type { Works } from './muscles';

export type Effort = 'easier' | 'similar' | 'harder';

export const EFFORT_LABEL: Record<Effort, string> = { easier: 'Easier', similar: 'Similar', harder: 'Harder' };

export interface SwapChoice {
  exercise: Exercise;
  /** How hard it is beside the one it replaces. Left out when there is no telling. */
  effort?: Effort;
}

/** Where each exercise sits: its ladder and its rung on it, by the built-in exercise's id. */
const RUNG = new Map<string, { ladder: number; rung: number }>();
LADDERS.forEach((rungs, ladder) =>
  rungs.forEach((names, rung) => {
    for (const name of names.split(';')) {
      const id = builtInFor({ name })?.libraryId;
      if (id) RUNG.set(id, { ladder, rung });
    }
  }),
);

/** How far down its section an exercise is listed: the ones people know best come first there. */
const LISTED = new Map<string, number>();
for (const s of SECTIONS)
  s.list
    .split('\n')
    .filter((l) => l.trim())
    .forEach((line, n) => {
      const id = builtInFor({ name: line.split('|')[0] })?.libraryId;
      if (id) LISTED.set(id, n);
    });

/** Each ladder's usual rung, where most people are: the one with its best-known exercise. */
const USUAL = LADDERS.map((rungs, ladder) => {
  const on = [...RUNG].filter(([, at]) => at.ladder === ladder).sort(([a], [b]) => (LISTED.get(a) ?? 0) - (LISTED.get(b) ?? 0));
  return on[0]?.[1].rung ?? Math.floor(rungs.length / 2);
});

/** The kind of movement, by its name: a squat is a closer stand-in for a squat than a leg extension. */
const PATTERNS: [string, RegExp][] = [
  ['carry', /carry|carries|farmer/],
  ['lunge', /lunge|split squat|step-?(up|down)/],
  ['squat', /squat|leg press/],
  ['curl', /curl/],
  ['hinge', /deadlift|\brdl\b|good morning|swing|hyperextension|back extension/],
  ['bridge', /bridge|thrust|frog pump/],
  ['pull-down', /pull-?ups?\b|chin-?ups?\b|pull-?down/],
  ['row', /\brow\b/],
  ['raise', /raise|\bfly\b|pec deck/],
  ['extension', /extension|push-?down|skull|kickback/],
  ['press', /press|push-?up|\bdip\b|jerk/],
  ['plank', /plank/],
  ['hold', /hold|hang\b/],
];
const patternOf = (name: string): string | undefined => PATTERNS.find(([, p]) => p.test(name.toLowerCase()))?.[0];

/** Jumps, throws and other quick work: no stand-in for a steady exercise, nor the other way round. */
const isQuick = (name: string): boolean => /jump|clapping|kipping|throw|slam|bound|\bhop\b|snatch|\bclean\b|jerk|swing/i.test(name);

/** Reps and weight × reps share their targets; time, distance and rounds each keep to their own. */
const countedAs = (e: Exercise): string => (e.measure === 'weight_reps' ? 'reps' : e.measure);

/** Kit that sets how hard an exercise is by how much of it you choose. */
const LOADS: EquipmentKey[] = ['kettlebell', 'dumbbell', 'barbell', 'ezbar', 'trapbar', 'landmine', 'plates', 'bands', 'clubs', 'medball', 'sandbag', 'sled', 'cable', 'machine'];
const isLoaded = (e: Exercise): boolean => needsOf(e).some((k) => LOADS.includes(k));

/** Kit fewer people reach for: offered, but after the rest. */
const RARER: EquipmentKey[] = ['trapbar', 'landmine', 'plates', 'bands', 'clubs', 'swissball', 'medball', 'sandbag', 'sled', 'battleropes', 'sliders'];

/** How alike the work is, 0 to 1: the main muscles count for most (cosine similarity). */
function likeness(a: Works, b: Works): number {
  const weight = (w: Works, m: string) => (w.main.some((x) => x === m) ? 1 : w.also.some((x) => x === m) ? 0.35 : 0);
  const all = [...new Set([...a.main, ...a.also, ...b.main, ...b.also])];
  const sum = (f: (m: string) => number) => all.reduce((t, m) => t + f(m), 0);
  const size = (w: Works) => Math.sqrt(sum((m) => weight(w, m) ** 2));
  return sum((m) => weight(a, m) * weight(b, m)) / (size(a) * size(b) || 1);
}

/** Less alike than this is a different exercise, not a swap: better to offer fewer. */
const ALIKE_ENOUGH = 0.6;

/** How many rungs away still counts as the next step. */
const REACH = 3;

/**
 * The swaps to offer for an exercise, easiest first. `kit` is what there is to use; `leaveOut` the
 * exercises already in the session. Fewer than three, or none, when little is alike.
 */
export function swapsFor(from: Exercise, own: Exercise[], kit: readonly EquipmentKey[] | undefined, leaveOut: string[] = []): SwapChoice[] {
  const works = worksOf(from);
  const idOf = (e: Exercise) => builtInFor(e)?.libraryId;
  const place = RUNG.get(idOf(from) ?? '');
  // Some may be straight from the app, not yours yet (a preset's).
  const taken = new Set(
    leaveOut.map((id) => {
      const e = own.find((o) => o.id === id) ?? builtInById(id);
      return (e && idOf(e)) ?? id;
    }),
  );
  const mobility = movementOf(from) === 'mobility';
  const pattern = patternOf(from.name);
  const mine = new Set(own.map((e) => e.id));

  const found = wholeLibrary(own).flatMap((e) => {
    if (e.id === from.id || taken.has(idOf(e) ?? e.id) || (idOf(e) && idOf(e) === idOf(from))) return [];
    if (countedAs(e) !== countedAs(from) || missingFrom(e, kit).length || (movementOf(e) === 'mobility') !== mobility) return [];
    const at = RUNG.get(idOf(e) ?? '');
    const steps = place && at && at.ladder === place.ladder ? at.rung - place.rung : undefined;
    const w = worksOf(e);
    const alike = likeness(works, w);
    // A step on the same ladder is a fair swap whatever its muscles; anything else must match well.
    if (steps === undefined && (alike < ALIKE_ENOUGH || !w.main.some((m) => works.main.includes(m)))) return [];
    const score =
      alike +
      (pattern && patternOf(e.name) === pattern ? 0.3 : 0) +
      (steps === 0 ? 0.3 : 0) +
      (e.measure === from.measure ? 0.15 : 0) +
      (!!e.unilateral === !!from.unilateral ? 0.05 : 0) +
      (mine.has(e.id) ? 0.05 : 0) -
      (isQuick(e.name) !== isQuick(from.name) ? 0.4 : 0) -
      // Off its ladder, the usual push-up is a better guess than one against the wall.
      (at && steps === undefined ? 0.1 * Math.abs(at.rung - USUAL[at.ladder]) : 0) -
      (needsOf(e).some((k) => RARER.includes(k) && !needsOf(from).includes(k)) ? 0.1 : 0) -
      0.01 * Math.min(LISTED.get(idOf(e) ?? '') ?? 0, 20);
    return [{ e, steps, score }];
  });
  found.sort((a, b) => b.score - a.score);

  /** What is on the ladder below (-1) or above (+1), nearest rung first. */
  const steps = (dir: 1 | -1) =>
    found
      .filter((f) => f.steps !== undefined && f.steps * dir > 0 && f.steps * dir <= REACH)
      .sort((a, b) => (a.steps! - b.steps!) * dir || b.score - a.score);
  const [easier, ...evenEasier] = steps(-1);
  const [harder, ...evenHarder] = steps(1);
  const picked = [easier, harder].filter(Boolean);

  // The rest are as alike as can be, with different kit from each other where there is a choice:
  // a swap is often because something is in use. Another step on the ladder beats a loose match.
  const kitKey = (e: Exercise) => needsOf(e).join();
  const worth = (f: (typeof found)[number]) => f.score - 0.15 * picked.filter((s) => !s.steps && kitKey(s.e) === kitKey(f.e)).length;
  const fill = (from: typeof found) => {
    const left = [...from];
    while (left.length && picked.length < 3) {
      const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a));
      picked.push(best);
      left.splice(left.indexOf(best), 1);
    }
  };
  const level = found.filter((f) => !f.steps);
  fill(level.filter((f) => f.steps === 0));
  // A new rung first, so the two steps are not much the same.
  const farther = [...evenHarder.filter((f) => f.steps !== harder.steps), ...evenEasier.filter((f) => f.steps !== easier.steps)];
  while (farther.length && picked.length < 3) picked.push(farther.shift()!);
  fill(level.filter((f) => f.steps === undefined));

  /**
   * On one ladder, the rungs tell. With kit on both that comes in weights, the weight decides, so
   * they are alike. Otherwise (a push-up for a bench press) it depends on the person: no label.
   */
  const effortOf = ({ e, steps: n }: (typeof found)[number]): Effort | undefined =>
    n ? (n < 0 ? 'easier' : 'harder') : n === 0 || (isLoaded(from) && isLoaded(e)) ? 'similar' : undefined;
  return picked
    .sort((a, b) => (a.steps ?? 0) - (b.steps ?? 0))
    .map((f) => {
      const effort = effortOf(f);
      return { exercise: f.e, ...(effort ? { effort } : {}) };
    });
}

/**
 * The kit to go by: the space's own, else the kit in your profile. When neither has been said,
 * only what the session's exercises already need, so nothing unlikely is offered.
 */
export const kitForSwap = (space: EquipmentKey[] | undefined, mine: EquipmentKey[] | undefined, session: Exercise[]): EquipmentKey[] =>
  space ?? mine ?? knownEquipment(session.flatMap((e) => needsOf(e)));

/** The one to take when nobody is choosing: as hard as the one it replaces, else no telling, else easier. */
export function bestSwap(...args: Parameters<typeof swapsFor>): Exercise | undefined {
  const choices = swapsFor(...args);
  const rank = (c: SwapChoice) => ['similar', undefined, 'easier', 'harder'].indexOf(c.effort);
  return [...choices].sort((a, b) => rank(a) - rank(b))[0]?.exercise;
}
