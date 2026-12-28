/** Version 5: the week there was becomes a programme, so Plan can switch between programmes. */
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { AppDB } from './schema';
import { exportBackup, importBackup, type Backup } from './backup';
import { MY_WEEK } from './weekAsProgramme';

const routine = (id: string, days?: number[]) => ({ id, spaceId: 's', name: id, logStyle: 'sets', activity: 'strength', items: [], order: 0, ...(days && { days }) });
const rows = {
  spaces: [{ id: 's', name: 'Hall', icon: 'court', color: '#3456d1', order: 0 }],
  routines: [routine('push', [0, 3]), routine('spare')],
  programmes: [{ id: 'block', spaceId: 's', name: 'Block', startDate: '2026-12-01', weeks: 4, slots: [], active: false }],
};

async function check(db: AppDB) {
  expect(await db.programmes.get(MY_WEEK)).toMatchObject({ name: 'My week', repeats: true, active: true, spaceId: 's' });
  expect(await db.programmes.count()).toBe(2);
  expect(await db.routines.get('push')).toMatchObject({ programmeId: MY_WEEK, days: [0, 3] });
  expect((await db.routines.get('spare'))?.programmeId).toBeUndefined();
}

describe('version 5', () => {
  it('upgrades a database from version 4', async () => {
    const old = new Dexie('v5-upgrade');
    old.version(4).stores({
      spaces: 'id, order', exercises: 'id, name, category', routines: 'id, spaceId, order', programmes: 'id, spaceId',
      workouts: 'id, date, spaceId, routineId, programmeId, status', sets: 'id, workoutId, exerciseId, date',
      notes: 'id, kind, order', settings: 'key', timers: 'id, order', passes: 'id, order', tracks: 'id, workoutId, date',
    });
    for (const [t, r] of Object.entries(rows)) await old.table(t).bulkAdd(r);
    old.close();
    await check(new AppDB('v5-upgrade'));
  });

  it('does the same for an older backup, once', async () => {
    const db = new AppDB('v5-backup');
    await importBackup(db, { app: 'training-log', version: 2, exportedAt: '', data: rows } as unknown as Backup, 'replace');
    await check(db);
    await importBackup(db, await exportBackup(db), 'merge');
    await check(db);
  });

  it('makes no programme when nothing is on the week', async () => {
    const db = new AppDB('v5-empty');
    await importBackup(db, { app: 'training-log', version: 2, exportedAt: '', data: { ...rows, routines: [routine('spare')] } } as unknown as Backup, 'replace');
    expect(await db.programmes.count()).toBe(1);
  });
});
