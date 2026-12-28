/**
 * Deload weeks: planned easier weeks in a programme. Coaches asked in a 2023 study agreed that the
 * amount of work should drop, by fewer sets or reps, and nearly all that the weight could stay the
 * same (https://pmc.ncbi.nlm.nih.gov/articles/PMC10511399/). So: half the sets, and the usual
 * weight unless a lighter one is chosen. "Half" is this app's choice: the study settled on no number. Pure.
 */
import type { ExerciseMethod, Programme, RoutineItem, TimerPreset } from '../db/schema';
import { timerMethod } from './method';

/** What of the usual weight can be offered, in per cent. */
export const DELOAD_LOADS = [100, 90, 80] as const;

export const isDeload = (p: Pick<Programme, 'deloadWeeks'>, week: number | undefined): boolean => week != null && !!p.deloadWeeks?.includes(week);

/** The share of the usual weight a session in this week offers; undefined in an ordinary week. */
export const deloadFor = (p: Pick<Programme, 'deloadWeeks' | 'deloadLoad'>, week: number | undefined): number | undefined =>
  isDeload(p, week) ? (p.deloadLoad ?? 100) : undefined;

const half = (n: number) => Math.max(1, Math.ceil(n / 2));

/** Half the rounds, or half the time to the next half minute. */
const lightMethod = (m: ExerciseMethod): ExerciseMethod =>
  m.kind === 'amrap' ? { ...m, seconds: Math.max(30, Math.ceil(m.seconds / 60) * 30) } : { ...m, rounds: half(m.rounds) };

/** The format an exercise's attached timer gives it when logging set by set (`timerMethod`): half of it in a deload. */
export function attachedFormat(item: RoutineItem, preset: Pick<TimerPreset, 'spec'> | undefined, inGroup: boolean, deload: boolean): ExerciseMethod | undefined {
  const m = timerMethod(item, preset, inGroup);
  return m && deload ? lightMethod(m) : m;
}

/**
 * An exercise at half its work, rounded up: half the sets, rounds or time. A ladder with rests
 * keeps its rungs, each with half the reps. One set stays one set.
 */
export function lightItem(item: RoutineItem): RoutineItem {
  const m = item.method;
  if (m?.kind === 'amrap') return { ...item, method: lightMethod(m) };
  if (m) return { ...item, method: lightMethod(m), ...(item.sets ? { sets: half(item.sets) } : {}) };
  if (item.repsBySet?.length) return { ...item, repsBySet: item.repsBySet.map(half) };
  return item.sets ? { ...item, sets: half(item.sets) } : item;
}

/**
 * The weight to offer: a share of the usual one, to the nearest 2.5 kg (or 1 kg under 20 kg),
 * never more than usual. A band's help (below 0) is left as it is.
 */
export function lightWeight(weight: number, percent: number): number {
  if (percent >= 100 || weight <= 0) return weight;
  const step = weight < 20 ? 1 : 2.5;
  return Math.min(weight, Math.round((weight * percent) / 100 / step) * step);
}
