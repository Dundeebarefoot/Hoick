import { SECTIONS } from '../data/exercises';
import type { Exercise, Measure } from '../db/schema';
import type { ExerciseCategory } from './categories';
import { knownEquipment, needsOf, equipmentLabel, type EquipmentKey } from './equipment';
import { movementOf, type Movement } from './movement';
import { guessWorks, muscleLabel, MUSCLE_KEYS, type Muscle, type Works } from './muscles';

/** An exercise that comes with the app. It is not in the database until you use it. */
export interface BuiltIn extends Exercise {
  libraryId: string;
  muscles: Muscle[];
  also: Muscle[];
  needs: EquipmentKey[];
  otherNames: string[];
}

const PREFIX = 'lib:';

/** Whether this is one straight from the app, rather than one of your own. */
export const isBuiltIn = (e: { id: string }): boolean => e.id.startsWith(PREFIX);

const SHORT: Record<string, string> = { kb: 'kettlebell', db: 'dumbbell', bb: 'barbell' };

/** A name with capitals, punctuation, plurals and KB / DB / BB evened out, to compare by. */
export const nameKey = (name: string): string =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => SHORT[w] ?? w.replace(/(ss|ch|sh|x)es$/, '$1').replace(/([^su])s$/, '$1'))
    .join(' ');

/** The kind of kit decides the section of the exercise list. */
const SECTION_OF_KIT: Partial<Record<EquipmentKey, ExerciseCategory>> = {
  kettlebell: 'kettlebell',
  clubs: 'club',
  cable: 'cable',
  machine: 'machine',
  dumbbell: 'free_weights',
  barbell: 'free_weights',
  ezbar: 'free_weights',
  trapbar: 'free_weights',
  landmine: 'free_weights',
  plates: 'free_weights',
  pullup: 'bodyweight',
  dipbars: 'bodyweight',
  rings: 'bodyweight',
  bench: 'bodyweight',
  box: 'bodyweight',
  bike: 'cardio',
  rower: 'cardio',
  treadmill: 'cardio',
  skierg: 'cardio',
  elliptical: 'cardio',
  stairs: 'cardio',
  rope: 'cardio',
  pool: 'cardio',
};

const MEASURE_NOTE: Record<string, Measure> = { reps: 'reps', time: 'time', dist: 'distance', rounds: 'rounds' };

const words = (text = '', by = ','): string[] =>
  text
    .split(by)
    .map((w) => w.trim())
    .filter(Boolean);

/** One line of `src/data/exercises.ts` (its notes are explained there). */
function readLine(line: string, kit: EquipmentKey | undefined, movement: Movement): BuiltIn {
  const [name, main, also, notes, others, round] = line.split('|').map((x) => x.trim());
  const flags = words(notes, ' ');
  const muscles = words(main) as Muscle[];
  const measure = flags.map((f) => MEASURE_NOTE[f]).find(Boolean) ?? 'weight_reps';
  const libraryId = name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return {
    id: PREFIX + libraryId,
    libraryId,
    name,
    measure,
    category: movement === 'mobility' ? 'mobility' : kit ? (SECTION_OF_KIT[kit] ?? 'other') : muscles[0] === 'cardio' ? 'cardio' : 'bodyweight',
    movement,
    muscles,
    also: words(also) as Muscle[],
    needs: knownEquipment([...(kit ? [kit] : []), ...flags.filter((f) => f.startsWith('+')).map((f) => f.slice(1))]),
    // Said outright, so the guess from the name is never needed: "Dumbbell push-up" is not weighted.
    ...(measure === 'reps' || measure === 'weight_reps' ? { bodyweight: flags.includes('bw') } : {}),
    ...(flags.includes('1') ? { unilateral: true } : {}),
    // "2 Double clean; 1 Double press": how many of each, then its name.
    ...(round ? { parts: words(round, ';').map((p) => ({ reps: parseInt(p, 10), name: p.replace(/^\d+\s*/, '') })) } : {}),
    links: [],
    otherNames: words(others, ';'),
  };
}

/** Every exercise that comes with the app, by name. */
export const BUILT_IN: BuiltIn[] = SECTIONS.flatMap((s) =>
  s.list
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => readLine(line, s.kit, s.movement)),
).sort((a, b) => a.name.localeCompare(b.name));

const BY_ID = new Map(BUILT_IN.map((e) => [e.libraryId, e]));

// An exercise's own name always beats another's "other name".
const BY_NAME = new Map<string, BuiltIn>();
for (const e of BUILT_IN) for (const n of e.otherNames) BY_NAME.set(nameKey(n), e);
for (const e of BUILT_IN) BY_NAME.set(nameKey(e.name), e);

/** The built-in exercise with this id, with or without the "lib:" in front. */
export const builtInById = (id: string): BuiltIn | undefined => BY_ID.get(id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id);

/** The built-in exercise one of your own matches: the one it was copied from, else one with its name. */
export const builtInFor = (e: { name: string; libraryId?: string }): BuiltIn | undefined =>
  (e.libraryId ? BY_ID.get(e.libraryId) : undefined) ?? BY_NAME.get(nameKey(e.name));

/** Your own exercises and the built-in ones you have no copy of, by name. */
export function wholeLibrary(own: Exercise[]): Exercise[] {
  const have = new Set(own.map((e) => builtInFor(e)?.libraryId));
  return [...own, ...BUILT_IN.filter((e) => !have.has(e.libraryId))].sort((a, b) => a.name.localeCompare(b.name));
}

/** The body parts an exercise works: the ones chosen for it, else its built-in twin's, else a guess. */
export function worksOf(e: Exercise): Works {
  const twin = builtInFor(e);
  const known = (keys: Muscle[]) => MUSCLE_KEYS.filter((k) => keys.includes(k));
  if (e.muscles || e.also) return { main: known(e.muscles ?? []), also: known(e.also ?? []) };
  return twin ? { main: twin.muscles, also: twin.also } : guessWorks(e.name);
}

/* ── Filtering ── */

/** Kit you can pick in the filter; "none" is for exercises that need nothing. */
export type KitChoice = EquipmentKey | 'none';

export interface Filter {
  kit: KitChoice[];
  muscles: Muscle[];
  groups: Movement[];
  /** Only what this place (`Space.id`) has the equipment for, instead of all your places. */
  place?: string;
}

export const NO_FILTER: Filter = { kit: [], muscles: [], groups: [] };

export const isFiltering = (f: Filter): boolean => !!(f.kit.length || f.muscles.length || f.groups.length);

/**
 * Whether a list is held to the equipment you have. Browsing is, but a typed search looks through every
 * exercise until equipment or a place is picked.
 */
export const heldToKit = (needle: string, f: Filter): boolean => !needle || !!f.place || f.kit.length > 0;

/**
 * Whether an exercise uses something that was picked. Barbell finds the bench press as well as the
 * deadlift; whether there is a bench to do it on is for the places' own lists to say. Exercises that
 * need nothing show when "No equipment" is picked.
 */
export function usesAny(e: Exercise, kit: KitChoice[]): boolean {
  if (!kit.length) return true;
  const needs = needsOf(e);
  return needs.length ? needs.some((k) => kit.includes(k)) : kit.includes('none');
}

/** What a family of exercises is called, when no single name says it: a farmer's or rack carry is a loaded carry. */
const familyOf = (e: Exercise): string[] => (/\bcarry\b/i.test(e.name) || /\bcarry\b/i.test(builtInFor(e)?.name ?? '') ? ['Loaded carry', 'Loaded carries'] : []);

/** What was typed, found in the name first, then in its other names, kit and body parts. 0 is no match. */
function searchRank(e: Exercise, typed: string[]): number {
  if (!typed.length) return 1;
  const name = nameKey(e.name);
  const inAll = (text: string) => typed.every((w) => ` ${text}`.includes(` ${w}`));
  if (name === typed.join(' ')) return 4;
  if (inAll(name)) return name.startsWith(typed[0]) ? 3 : 2;
  const twin = builtInFor(e);
  // Typed in full, another name is as good as its own: "press-up" is the push-up.
  if (twin?.otherNames.some((n) => nameKey(n) === typed.join(' '))) return 4;
  // By what its family is called, ahead of a chance match in another name.
  const family = familyOf(e);
  if (family.length && inAll(nameKey(family.join(' ')))) return 2;
  const { main } = worksOf(e);
  const more = [e.name, ...(twin ? [twin.name, ...twin.otherNames] : []), ...family, ...needsOf(e).map(equipmentLabel), ...main.map(muscleLabel)];
  return inAll(nameKey(more.join(' '))) ? 1 : 0;
}

/**
 * The exercises that fit a search and a filter. Within one kind of choice any will do (traps or
 * lats); between kinds all must fit (traps, with kettlebells). With body parts picked, `main` are
 * those that work them most and `also` those that work them less.
 */
export function findExercises(list: Exercise[], q: string, f: Filter = NO_FILTER): { main: Exercise[]; also: Exercise[] } {
  const typed = nameKey(q).split(' ').filter(Boolean);
  const main: [number, Exercise][] = [];
  const also: [number, Exercise][] = [];
  for (const e of list) {
    if (!usesAny(e, f.kit)) continue;
    const group = movementOf(e);
    if (f.groups.length && !f.groups.includes(group)) continue;
    // A stretch does not train a body part, so it only shows when Mobility is asked for.
    if (f.muscles.length && group === 'mobility' && !f.groups.includes('mobility')) continue;
    const rank = searchRank(e, typed);
    if (!rank) continue;
    if (!f.muscles.length) main.push([rank, e]);
    else {
      const works = worksOf(e);
      if (works.main.some((m) => f.muscles.includes(m))) main.push([rank, e]);
      else if (works.also.some((m) => f.muscles.includes(m))) also.push([rank, e]);
    }
  }
  // Best match first; otherwise the list keeps its order, which is by name.
  const sorted = (found: [number, Exercise][]) => found.sort((a, b) => b[0] - a[0]).map(([, e]) => e);
  return { main: sorted(main), also: sorted(also) };
}
