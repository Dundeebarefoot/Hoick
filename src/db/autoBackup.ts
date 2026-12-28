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
import { exportBackup, restorePointDb, validateBackup, type Backup } from './backup';
import { COPY_FILES, dueCopies, keptName, spareName, type CopyKind, type Stamp, type Stamps } from '../lib/autoBackup';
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

/** Write a file, then read it back: some phones' folders can cut a write short without saying so. */
async function writeFile(folder: Folder, name: string, text: string): Promise<void> {
  const file = await folder.getFileHandle(name, { create: true });
  const out = await file.createWritable();
  await out.write(text);
  await out.close();
  if ((await (await file.getFile()).text()) !== text) throw new Error('The backup file is incomplete.');
}

async function readFile(folder: Folder, name: string): Promise<string | undefined> {
  try {
    return await (await (await folder.getFileHandle(name)).getFile()).text();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') return undefined;
    throw err;
  }
}

/** The backup in a file's text, or undefined when there is none or it was cut short. */
function parsed(text: string | undefined): Backup | undefined {
  try {
    return text ? (JSON.parse(text) as Backup) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Replace a copy without ever being left with none: a browser cannot swap two files in one go, so
 * the new one is written beside the old, checked, and only then written over it. If that last step
 * is cut short, the spare stays: it is the good one, and is left alone until the copy is whole.
 */
async function replaceCopy(folder: Folder, kind: CopyKind, text: string): Promise<void> {
  if (parsed(await readFile(folder, COPY_FILES[kind]))) await writeFile(folder, spareName(kind), text);
  await writeFile(folder, COPY_FILES[kind], text);
  // Only tidying: a spare that will not go does no harm.
  await folder.removeEntry(spareName(kind)).catch(() => undefined);
}

/** The text of a copy in the folder: the newer of the file and its spare that is whole, else whatever is there. */
async function readCopy(folder: Folder, kind: CopyKind): Promise<string | undefined> {
  const texts = [await readFile(folder, COPY_FILES[kind]), await readFile(folder, spareName(kind))];
  const at = (t: string | undefined) => parsed(t)?.exportedAt ?? '';
  return at(texts[1]) > at(texts[0]) ? texts[1] : texts[0] || texts[1];
}

async function makeCopies(db: AppDB, today: string): Promise<void> {
  if (await autoDb.prefs.get('off')) return;
  const here = Object.fromEntries((await autoDb.copies.toArray()).map((c) => [c.id, c])) as Stamps;
  const folder = await getFolder();
  // Looked at and read in one go, so what is written is what was checked: the log cannot be erased,
  // nor half a set logged, in between.
  const now = await db.transaction('r', TABLES.map((t) => db.table(t)), async () => {
    if (await isEmpty(db)) return undefined;
    const done = await db.workouts.where('status').equals('done').count();
    const dueHere = dueCopies(here, today, done);
    const dueThere = folder ? dueCopies(folder.stamps, today, done) : [];
    return dueHere.length || dueThere.length ? { done, dueHere, dueThere, backup: await exportBackup(db) } : undefined;
  });
  if (!now) return;
  const { done, dueHere, dueThere, backup } = now;
  for (const id of dueHere) await autoDb.copies.put({ id, date: today, done, savedAt: backup.exportedAt, backup });

  if (!folder || !dueThere.length) return;
  let stopped = false;
  const stamps = { ...folder.stamps };
  try {
    // Only a tap may ask for access again, so here it is just checked.
    if ((await folder.handle.queryPermission?.({ mode: 'readwrite' })) === 'prompt') throw new Error('No access');
    const text = JSON.stringify(backup);
    for (const id of dueThere) {
      await replaceCopy(folder.handle, id, text);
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

/**
 * One at a time: a second call waits for the first, then finds little or nothing left to do. The
 * browser's own lock makes that so across tabs too, and lets go if a tab is closed half-way.
 */
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
  const locks = globalThis.navigator?.locks;
  const mine = queue.then(async () => (locks ? await locks.request('hoick-auto-backup', job) : await job()));
  queue = mine.catch(() => undefined);
  return mine;
};
/** `today` is read when its turn comes: a tab left open overnight must not put yesterday's date on a copy. */
export const runAutoBackup = (db: AppDB, today?: string): Promise<void> => inTurn(() => makeCopies(db, today ?? isoDate()));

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
        const text = await readCopy(handle, kind);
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
    await inTurn(async () => {
      const row = await getFolder();
      if (!row) return;
      // A copy still there keeps its date, so Monthly is not replaced early. One that has gone, or
      // was cut short, is forgotten here and so written afresh.
      const stamps = { ...row.stamps };
      for (const kind of ['latest', 'monthly'] as const) if (!parsed(await readFile(row.handle, COPY_FILES[kind]))) delete stamps[kind];
      await autoDb.prefs.put({ ...row, stamps, stopped: false });
    });
    await runAutoBackup(db);
  } catch {
    return false;
  }
  return !(await getFolder())?.stopped;
}

/** Every copy on this device: the app's own, the one for undoing a restore, and the link to the folder. */
async function forgetCopies(): Promise<void> {
  await autoDb.copies.clear();
  await autoDb.prefs.delete('folder');
  await restorePointDb.points.clear();
}

/** Delete the log and every copy of it on this device. Files in the folder stay. */
export const eraseEverything = (db: AppDB): Promise<void> =>
  inTurn(async () => {
    await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
      for (const t of TABLES) await db.table(t).clear();
    });
    await forgetCopies();
  });

/** Sign out of sync, then forget the copies here: they are of that person's log. Nothing goes if signing out fails. */
export const signOutAndForget = (signOut: () => Promise<unknown>): Promise<void> =>
  inTurn(async () => {
    await signOut();
    await forgetCopies();
  });
