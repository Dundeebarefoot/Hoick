import type { ActivityKey } from '../lib/activities';

/**
 * Classic routines that come with the app. Like the exercises, they are part of the package: "Add"
 * puts a copy in one of your spaces, which is then yours to change.
 *
 * They are plain descriptions of long-standing ways to train, in the app's own words. A well-known
 * programme goes by its own name (the owner, 28 December 2026) and says whose it is; its exercises, sets and
 * reps follow what its author published. `exercise` is a name from `src/data/exercises.ts`.
 */
export interface ClassicItem {
  exercise: string;
  sets: number;
  reps?: string;
  /** Rest between sets, in seconds. */
  rest?: number;
  /** Exercises next to each other with the same letter are done in turn, as a superset or circuit. */
  pair?: string;
}

export interface Classic {
  key: string;
  name: string;
  /** What you need and how often, in a few words. */
  sub: string;
  /** How to use it, in a sentence or two. It goes with each routine as its description. */
  how: string;
  activity: ActivityKey;
  /** What it is mostly done with: the chips above the presets. */
  style: ClassicStyle;
  /** `days` are the weekdays it starts on (0 = Monday); with `daysB`, Week A and Week B differ. All can be moved. */
  sessions: { name: string; items: ClassicItem[]; days?: number[]; daysB?: number[] }[];
}

export const CLASSIC_STYLES = ['Barbell', 'Body weight', 'Core and stretch', 'Dumbbells', 'Full gym', 'Kettlebell'] as const;
export type ClassicStyle = (typeof CLASSIC_STYLES)[number];

/** Two sessions taken in turn, three days a week: A B A one week, B A B the next. */
const inTurn = (a: { name: string; items: ClassicItem[] }, b: { name: string; items: ClassicItem[] }): Classic['sessions'] => [
  { ...a, days: [0, 4], daysB: [2] },
  { ...b, days: [2], daysB: [0, 4] },
];

/** An exercise with its sets, reps and rest in seconds. */
const x = (exercise: string, sets: number, reps: string, rest?: number): ClassicItem => ({ exercise, sets, reps, rest });

/** Exercises done in turn: one set of each, then the rest. */
const pair = (letter: string, ...items: ClassicItem[]): ClassicItem[] => items.map((i) => ({ ...i, pair: letter }));

export const CLASSICS: Classic[] = [
  {
    key: 'starting-strength',
    name: 'Starting Strength',
    sub: 'Barbell · 3 days a week',
    how: 'Mark Rippetoe’s beginner programme. Take A and B in turn. Add a little weight every session. Once the deadlift stops going up each time, do power cleans, 5 sets of 3, in its place on every other day.',
    activity: 'strength',
    style: 'Barbell',
    sessions: inTurn(
      { name: 'Starting Strength A', items: [x('Back squat', 3, '5', 180), x('Overhead press', 3, '5', 180), x('Deadlift', 1, '5')] },
      { name: 'Starting Strength B', items: [x('Back squat', 3, '5', 180), x('Bench press', 3, '5', 180), x('Deadlift', 1, '5')] },
    ),
  },
  {
    key: 'stronglifts',
    name: 'StrongLifts 5×5',
    sub: 'Barbell · 3 days a week',
    how: 'Mehdi Hadim’s five sets of five. Take A and B in turn. Keep the same weight for all five sets, and add a little next time.',
    activity: 'strength',
    style: 'Barbell',
    sessions: inTurn(
      { name: '5 × 5 A', items: [x('Back squat', 5, '5', 180), x('Bench press', 5, '5', 180), x('Barbell row', 5, '5', 180)] },
      { name: '5 × 5 B', items: [x('Back squat', 5, '5', 180), x('Overhead press', 5, '5', 180), x('Deadlift', 1, '5')] },
    ),
  },
  {
    key: 'basic-beginner',
    name: 'Basic Beginner Routine',
    sub: 'Barbell and pull-up bar · 3 days a week',
    how: 'From r/Fitness. Take A and B in turn. On the last set of each, do as many as you can with one or two left in you, then add a little next time.',
    activity: 'strength',
    style: 'Barbell',
    sessions: inTurn(
      { name: 'Beginner A', items: [x('Barbell row', 3, '5+', 150), x('Bench press', 3, '5+', 150), x('Back squat', 3, '5+', 180)] },
      { name: 'Beginner B', items: [x('Chin-up', 3, '5+', 150), x('Overhead press', 3, '5+', 150), x('Deadlift', 3, '5+', 180)] },
    ),
  },
  {
    key: 'greyskull',
    name: 'Greyskull LP (Phrak’s)',
    sub: 'Barbell and pull-up bar · 3 days a week',
    how: 'A version of John Sheaffer’s Greyskull LP. Take A and B in turn. The last set of each is as many good reps as you can.',
    activity: 'strength',
    style: 'Barbell',
    sessions: inTurn(
      { name: 'Greyskull A', items: [x('Overhead press', 3, '5+', 150), x('Chin-up', 3, '5+', 150), x('Back squat', 3, '5+', 180)] },
      { name: 'Greyskull B', items: [x('Bench press', 3, '5+', 150), x('Barbell row', 3, '5+', 150), x('Deadlift', 1, '5+')] },
    ),
  },
  {
    key: 'gzclp',
    name: 'GZCLP',
    sub: 'Full gym · 4 days a week',
    how: 'Cody Lefever’s beginner programme: one heavy lift, one lighter, one for reps. Add weight each time. It was written for three days a week, taking the four in turn, so spread the days out if you need more rest.',
    activity: 'strength',
    style: 'Full gym',
    sessions: [
      { name: 'GZCLP 1: squat', days: [0], items: [x('Back squat', 5, '3', 180), x('Bench press', 3, '10', 120), x('Lat pulldown', 3, '15', 75)] },
      { name: 'GZCLP 2: press', days: [1], items: [x('Overhead press', 5, '3', 180), x('Deadlift', 3, '10', 120), x('Dumbbell row', 3, '15', 75)] },
      { name: 'GZCLP 3: bench', days: [3], items: [x('Bench press', 5, '3', 180), x('Back squat', 3, '10', 120), x('Lat pulldown', 3, '15', 75)] },
      { name: 'GZCLP 4: deadlift', days: [4], items: [x('Deadlift', 5, '3', 180), x('Overhead press', 3, '10', 120), x('Dumbbell row', 3, '15', 75)] },
    ],
  },
  {
    key: 'upper-lower',
    name: 'Upper and lower',
    sub: 'Full gym · 4 days a week',
    how: 'Each session twice a week. Add weight once you reach the top of the reps in every set.',
    activity: 'strength',
    style: 'Full gym',
    sessions: [
      {
        name: 'Upper', days: [0, 3],
        items: [x('Bench press', 4, '6–8', 150), x('Barbell row', 4, '6–8', 150), x('Seated dumbbell shoulder press', 3, '8–12', 90), x('Lat pulldown', 3, '8–12', 90), x('Dumbbell curl', 3, '10–15', 60), x('Triceps pushdown', 3, '10–15', 60)],
      },
      {
        name: 'Lower', days: [1, 4],
        items: [x('Back squat', 4, '6–8', 180), x('Romanian deadlift', 3, '8–10', 150), x('Leg press', 3, '10–12', 120), x('Seated leg curl', 3, '10–15', 90), x('Standing calf raise machine', 4, '10–15', 60)],
      },
    ],
  },
  {
    key: 'push-pull-legs',
    name: 'Push, pull, legs',
    sub: 'Full gym · 3 or 6 days a week',
    how: 'One round a week, or two if you recover well. Add weight once you reach the top of the reps in every set.',
    activity: 'strength',
    style: 'Full gym',
    sessions: [
      {
        name: 'Push', days: [0],
        items: [x('Bench press', 4, '6–8', 150), x('Overhead press', 3, '8–10', 120), x('Incline dumbbell press', 3, '8–12', 90), x('Dumbbell lateral raise', 3, '12–15', 60), x('Triceps pushdown', 3, '10–15', 60)],
      },
      {
        name: 'Pull', days: [2],
        items: [x('Pull-up', 4, '5–10', 150), x('Barbell row', 3, '8–10', 120), x('Seated cable row', 3, '10–12', 90), x('Face pull', 3, '12–15', 60), x('Dumbbell curl', 3, '10–12', 60)],
      },
      {
        name: 'Legs', days: [4],
        items: [x('Back squat', 4, '6–8', 180), x('Romanian deadlift', 3, '8–10', 150), x('Leg extension', 3, '10–15', 90), x('Seated leg curl', 3, '10–15', 90), x('Standing calf raise machine', 4, '10–15', 60)],
      },
    ],
  },
  {
    key: 'machines',
    name: 'Machines, whole body',
    sub: 'Gym machines · 2 or 3 days a week',
    how: 'A simple way into the gym. Stop each set with a rep or two left in you.',
    activity: 'strength',
    style: 'Full gym',
    sessions: [
      {
        name: 'Machines', days: [0, 3],
        items: [x('Leg press', 3, '10–12', 90), x('Machine chest press', 3, '10–12', 90), x('Lat pulldown', 3, '10–12', 90), x('Seated leg curl', 3, '10–12', 90), x('Machine shoulder press', 3, '10–12', 90), x('Seated cable row', 3, '10–12', 90)],
      },
    ],
  },
  {
    key: 'dumbbells',
    name: 'Dumbbells, whole body',
    sub: 'Dumbbells and a bench · 3 days a week',
    how: 'Take A and B in turn. Move to heavier dumbbells once you reach the top of the reps in every set.',
    activity: 'strength',
    style: 'Dumbbells',
    sessions: [
      {
        name: 'Dumbbells A', days: [0, 4], daysB: [2],
        items: [x('Dumbbell goblet squat', 3, '8–12', 90), x('Dumbbell bench press', 3, '8–12', 90), x('Dumbbell row', 3, '8–12', 60), x('Dumbbell lateral raise', 3, '12–15', 60), x('Dumbbell curl', 2, '10–15', 60)],
      },
      {
        name: 'Dumbbells B', days: [2], daysB: [0, 4],
        items: [x('Dumbbell Romanian deadlift', 3, '8–12', 90), x('Dumbbell shoulder press', 3, '8–12', 90), x('Dumbbell reverse lunge', 3, '8–12', 60), x('Dumbbell pullover', 3, '10–12', 60), x('Dumbbell overhead triceps extension', 2, '10–15', 60)],
      },
    ],
  },
  {
    key: 'swings-and-get-ups',
    name: 'Swings and get-ups',
    sub: 'One kettlebell · most days',
    how: 'Ten sets of ten swings, then five get-ups on each side, slowly. Rest until you could talk easily.',
    activity: 'kettlebell',
    style: 'Kettlebell',
    sessions: [{ name: 'Swings and get-ups', days: [0, 1, 2, 3, 4], items: [x('Kettlebell swing', 10, '10', 45), x('Turkish get-up', 5, '1', 60)] }],
  },
  {
    key: 'kettlebell-strength',
    name: 'Kettlebell, whole body',
    sub: 'One kettlebell · 3 days a week',
    how: 'Take A and B in turn. When it gets easy, add a set before you add weight.',
    activity: 'kettlebell',
    style: 'Kettlebell',
    sessions: [
      {
        name: 'Kettlebell A', days: [0, 4], daysB: [2],
        items: [x('Kettlebell clean and press', 4, '5', 90), x('Goblet squat', 4, '8', 90), x('Kettlebell swing', 5, '15', 60), x('Suitcase carry', 3, '30 m', 60)],
      },
      {
        name: 'Kettlebell B', days: [2], daysB: [0, 4],
        items: [x('Kettlebell row', 4, '8', 60), x('Single-leg kettlebell deadlift', 3, '8', 60), x('Kettlebell push press', 3, '6', 90), x('Kettlebell windmill', 3, '5', 60)],
      },
    ],
  },
  {
    key: 'body-weight',
    name: 'Body weight basics',
    sub: 'A pull-up bar · 3 days a week',
    how: 'Swap any of these for an easier or harder kind. Add reps first, then a harder kind.',
    activity: 'bodyweight',
    style: 'Body weight',
    sessions: [
      {
        name: 'Body weight basics', days: [0, 2, 4],
        items: [x('Pull-up', 3, '3–8', 120), x('Push-up', 3, '8–20', 90), x('Bodyweight squat', 3, '15–25', 60), x('Bodyweight reverse lunge', 3, '10', 60), x('Glute bridge', 3, '15', 60), x('Plank', 3, '30–60 s', 60)],
      },
    ],
  },
  {
    key: 'recommended-routine',
    name: 'Recommended Routine',
    sub: 'Pull-up bar, dip bars, bands · 3 days a week',
    how: 'From r/bodyweightfitness. One set of each in a pair, then rest. Once every set reaches 8 reps, swap that exercise for a harder kind and start again at 5. If 5 is too many, swap for an easier one.',
    activity: 'bodyweight',
    style: 'Body weight',
    sessions: [
      {
        name: 'Recommended Routine',
        days: [0, 2, 4],
        items: [
          ...pair('a', x('Pull-up', 3, '5–8', 90), x('Bodyweight split squat', 3, '5–8', 90)),
          ...pair('b', x('Dip', 3, '5–8', 90), x('Single-leg bodyweight deadlift', 3, '5–8', 90)),
          ...pair('c', x('Dip bar inverted row', 3, '5–8', 90), x('Push-up', 3, '5–8', 90)),
          ...pair('d', x('Plank', 3, '30 s', 60), x('Band Pallof press', 3, '8–12', 60), x('Arch hold', 3, '20 s', 60)),
        ],
      },
    ],
  },
  {
    key: 'core',
    name: 'Core in ten minutes',
    sub: 'No equipment · any day',
    how: 'Slow and steady, with short rests.',
    activity: 'core',
    style: 'Core and stretch',
    sessions: [{ name: 'Core', days: [0, 2, 4], items: [x('Dead bug', 3, '10', 30), x('Side plank', 3, '30 s', 30), x('Bird dog', 3, '8', 30), x('Hollow hold', 3, '20 s', 30)] }],
  },
  {
    key: 'stretch',
    name: 'Whole-body stretch',
    sub: 'No equipment · any day',
    how: 'Ease into each one and breathe; it should never hurt.',
    activity: 'mobility',
    style: 'Core and stretch',
    sessions: [
      {
        name: 'Whole-body stretch', days: [6],
        items: [x('Cat-cow', 1, '10'), x('Open book', 1, '8'), x('Kneeling hip flexor stretch', 2, '30 s'), x('Figure-four stretch', 2, '30 s'), x('Standing hamstring stretch', 2, '30 s'), x('Deep squat hold', 2, '30 s'), x('Doorway chest stretch', 2, '30 s')],
      },
    ],
  },
];
