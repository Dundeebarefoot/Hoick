import type { Table } from 'dexie';
import { isoDate } from '../lib/dates';
import type { Programme, Routine } from './schema';

/** The same for everybody, so it starts with "#" (`privateIds.ts`): two of your devices upgrading apart make one programme, not two. */
export const MY_WEEK = '#my-week';

/**
 * Version 5, and older backups: the routines on the week go into a programme called "My week", in
 * use, with every day as it was. Nothing happens when a repeating programme already exists or
 * no routine is on a day.
 */
export async function weekAsProgramme(routines: Table<Routine, string>, programmes: Table<Programme, string>): Promise<void> {
  if ((await programmes.toArray()).some((p) => p.repeats)) return;
  const onWeek = (await routines.toArray()).filter((r) => r.days?.length || r.daysB?.length);
  if (!onWeek.length) return;
  await programmes.put({ id: MY_WEEK, spaceId: onWeek[0].spaceId, name: 'My week', repeats: true, startDate: isoDate(), dated: false, weeks: 1, slots: [], active: true });
  await routines.bulkPut(onWeek.map((r) => ({ ...r, programmeId: MY_WEEK })));
}
