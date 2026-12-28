import { describe, expect, it } from 'vitest';
import type { Programme, Routine, Workout } from '../db/schema';
import { scheduleWeek } from '../db/queries';
import { programmePath } from './schedule';
import { anyDays, nextInTurn, withTurns } from './turns';

const p = { id: 'p', name: 'Two in turn', repeats: true, active: true, turns: true, turnDays: [0, 2, 4], slots: [] } as unknown as Programme;
const routine = (id: string, order: number, programmeId = 'p'): Routine => ({ id, name: id, order, programmeId, spaceId: 's', logStyle: 'sets', items: [] });
const a = routine('A', 0);
const b = routine('B', 1);
const did = (routineId: string, date: string, status: Workout['status'] = 'done'): Workout => ({ id: `${routineId}${date}`, routineId, date, status, startedAt: 1, items: [], spaceId: 's', title: '' }) as unknown as Workout;

// 28 December 2026 is a Monday.
const MON = '2026-12-28';
const week = (workouts: Workout[], today: string, monday = MON) =>
  scheduleWeek(withTurns([a, b], [p], workouts, monday, today), workouts, monday).map((d) => d.map((c) => `${c.routine.id}${c.state === 'open' ? '' : ' ' + c.state}`).join());

describe('a programme taken in turn', () => {
  it('goes A B A, then B A B', () => {
    expect(week([], MON)).toEqual(['A', '', 'B', '', 'A', '', '']);
    expect(week([], MON, '2027-01-04')).toEqual(['B', '', 'A', '', 'B', '', '']);
  });

  it('keeps a missed session for the next training day', () => {
    const done = [did('A', MON)];
    expect(week(done, '2026-12-31')).toEqual(['A done', '', '', '', 'B', '', '']);
    expect(week(done, '2027-01-04', '2027-01-04')).toEqual(['B', '', 'A', '', 'B', '', '']);
  });

  it('counts one done on another day, and shows it there', () => {
    const done = [did('A', MON), did('B', '2026-12-31')];
    expect(week(done, '2026-12-31')).toEqual(['A done', '', '', 'B done', 'A', '', '']);
  });

  it('does not offer a second on a day that has one, and moves on past a skipped one', () => {
    expect(week([did('A', MON, 'skipped')], MON)).toEqual(['A skipped', '', 'B', '', 'A', '', '']);
    expect(week([did('A', MON, 'in_progress')], MON)[2]).toBe('B');
  });

  it('knows the next one, also when the last has since been deleted', () => {
    expect(nextInTurn([a, b], [did('A', MON)], MON)?.id).toBe('B');
    expect(nextInTurn([a, b], [did('gone', MON)], MON)?.id).toBe('A');
    expect(nextInTurn([], [], MON)).toBeUndefined();
  });

  it('leaves other routines alone, and one with no training days has none', () => {
    const other = { ...routine('C', 0, 'q'), days: [1] };
    expect(withTurns([a, other], [p], [], MON, MON)[1]).toBe(other);
    expect(withTurns([a], [{ ...p, turnDays: undefined }], [], MON, MON)[0].days).toEqual([]);
    expect(anyDays([a], [p], new Set())).toBe(true);
    expect(anyDays([a], [{ ...p, turnDays: [] }], new Set())).toBe(false);
  });
});

it('writes the address of a programme whose id starts with "#"', () => {
  expect(programmePath('#my-week')).toBe('/programme/%23my-week');
});
