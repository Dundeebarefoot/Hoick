/**
 * Ids that are the same for everybody. A setting is kept under its name ("body-weight") and the
 * starter timers have fixed ids, so in a sync database shared by several people, two of them would
 * claim the same row. Dexie Cloud keeps ids that start with "#" apart for each person
 * (https://dexie.org/docs/cloud/consistency), so all of these start with one.
 *
 * Devices and backups from before 27 December 2026 have them without the "#". Pure: used by the
 * database upgrade and by restoring a backup.
 */
import type { Exercise, Setting, TimerPreset } from './schema';

const isStarter = (id: string) => id.startsWith('preset-');

export const privateSetting = (s: { key: string; value?: unknown }): Setting => ({
  ...s,
  key: s.key.startsWith('#') ? (s.key as Setting['key']) : `#${s.key}`,
  value: s.value,
});
export const privateTimer = (t: TimerPreset): TimerPreset => (isStarter(t.id) ? { ...t, id: `#${t.id}` } : t);
/** An exercise with a starter timer attached points at its new id. */
export const privateTimerLink = (e: Exercise): Exercise => (e.timerId && isStarter(e.timerId) ? { ...e, timerId: `#${e.timerId}` } : e);
