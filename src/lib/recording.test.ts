/** Keeping a GPS route when a save fails, and stopping when its session goes. Made-up places only. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, TABLES, type Track, type Workout } from '../db/schema';
import { eraseEverything } from '../db/autoBackup';
import { keepRoute, whenSessionGone } from './recording';
import { setSessionDate } from './logging';
import { personalBests } from './running';

const workout: Workout = { id: 'w', date: '2026-12-02', startedAt: 1, spaceId: 's', title: 'Run', status: 'in_progress', logStyle: 'session', items: [] };
const track: Track = { id: 't', workoutId: 'w', date: '2026-12-02', activity: 'run', startedAt: 1, endedAt: 2, segments: [], metres: 5000, seconds: 1500, source: 'gps' };

beforeEach(async () => {
  for (const t of TABLES) await db.table(t).clear();
  await db.workouts.add({ ...workout });
});
afterEach(() => vi.restoreAllMocks());

describe('finishing a route', () => {
  it('forgets the recording only once it is saved, so a failed save can be tried again', async () => {
    const forget = vi.fn();
    vi.spyOn(db.tracks, 'put').mockRejectedValueOnce(new Error('storage full'));
    await expect(keepRoute(track, forget)).rejects.toThrow('storage full');
    expect(forget).not.toHaveBeenCalled();
    expect(await db.tracks.count()).toBe(0);

    expect(await keepRoute(track, forget)).toMatchObject({ id: 't', metres: 5000 });
    expect(forget).toHaveBeenCalledOnce();
    expect(await db.tracks.count()).toBe(1);
    expect((await db.workouts.get('w'))?.minutes).toBe(25);
  });

  it('counts for its session’s day, and is not stored when the session has gone', async () => {
    await db.workouts.update('w', { date: '2026-11-30' });
    expect((await keepRoute(track, () => undefined))?.date).toBe('2026-11-30');
    await eraseEverything(db);
    const forget = vi.fn();
    expect(await keepRoute(track, forget)).toBeUndefined();
    expect(forget).toHaveBeenCalledOnce();
    expect(await db.tracks.count()).toBe(0);
  });
});

describe('a recording whose session goes', () => {
  it('is told when everything is erased, and not before', async () => {
    const gone = vi.fn();
    const stop = whenSessionGone('w', gone);
    await db.workouts.update('w', { rpe: 5 });
    await new Promise((r) => setTimeout(r, 50));
    expect(gone).not.toHaveBeenCalled();
    await eraseEverything(db);
    await vi.waitFor(() => expect(gone).toHaveBeenCalled());
    stop();
  });
});

it('moving a session to another day takes its route and its best with it', async () => {
  await db.tracks.add(track);
  await setSessionDate('w', '2026-11-20');
  expect(personalBests(await db.tracks.toArray())).toMatchObject([{ label: '5 km', date: '2026-11-20' }]);
});
