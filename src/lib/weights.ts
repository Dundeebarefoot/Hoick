// The kettlebells and dumbbells a place has, and exercises that hold one in each hand.
import type { Exercise, RoutineItem } from '../db/schema';
import { loadCount } from '../db/queries';
import { usesBodyWeight } from './bodyweight';
import { builtInFor } from './library';

/** One size, and how many of it there are: a pair of 16 kg is { kg: 16, count: 2 }. */
export interface OwnedWeight {
  kg: number;
  count: number;
}

/** The kinds of weight worth listing size by size. */
export const LISTED_KIT = ['kettlebell', 'dumbbell'] as const;
export type ListedKit = (typeof LISTED_KIT)[number];
export type OwnedWeights = Partial<Record<ListedKit, OwnedWeight[]>>;

/** The sizes offered to tap. Any other can be typed. */
export const COMMON_SIZES: Record<ListedKit, readonly number[]> = {
  kettlebell: [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48],
  dumbbell: [2, 4, 5, 6, 8, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30],
};

/** Change how many of one size there are, keeping the list lightest first. None takes it out. */
export function withCount(list: readonly OwnedWeight[], kg: number, count: number): OwnedWeight[] {
  const others = list.filter((w) => w.kg !== kg);
  return (count > 0 ? [...others, { kg, count }] : others).sort((a, b) => a.kg - b.kg);
}

/** A tap on a size: one, then a pair, then none. */
export const nextCount = (count: number): number => (count >= 2 ? 0 : count + 1);

/** "12, 16 × 2, 20 kg". */
export const ownedText = (list: readonly OwnedWeight[]): string =>
  list.length ? `${list.map((w) => (w.count > 1 ? `${w.kg} × ${w.count}` : w.kg)).join(', ')} kg` : '';

/** The weights a place has for an exercise. Undefined when none are listed, and then any weight will do. */
export function ownedFor(needs: readonly string[], owned: OwnedWeights | undefined): OwnedWeight[] | undefined {
  const kit = LISTED_KIT.find((k) => needs.includes(k));
  const list = kit && owned?.[kit];
  return list?.length ? list : undefined;
}

/**
 * The sizes − and + go through.
 * - `pair`: the same size in each hand, so only sizes there are two of (or all, when there is no pair);
 * - `other`: the size in the other hand, which a single one cannot be in both.
 */
export function sizesFor(owned: readonly OwnedWeight[], { pair, other }: { pair?: boolean; other?: number } = {}): number[] {
  const pairs = owned.filter((w) => w.count >= 2);
  const usable = pair && pairs.length ? pairs : owned.filter((w) => w.kg !== other || w.count >= 2);
  return usable.map((w) => w.kg);
}

/** The next size up or down from a weight. At the end of the list it stays where it is. */
export function stepSize(sizes: readonly number[], from: number, up: boolean): number {
  const next = up ? sizes.find((kg) => kg > from) : [...sizes].reverse().find((kg) => kg < from);
  return next ?? from;
}

const PAIR_NAME = /\bdouble (kettlebell|dumbbell|kb|db|rack|front|clean)|see-?saw press|kettlebell farmer/i;

/**
 * An exercise with a weight in each hand: its plan says so ("2 × 16 kg"), or its name does. Its
 * weight is for one hand, and the two hands can differ.
 */
export function isPair(exercise: Pick<Exercise, 'name' | 'measure' | 'bodyweight'> & { libraryId?: string }, item?: Pick<RoutineItem, 'load'>): boolean {
  if (usesBodyWeight(exercise)) return false;
  const count = loadCount(item?.load);
  if (count) return count === 2;
  const twin = builtInFor(exercise);
  return [exercise.name, ...(twin ? [twin.name, ...twin.otherNames] : [])].some((name) => PAIR_NAME.test(name));
}
