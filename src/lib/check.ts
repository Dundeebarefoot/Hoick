/**
 * The one question about the body at the end of a session: "How is your back?". It is a choice in
 * Settings, off for a new person. Someone who answered it before it was a choice keeps it.
 */
import type { Workout } from '../db/schema';

export const CHECK_KEY = '#checkArea';

export const CHECK_AREAS = ['back', 'neck', 'shoulder', 'hip', 'knee'] as const;
export type CheckArea = (typeof CHECK_AREAS)[number];

const isArea = (v: unknown): v is CheckArea => CHECK_AREAS.includes(v as CheckArea);

/** What to ask about: the choice saved ('off' for nothing), else the back if it was ever answered. */
export function checkArea(saved: unknown, workouts: Pick<Workout, 'backResponse'>[]): CheckArea | undefined {
  if (isArea(saved)) return saved;
  return saved === undefined && workouts.some((w) => w.backResponse) ? 'back' : undefined;
}

/** What to ask about in one session: what it was already answered for, else the choice. */
export const checkFor = (w: Pick<Workout, 'backResponse' | 'checkArea'> | undefined, chosen: CheckArea | undefined): CheckArea | undefined =>
  w?.backResponse ? (w.checkArea ?? 'back') : chosen;

/** "knee: Sore", or nothing when it was not answered. */
export const checkLine = (w: Pick<Workout, 'backResponse' | 'checkArea'>): string => (w.backResponse ? `${w.checkArea ?? 'back'}: ${w.backResponse}` : '');
