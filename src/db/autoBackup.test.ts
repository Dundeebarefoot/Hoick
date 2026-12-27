import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppDB, type Workout } from './schema';
import { autoDb, autoState, forgetAutoBackups, getCopy, runAutoBackup, setAutoOn } from './autoBackup';

let n = 0;
let db: AppDB;
const session = (id: string): Workout =>
  ({ id, spaceId: 's', date: '2027-01-14', title: 'A', status: 'done', logStyle: 'sets', items: [] }) as unknown as Workout;
const sessionsIn = async (kind: 'latest' | 'monthly') => (await getCopy(kind))?.data.workouts.length;

beforeEach(async () => {
  db = new AppDB(`auto-backup-test-${++n}`);
  await autoDb.copies.clear();
  await autoDb.prefs.clear();
});

describe('runAutoBackup', () => {
  it('is on from the start and keeps both copies', async () => {
    await db.workouts.add(session('1'));
    await runAutoBackup(db, '2027-01-14');
    expect((await autoState()).copies.map((c) => c.id).sort()).toEqual(['latest', 'monthly']);
  });

  it('replaces the latest after a session, and the monthly only in a new month', async () => {
    await db.workouts.add(session('1'));
    await runAutoBackup(db, '2027-01-14');
    await db.workouts.add(session('2'));
    await runAutoBackup(db, '2027-01-14');
    expect([await sessionsIn('latest'), await sessionsIn('monthly')]).toEqual([2, 1]);
    await runAutoBackup(db, '2027-02-01');
    expect([await sessionsIn('latest'), await sessionsIn('monthly')]).toEqual([2, 2]);
  });

  it('never writes over a backup with an empty app', async () => {
    await db.workouts.add(session('1'));
    await runAutoBackup(db, '2027-01-14');
    await db.workouts.clear();
    await runAutoBackup(db, '2027-02-01');
    expect([await sessionsIn('latest'), await sessionsIn('monthly')]).toEqual([1, 1]);
  });

  it('does nothing when switched off, and forgets when asked', async () => {
    await db.workouts.add(session('1'));
    await setAutoOn(false);
    await runAutoBackup(db, '2027-01-14');
    expect((await autoState()).copies).toEqual([]);
    await setAutoOn(true);
    await runAutoBackup(db, '2027-01-14');
    await forgetAutoBackups();
    expect((await autoState()).copies).toEqual([]);
  });
});
