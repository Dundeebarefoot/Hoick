// When the app makes a backup by itself, and what the files are called. Pure; the saving is in
// src/db/autoBackup.ts.
//
// There are two copies, each written over the one before it:
//   latest   after each finished session, and on the first opening of each day
//   monthly  on the 1st, or the first time the app is opened after it
// So if something goes wrong and "latest" has copied the mistake, "monthly" is still there.

export type CopyKind = 'latest' | 'monthly';

/** What is remembered about a copy: the day it was made, and how many sessions were finished then. */
export interface Stamp {
  date: string;
  done: number;
}
export type Stamps = Partial<Record<CopyKind, Stamp>>;

export const COPY_FILES: Record<CopyKind, string> = {
  latest: 'hoick-backup-latest.json',
  monthly: 'hoick-backup-monthly.json',
};

/** Where a new copy goes until it is known to be whole; the old one stays put until then. */
export const spareName = (kind: CopyKind): string => COPY_FILES[kind].replace('.json', '-new.json');

/**
 * The copies to make now. Monthly comes last, so a write cut short never spoils both. A log with
 * no finished sessions never takes the place of a copy that has some, whatever else is in it.
 */
export function dueCopies(saved: Stamps, today: string, done: number): CopyKind[] {
  const due: CopyKind[] = [];
  const loses = (s?: Stamp) => !done && !!s?.done;
  if ((saved.latest?.date !== today || saved.latest.done !== done) && !loses(saved.latest)) due.push('latest');
  if (saved.monthly?.date.slice(0, 7) !== today.slice(0, 7) && !loses(saved.monthly)) due.push('monthly');
  return due;
}

/** The name for a file already in the folder that is set aside, not written over: "…-latest-kept-20261227-2346.json". */
export function keptName(kind: CopyKind, now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const at = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  return COPY_FILES[kind].replace('.json', `-kept-${at}.json`);
}
