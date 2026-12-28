import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppDB, type Workout } from './schema';
import { allowFolderAgain, autoDb, autoState, eraseEverything, getCopy, runAutoBackup, setAutoOn, signOutAndForget, startFolder, type Folder } from './autoBackup';
import { restorePointDb } from './backup';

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
    await restorePointDb.points.put({ id: 'last', savedAt: '', backup: (await getCopy('latest'))! });
    await expect(signOutAndForget(() => Promise.reject(new Error('Not synced yet')))).rejects.toThrow();
    expect((await autoState()).copies).toHaveLength(2);
    await signOutAndForget(() => Promise.resolve());
    expect((await autoState()).copies).toEqual([]);
    expect(await restorePointDb.points.count()).toBe(0);
  });
});

/** A folder kept in memory, whose writes can be made to fail part-way. */
function fakeFolder() {
  const files = new Map<string, string>();
  const state = { cut: undefined as string | undefined, access: 'granted' as PermissionState };
  const handle = {
    name: 'Backups',
    queryPermission: async () => state.access,
    requestPermission: async () => (state.access = 'granted'),
    isSameEntry: async (o: unknown) => o === handle,
    removeEntry: async (name: string) => void files.delete(name),
    getFileHandle: async (name: string, o?: { create?: boolean }) => {
      if (!files.has(name)) {
        if (!o?.create) throw new DOMException('Not there', 'NotFoundError');
        files.set(name, '');
      }
      return {
        getFile: async () => ({ text: async () => files.get(name)! }),
        createWritable: async () => ({
          write: async (text: string) => {
            files.set(name, state.cut === name ? text.slice(0, 20) : text);
            if (state.cut === name) throw new Error('Interrupted');
          },
          close: async () => undefined,
        }),
      };
    },
  };
  const sessions = (name: string) => JSON.parse(files.get(name)!).data.workouts.length as number;
  return { files, state, handle: handle as unknown as Folder, sessions };
}
const LATEST = 'hoick-backup-latest.json';
const MONTHLY = 'hoick-backup-monthly.json';
const SPARE = 'hoick-backup-latest-new.json';
const space = { id: 's', name: 'Home', color: '#000', icon: 'home' as const, order: 0 };

describe('the folder', () => {
  // A real folder handle can be kept in IndexedDB. The made-up one can't be copied, so it is passed through.
  const real = globalThis.structuredClone;
  beforeEach(() => {
    vi.stubGlobal('structuredClone', (v: unknown) => {
      const { handle, ...rest } = (v ?? {}) as { handle?: unknown };
      return handle ? { ...real(rest), handle } : real(v);
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is never overwritten by a log with no sessions, even one with a space', async () => {
    const f = fakeFolder();
    await db.workouts.add(session('1'));
    await startFolder(db, f.handle);
    await runAutoBackup(db, '2027-01-14');
    await db.workouts.clear();
    await db.spaces.add(space);
    await runAutoBackup(db, '2027-02-01');
    expect([f.sessions(LATEST), f.sessions(MONTHLY)]).toEqual([1, 1]);
    expect([await sessionsIn('latest'), await sessionsIn('monthly')]).toEqual([1, 1]);
  });

  it('survives erasing at the same moment', async () => {
    const f = fakeFolder();
    await db.workouts.add(session('1'));
    await startFolder(db, f.handle);
    await runAutoBackup(db, '2027-01-14');
    await Promise.all([runAutoBackup(db, '2027-02-01'), eraseEverything(db), runAutoBackup(db, '2027-02-01')]);
    expect([f.sessions(LATEST), f.sessions(MONTHLY)]).toEqual([1, 1]);
    expect(await autoState()).toMatchObject({ copies: [], folder: undefined });
  });

  it('always has a whole copy when a write is cut short, and mends itself', async () => {
    const f = fakeFolder();
    await db.workouts.add(session('1'));
    await startFolder(db, f.handle);
    await runAutoBackup(db, '2027-01-14');
    await db.workouts.add(session('2'));
    // Cut short while writing beside it: the old copy is untouched.
    f.state.cut = SPARE;
    await runAutoBackup(db, '2027-01-14');
    expect(f.sessions(LATEST)).toBe(1);
    expect((await autoState()).folder?.stopped).toBe(true);
    // Cut short while writing over it: the one beside it is whole, and is what a new phone is offered.
    f.state.cut = LATEST;
    await runAutoBackup(db, '2027-01-14');
    expect(f.sessions(SPARE)).toBe(2);
    await runAutoBackup(db, '2027-01-14');
    expect(f.sessions(SPARE)).toBe(2);
    await autoDb.prefs.clear();
    const { found } = await startFolder(new AppDB(`auto-backup-test-${++n}`), f.handle);
    expect(found?.data.workouts).toHaveLength(2);
    f.state.cut = undefined;
    await runAutoBackup(db, '2027-01-14');
    expect(f.sessions(LATEST)).toBe(2);
    expect(f.files.has(SPARE)).toBe(false);
  });

  it('keeps Monthly when access is allowed again, and replaces only what has gone', async () => {
    const f = fakeFolder();
    await db.workouts.add(session('1'));
    await startFolder(db, f.handle);
    await runAutoBackup(db);
    await db.workouts.add(session('2'));
    f.state.access = 'prompt';
    await runAutoBackup(db);
    expect((await autoState()).folder?.stopped).toBe(true);
    expect(await allowFolderAgain(db)).toBe(true);
    expect([f.sessions(LATEST), f.sessions(MONTHLY)]).toEqual([2, 1]);
    f.files.delete(MONTHLY);
    expect(await allowFolderAgain(db)).toBe(true);
    expect(f.sessions(MONTHLY)).toBe(2);
  });

  it('takes turns with other tabs through the browser lock', async () => {
    const asked: string[] = [];
    vi.stubGlobal('navigator', { locks: { request: async (name: string, job: () => Promise<unknown>) => (asked.push(name), job()) } });
    await db.workouts.add(session('1'));
    await runAutoBackup(db, '2027-01-14');
    await eraseEverything(db);
    expect(asked).toEqual(['hoick-auto-backup', 'hoick-auto-backup']);
  });
});
