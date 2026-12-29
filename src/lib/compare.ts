/**
 * This time against last time for one exercise, in a few numbers and a plain sentence ("1 more rep at the
 * same weight"). It says what changed and never judges it. Pure.
 */
import type { SetEntry } from '../db/schema';
import { formatSeconds, formatWeight, hasResult, liftedWeight, setVolume, type ExerciseSession } from '../db/queries';
import { bodyText, type ShownAs } from './bodyweight';
import { formatVolume } from './stats';

export interface Comparison {
  previous: ExerciseSession;
  latest: ExerciseSession;
  rows: { label: string; previous: string; latest: string }[];
  /** What changed, in a few words. */
  words: string;
}

/** Two sessions can only be compared when they were done the same way: both plain sets, both an EMOM, … */
const kindOf = (s: ExerciseSession): string => s.method?.kind ?? (s.straight ? 'ladder' : 'sets');

const total = (sets: SetEntry[], key: 'reps' | 'seconds' | 'metres'): number => sets.reduce((a, s) => a + (s[key] ?? 0), 0);

/** Every set in turn, or left/right where sides are logged apart: "8, 8, 7", "8/7, 8/8". */
function inTurn(sets: SetEntry[], text: (s: SetEntry) => string): string {
  const nos = [...new Set(sets.map((s) => s.setNo))];
  return nos.map((n) => sets.filter((s) => s.setNo === n).sort((a, b) => (a.side ?? '').localeCompare(b.side ?? '')).map(text).join('/')).join(', ');
}

/** The one weight every set was done at; undefined when they differ. None at all is 0. */
function oneWeight(sets: SetEntry[]): number | undefined {
  const all = new Set(sets.map((s) => liftedWeight(s) ?? 0));
  return all.size === 1 ? [...all][0] : undefined;
}

const round = (n: number): number => Math.round(n * 100) / 100;
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The latest session against the one before it. `sessions` are newest first; deloads are light on purpose, so left out. */
export function compareLatest(sessions: ExerciseSession[], measure: ShownAs): Comparison | undefined {
  const usable = sessions.filter((s) => !s.deload).map((s) => ({ ...s, sets: s.sets.filter(hasResult) })).filter((s) => s.sets.length);
  const latest = usable[0];
  const previous = latest && usable.slice(1).find((s) => kindOf(s) === kindOf(latest));
  if (!latest || !previous) return undefined;
  const key = measure === 'time' ? 'seconds' : measure === 'distance' ? 'metres' : 'reps';
  const both = [previous.sets, latest.sets] as const;
  const rows: Comparison['rows'] = [];
  const row = (label: string, of: (sets: SetEntry[]) => string) => rows.push({ label, previous: of(both[0]), latest: of(both[1]) });

  const weighted = both.some((sets) => sets.some((s) => s.weight));
  if (weighted) {
    const weight = (s: SetEntry) => (measure === 'bodyweight' ? bodyText(s.weight, s.count) : s.weight == null ? '–' : formatWeight(s.weight, s.count, s.weight2));
    row(measure === 'bodyweight' ? 'Added' : 'Weight', (sets) => [...new Set(sets.map(weight))].join(', '));
  }
  const amount = (n: number) => (key === 'seconds' ? formatSeconds(n) : key === 'metres' ? `${round(n)} m` : String(n));
  row({ reps: measure === 'rounds' ? 'Rounds' : 'Reps', seconds: 'Time', metres: 'Distance' }[key], (sets) => inTurn(sets, (s) => (s[key] == null ? '–' : amount(s[key]!))));
  if (both.some((sets) => sets.length > 1)) row({ reps: measure === 'rounds' ? 'Total rounds' : 'Total reps', seconds: 'Total time', metres: 'Total distance' }[key], (sets) => amount(total(sets, key)));
  const moved = both.map((sets) => sets.reduce((a, s) => a + setVolume(s), 0));
  if (measure === 'weight_reps' && moved.every((v) => v > 0)) rows.push({ label: 'Weight moved', previous: formatVolume(moved[0]), latest: formatVolume(moved[1]) });

  const by = round(total(latest.sets, key) - total(previous.sets, key));
  const n = Math.abs(by);
  const changed = !by
    ? ''
    : key === 'reps'
      ? `${n} ${by > 0 ? 'more' : 'fewer'} ${measure === 'rounds' ? 'round' : 'rep'}${n === 1 ? '' : 's'}`
      : key === 'seconds'
        ? `${n < 60 ? plural(n, 'second') : formatSeconds(n)} ${by > 0 ? 'longer' : 'shorter'}`
        : `${n} m ${by > 0 ? 'farther' : 'less'}`;

  const weights = both.map(oneWeight);
  let words: string;
  if (!weighted) words = changed || 'Same as the time before';
  else if (weights[0] == null || weights[1] == null) {
    // Weights that change from set to set: only what they add up to can be compared.
    const kg = Math.round(moved[1] - moved[0]);
    words = measure !== 'weight_reps' || !moved.every((v) => v > 0) ? changed || 'Same as the time before' : kg ? `${formatVolume(Math.abs(kg))} ${kg > 0 ? 'more' : 'less'} moved in all` : 'Same as the time before';
  } else {
    const kg = round(weights[1] - weights[0]);
    const same = { reps: measure === 'rounds' ? 'same rounds' : 'same reps', seconds: 'same time', metres: 'same distance' }[key];
    if (kg) words = `${Math.abs(kg)} kg ${kg > 0 ? 'heavier' : 'lighter'}, ${changed || same}`;
    else words = changed ? `${changed} at the same weight` : 'Same as the time before';
  }
  return { previous, latest, rows, words };
}
