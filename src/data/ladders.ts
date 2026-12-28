/**
 * Body weight exercises from easier to harder, so that a swap can offer the next step either way
 * (`src/lib/swap.ts`). Each ladder is a list of rungs, easiest first; exercises on the same rung,
 * separated by semicolons, are about as hard as each other. Names are those in `exercises.ts`.
 *
 * Weighted exercises are not here: the weight decides how hard those are.
 *
 * The order is the usual one in body weight training, and a judgement: people differ, and an
 * incline push-up depends on the height of the incline. An exercise is on one ladder only.
 */
export const LADDERS: string[][] = [
  // Push-ups
  [
    'Wall push-up',
    'Incline push-up; Knee push-up; Bench push-up',
    'Push-up; Hand-release push-up; Wide push-up; Parallel bar push-up; Tempo push-up',
    'Diamond push-up; Decline push-up; Ring push-up',
    'Archer push-up; Pseudo planche push-up; Archer ring push-up',
    'One-arm push-up',
  ],
  // Overhead
  ['Pike push-up', 'Elevated pike push-up', 'Handstand push-up'],
  // Dips
  ['Bench dip', 'Band-assisted dip; Assisted dip machine; Negative dip', 'Dip; Chest dip; Triceps dip', 'Ring dip', 'Bulgarian ring dip'],
  // Pull-ups
  [
    'Band-assisted pull-up; Assisted pull-up machine; Negative pull-up; Band-assisted chin-up',
    'Pull-up; Chin-up; Neutral-grip pull-up; Ring pull-up; Ring chin-up',
    'Wide-grip pull-up; Chest-to-bar pull-up; L-sit pull-up',
    'Archer pull-up; Typewriter pull-up',
    'One-arm pull-up',
  ],
  // Rows
  ['Doorway row; Towel row', 'Ring row; Bar inverted row; Dip bar inverted row; Table row', 'Feet-elevated ring row', 'Single-arm ring row', 'Front lever row'],
  // Squats, on to one leg
  [
    'Assisted squat',
    'Bodyweight box squat; Suspension squat',
    'Bodyweight squat; Paused bodyweight squat; Prisoner squat',
    'Bodyweight split squat; Bodyweight lunge; Bodyweight reverse lunge; Step-up; Bench step-up',
    'Bodyweight Bulgarian split squat; Step-down; Box step-down',
    'Assisted pistol squat; Suspension pistol squat; Skater squat',
    'Pistol squat; Shrimp squat',
  ],
  ['Wall sit', 'Single-leg wall sit'],
  // Hips and hamstrings
  ['Glute bridge; Frog pump', 'Glute bridge march; Bodyweight hip thrust', 'Single-leg glute bridge', 'Single-leg hip thrust'],
  ['Hamstring bridge; Hamstring walkout', 'Swiss ball hamstring curl; Slider hamstring curl; Suspension hamstring curl', 'Single-leg Swiss ball hamstring curl; Band-assisted Nordic curl', 'Nordic curl'],
  // Calves
  ['Calf raise', 'Single-leg calf raise; Deficit calf raise'],
  // Core
  ['Plank; High plank', 'Long-lever plank'],
  ['Side plank', 'Side plank with leg raise', 'Copenhagen plank'],
  ['Crunch', 'Sit-up; Butterfly sit-up', 'Tuck-up', 'V-up'],
  ['Reverse crunch', 'Lying leg raise; Bench leg raise', 'Dragon flag'],
  ['Hanging knee raise; Captain’s chair knee raise', 'Hanging leg raise; Captain’s chair leg raise', 'Toes-to-bar'],
  // Holds on the bar
  ['Dead hang', 'One-arm hang'],
  ['Tuck front lever', 'Front lever'],
];
