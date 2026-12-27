import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AppDB, type Programme, type Workout } from './schema';
import { closedSlots, currentWeek, lastNotes, nextSlot, programmeDue, programmeProgress } from './queries';

// 28 December 2026 is a Monday. Two sessions a week, Monday and Wednesday.
const programme = (over: Partial<Programme> = {}): Programme => ({
  id: 'p',
  spaceId: 's',
  name: 'Block',
  startDate: '2026-12-28',
  dated: false,
  weeks: 8,
  active: true,
  slots: Array.from({ length: 8 }, (_, w) => [0, 2].map((day) => ({ week: w + 1, day, title: `${w + 1}-${day}` }))).flat(),
  ...over,
});
const session = (slotKey: string, date: string, over: Partial<Workout> = {}): Workout => ({
  id: slotKey, date, startedAt: 1, spaceId: 's', programmeId: 'p', slotKey, title: slotKey, status: 'done', logStyle: 'sets', items: [], ...over,
});
const due = (p: Programme, done: Workout[], today: string) => programmeDue(p, done, today)?.title;

describe('the programme session for today', () => {
  it('without dates, waits for its weekday and then stays until it is done', () => {
    expect(due(programme(), [], '2026-12-28')).toBe('1-0');
    expect(due(programme(), [], '2026-12-29')).toBe('1-0');
    const monday = [session('1-0', '2026-12-28')];
    expect(due(programme(), monday, '2026-12-29')).toBeUndefined();
    expect(due(programme(), monday, '2026-12-30')).toBe('1-2');
  });
  it('begins the next week on Monday, not the day after the last one ends', () => {
    const week1 = [session('1-0', '2026-12-28'), session('1-2', '2026-12-30')];
    expect(due(programme(), week1, '2026-12-31')).toBeUndefined();
    expect(due(programme(), week1, '2027-01-04')).toBe('2-0');
  });
  it('with dates, is that date\'s session only', () => {
    const p = programme({ dated: true });
    expect(due(p, [], '2026-12-30')).toBe('1-2');
    expect(due(p, [], '2026-12-31')).toBeUndefined();
    expect(due(p, [session('1-2', '2026-12-30')], '2026-12-30')).toBeUndefined();
  });
  it('is not offered when under way, or when the programme is not active', () => {
    expect(due(programme(), [session('1-0', '2026-12-28', { status: 'in_progress' })], '2026-12-28')).toBeUndefined();
    expect(due(programme({ active: false }), [], '2026-12-28')).toBeUndefined();
  });
});

describe('a programme made shorter', () => {
  const short = programme({ weeks: 1 });
  it('no longer asks for the weeks past its end', () => {
    expect(programmeProgress(short, []).total).toBe(2);
    const done = [session('1-0', '2026-12-28'), session('1-2', '2026-12-30')];
    expect(nextSlot(short, done)).toBeUndefined();
  });
  it('is on week 1 while empty', () => {
    expect(currentWeek(programme({ slots: [] }), closedSlots(short, []))).toBe(1);
  });
});

describe('the note for next time', () => {
  it('comes from the last finished session before this one', async () => {
    const db = new AppDB('notes-test');
    const w = (id: string, date: string, notes?: string, over: Partial<Workout> = {}) => session(id, date, { id, routineId: 'r', notes, ...over });
    await db.workouts.bulkAdd([w('a', '2026-12-21', 'Old'), w('b', '2026-12-28', 'Go up to 62.5'), w('c', '2027-01-04'), w('d', '2027-01-03', 'Skipped', { status: 'skipped' })]);
    expect(await lastNotes(db, 'r', { id: 'c', date: '2027-01-04', startedAt: 1 })).toBe('Go up to 62.5');
    // The newest has none, and an older one is not dug out.
    expect(await lastNotes(db, 'r')).toBeUndefined();
  });
});
