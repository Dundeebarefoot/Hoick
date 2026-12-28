/** Version 4: settings and starter timers get ids a shared sync database keeps apart for each person. */
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { AppDB } from './schema';
import { exportBackup, importBackup, type Backup } from './backup';

const timer = (id: string, order: number) => ({ id, name: id, order, spec: { mode: 'countdown', seconds: 60 } });
const exercise = { id: 'e1', name: 'Practice press', measure: 'reps', links: [], category: 'other', timerId: 'preset-emom-10' };
const rows = {
  settings: [{ key: 'body-weight', value: 70 }],
  timers: [timer('preset-emom-10', 0), timer('mine', 1)],
  exercises: [exercise, { ...exercise, id: 'e2', timerId: 'mine' }],
};

async function check(db: AppDB) {
  expect(await db.settings.toArray()).toEqual([{ key: '#body-weight', value: 70 }]);
  expect((await db.timers.orderBy('order').toArray()).map((t) => t.id)).toEqual(['#preset-emom-10', 'mine']);
  expect((await db.exercises.toArray()).map((e) => e.timerId)).toEqual(['#preset-emom-10', 'mine']);
}

describe('version 4', () => {
  it('upgrades a database from version 3', async () => {
    const old = new Dexie('v4-upgrade');
    old.version(3).stores({
      spaces: 'id, order', exercises: 'id, name, category', routines: 'id, spaceId, order', programmes: 'id, spaceId',
      workouts: 'id, date, spaceId, routineId, programmeId, status', sets: 'id, workoutId, exerciseId, date',
      notes: 'id, kind, order', settings: 'key', timers: 'id, order', passes: 'id, order', tracks: 'id, workoutId, date',
    });
    for (const [t, r] of Object.entries(rows)) await old.table(t).bulkAdd(r);
    old.close();
    const db = new AppDB('v4-upgrade');
    await check(db);
    expect(db.verno).toBe(5);
  });

  it('brings an older backup up to date, and a second restore changes nothing', async () => {
    const db = new AppDB('v4-backup');
    const file = { app: 'training-log', version: 2, exportedAt: '', data: rows } as unknown as Backup;
    await importBackup(db, file, 'replace');
    await check(db);
    await importBackup(db, await exportBackup(db), 'merge');
    await check(db);
  });

  it('gives a new database starter timers with the same ids', async () => {
    const db = new AppDB('v4-new');
    expect((await db.timers.toArray()).every((t) => t.id.startsWith('#preset-'))).toBe(true);
  });
});
