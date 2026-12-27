/**
 * Backups the app makes by itself (src/lib/autoBackup.ts says when).
 *
 * Two copies are always kept on the device, in a small database of their own: it never syncs, and
 * the main database's shape does not change. They undo a mistake, but go if the phone is lost or
 * the app's data is cleared. So, where the browser allows it (Chrome and Edge), the same two are
 * also written as files to a folder chosen once. Nothing is sent anywhere.
 */
import Dexie, { type Table } from 'dexie';
import { TABLES, type AppDB } from './schema';
import { exportBackup, validateBackup, type Backup } from './backup';
import { COPY_FILES, dueCopies, keptName, type CopyKind, type Stamp, type Stamps } from '../lib/autoBackup';
import { isoDate } from '../lib/dates';

/* The parts of the browser's file access that TypeScript does not know yet. */
type Mode = { mode: 'readwrite' };
export type Folder = FileSystemDirectoryHandle & {
  queryPermission?: (m: Mode) => Promise<PermissionState>;
  requestPermission?: (m: Mode) => Promise<PermissionState>;
};
type PickerWindow = { showDirectoryPicker?: (o: Mode & { id?: string; startIn?: string }) => Promise<Folder> };

interface Copy extends Stamp {
  id: CopyKind;
  savedAt: string;
  backup: Backup;
}
interface FolderRow {
  id: 'folder';
  handle: Folder;
  name: string;
  stamps: Stamps;
  /** The last write did not work: access was taken back, or the folder has gone. */
  stopped?: boolean;
}
interface OffRow {
  id: 'off';
}

class AutoBackupDB extends Dexie {
  copies!: Table<Copy, CopyKind>;
  prefs!: Table<FolderRow | OffRow, string>;
  constructor() {
    super('hoick-auto-backup');
    this.version(1).stores({ copies: 'id', prefs: 'id' });
  }
}
export const autoDb = new AutoBackupDB();

export const canUseFolder = (): boolean => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

const getFolder = async () => (await autoDb.prefs.get('folder')) as FolderRow | undefined;
export const setAutoOn = async (on: boolean) => {
  if (on) await autoDb.prefs.delete('off');
  else await autoDb.prefs.put({ id: 'off' });
};

export interface AutoState {
  on: boolean;
  copies: { id: CopyKind; savedAt: string }[];
  folder?: { name: string; stopped: boolean; saved?: string };
}
export async function autoState(): Promise<AutoState> {
  const [off, copies, folder] = await Promise.all([autoDb.prefs.get('off'), autoDb.copies.toArray(), getFolder()]);
  return {
    on: !off,
    copies: copies.map(({ id, savedAt }) => ({ id, savedAt })),
    folder: folder && { name: folder.name, stopped: !!folder.stopped, saved: folder.stamps.latest?.date },
  };
}
export const getCopy = async (id: CopyKind): Promise<Backup | undefined> => (await autoDb.copies.get(id))?.backup;

/** Nothing of the person's own yet. Such an app never writes over a backup: it may be a fresh install. */
async function isEmpty(db: AppDB): Promise<boolean> {
  const counts = await Promise.all([db.spaces, db.exercises, db.routines, db.programmes, db.workouts, db.notes, db.passes].map((t) => t.count()));
  return counts.every((n) => n === 0);
}

async function writeFile(folder: Folder, name: string, text: string): Promise<void> {
  const file = await folder.getFileHandle(name, { create: true });
  const out = await file.createWritable();
  await out.write(text);
  await out.close();
  // Some phones' folders can cut a write short without saying so.
  if ((await file.getFile()).size !== new Blob([text]).size) throw new Error('The backup file is incomplete.');
}

async function readFile(folder: Folder, kind: CopyKind): Promise<string | undefined> {
  try {
    return await (await (await folder.getFileHandle(COPY_FILES[kind])).getFile()).text();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') return undefined;
    throw err;
  }
}

async function makeCopies(db: AppDB, today: string): Promise<void> {
  if ((await autoDb.prefs.get('off')) || (await isEmpty(db))) return;
  const done = await db.workouts.where('status').equals('done').count();
  const here = Object.fromEntries((await autoDb.copies.toArray()).map((c) => [c.id, c])) as Stamps;
  const folder = await getFolder();
  const dueHere = dueCopies(here, today, done);
  const dueThere = folder ? dueCopies(folder.stamps, today, done) : [];
  if (!dueHere.length && !dueThere.length) return;

  // Read in one go, so a set logged meanwhile cannot leave half of itself in the copy.
  const backup = await db.transaction('r', TABLES.map((t) => db.table(t)), () => exportBackup(db));
  for (const id of dueHere) await autoDb.copies.put({ id, date: today, done, savedAt: backup.exportedAt, backup });

  if (!folder || !dueThere.length) return;
  let stopped = false;
  const stamps = { ...folder.stamps };
  try {
    // Only a tap may ask for access again, so here it is just checked.
    if ((await folder.handle.queryPermission?.({ mode: 'readwrite' })) === 'prompt') throw new Error('No access');
    const text = JSON.stringify(backup);
    for (const id of dueThere) {
      await writeFile(folder.handle, COPY_FILES[id], text);
      stamps[id] = { date: today, done };
    }
  } catch {
    stopped = true;
  }
  // Unless another folder was chosen, or it was forgotten, while writing.
  await autoDb.prefs.where('id').equals('folder').modify((r) => {
    const row = r as FolderRow;
    if (row.name === folder.name) Object.assign(row, { stamps, stopped });
  });
}

/** One at a time: a second call waits for the first, then finds little or nothing left to do. */
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
  const mine = queue.then(job);
  queue = mine.catch(() => undefined);
  return mine;
};
export const runAutoBackup = (db: AppDB, today = isoDate()): Promise<void> => inTurn(() => makeCopies(db, today));

/** What came of choosing a folder. `found` is a backup in it that an empty app could be filled from. */
export type FolderResult = { found?: Backup };

/**
 * Start using a folder. Backups already in it (from an old phone, or before a reinstall) are never
 * written over: they are set aside under another name first.
 */
export const startFolder = (db: AppDB, handle: Folder, now = new Date()): Promise<FolderResult> =>
  inTurn(async () => {
    const old = await getFolder();
    let found: Backup | undefined;
    const same = old && (await old.handle.isSameEntry?.(handle));
    if (!same) {
      const empty = await isEmpty(db);
      for (const kind of ['latest', 'monthly'] as const) {
        const text = await readFile(handle, kind);
        if (!text) continue;
        await writeFile(handle, keptName(kind, now), text);
        if (!empty || found) continue;
        try {
          found = validateBackup(JSON.parse(text));
        } catch {
          // Damaged: the other one may be fine.
        }
      }
    }
    await autoDb.prefs.put({ id: 'folder', handle, name: handle.name, stamps: same ? old.stamps : {} });
    return { found };
  });

/** Ask for a folder. Undefined when the person backed out. Must be called from a tap. */
export async function pickFolder(): Promise<Folder | undefined> {
  try {
    return await (window as unknown as Required<PickerWindow>).showDirectoryPicker({ mode: 'readwrite', id: 'hoick-backup', startIn: 'documents' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return undefined;
    throw err;
  }
}

/** After access was lost: ask for it again. False when that did not work. Must be called from a tap. */
export async function allowFolderAgain(db: AppDB): Promise<boolean> {
  const folder = await getFolder();
  if (!folder) return false;
  try {
    if ((await folder.handle.requestPermission?.({ mode: 'readwrite' })) === 'denied') return false;
  } catch {
    return false;
  }
  // The files may have gone with the folder, so both are written afresh.
  await autoDb.prefs.put({ ...folder, stamps: {} });
  await runAutoBackup(db);
  return !(await getFolder())?.stopped;
}

/** Forget the copies and the folder, for "Erase all data" and signing out. Files in the folder stay. */
export const forgetAutoBackups = (): Promise<void> =>
  inTurn(async () => {
    await autoDb.copies.clear();
    await autoDb.prefs.delete('folder');
  });
