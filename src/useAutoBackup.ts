import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/schema';
import { runAutoBackup } from './db/autoBackup';
import { useToday } from './useToday';

/**
 * Backs up by itself while the app is open: when a session is finished (or deleted), and when a new
 * day begins or the app is opened on one. It fails quietly here; Today says when the folder stops working.
 */
export function useAutoBackup(): void {
  const today = useToday();
  const done = useLiveQuery(() => db.workouts.where('status').equals('done').count(), []);
  useEffect(() => {
    if (done === undefined) return;
    // A moment later, so it never competes with the screen being opened or the session being saved.
    const wait = window.setTimeout(() => void runAutoBackup(db, today).catch(() => undefined), 2000);
    return () => window.clearTimeout(wait);
  }, [today, done]);
}
