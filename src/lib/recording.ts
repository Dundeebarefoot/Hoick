/**
 * Keeping a GPS route: saving it when it is finished, and noticing when its session has gone.
 * The recorder itself is `src/trackContext.tsx`.
 */
import { liveQuery } from 'dexie';
import { db, type Track } from '../db/schema';

/** A session's time is the time on the route, unless one was already entered. */
export async function fillMinutes(workoutId: string, seconds: number): Promise<void> {
  const w = await db.workouts.get(workoutId);
  if (w && w.minutes == null && seconds >= 30) await db.workouts.update(workoutId, { minutes: Math.max(1, Math.round(seconds / 60)) });
}

/**
 * Save a finished route, and only then `forget` the copy it was recorded into, so a failed save
 * loses nothing and can be tried again (it has the same id, so never twice). It counts for the day
 * its session does. A session that no longer exists keeps no route: gives back undefined.
 */
export async function keepRoute(track: Track, forget: () => void): Promise<Track | undefined> {
  const saved = await db.transaction('rw', db.tracks, db.workouts, async () => {
    const w = await db.workouts.get(track.workoutId);
    if (!w) return undefined;
    const dated = { ...track, date: w.date };
    await db.tracks.put(dated);
    await fillMinutes(w.id, track.seconds);
    return dated;
  });
  forget();
  return saved;
}

/**
 * Say when a session is deleted, however it happens (erasing everything, deleting it or its place,
 * restoring a backup without it), so a recording for it stops. Gives back a function that stops watching.
 */
export function whenSessionGone(workoutId: string, onGone: () => void): () => void {
  const watch = liveQuery(() => db.workouts.where('id').equals(workoutId).count()).subscribe({
    next: (n) => {
      if (!n) onGone();
    },
    // Not being able to look says nothing about the session: carry on recording.
    error: () => undefined,
  });
  return () => watch.unsubscribe();
}
