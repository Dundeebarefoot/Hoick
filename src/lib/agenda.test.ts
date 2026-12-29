import { describe, expect, it } from 'vitest';
import type { Programme, ProgrammeSlot, Routine, Workout } from '../db/schema';
import { programmeDue } from '../db/queries';
import { agendaWeek, plannedItems, programmeDays } from './agenda';
import { weekStrip } from './today';

// 28 December 2026 is a Monday. Two sessions a week, Monday and Wednesday.
const MON = '2026-12-28';
const programme = (over: Partial<Programme> = {}): Programme => ({
  id: 'p', spaceId: 's', name: 'Block', startDate: MON, dated: false, weeks: 3, active: true,
  slots: [1, 2, 3].flatMap((week) => [0, 2].map((day): ProgrammeSlot => ({ week, day, title: `${week}-${day}` }))), ...over,
});
const session = (slotKey: string, date: string, over: Partial<Workout> = {}): Workout => ({ id: slotKey, date, startedAt: 1, spaceId: 's', programmeId: 'p', slotKey, title: slotKey, status: 'done', logStyle: 'sets', items: [], ...over });
const routine = (id: string, days: number[]): Routine => ({ id, spaceId: 's', name: id, logStyle: 'sets', items: [], order: 0, days });
const days = (p: Programme, done: Workout[], monday: string, today: string) => programmeDays(p, done, monday, today).map((d) => `${d.date.slice(5)} ${d.slot.title} ${d.state}`);

describe('a programme without dates', () => {
  it('puts a missed session on today, as Today does, and the next after it', () => {
    expect(days(programme(), [], MON, MON)).toEqual(['12-28 1-0 open', '12-30 1-2 open']);
    expect(days(programme(), [], MON, '2026-12-30')).toEqual(['12-30 1-0 open', '12-31 1-2 open']);
  });
  it('shows what was done on the day it was done, in its own week only', () => {
    const late = [session('1-0', '2026-12-29')];
    expect(days(programme(), late, MON, '2026-12-29')).toEqual(['12-29 1-0 done', '12-30 1-2 open']);
    expect(days(programme(), late, '2027-01-04', '2027-01-04')).toEqual(['01-04 1-2 open'].map((s) => s.replace('01-04', '01-06')));
    expect(days(programme(), late, MON, '2027-01-04')).toEqual(['12-29 1-0 done']);
  });
  it('carries on week by week ahead', () => {
    expect(days(programme(), [], '2027-01-04', MON)).toEqual(['01-04 2-0 open', '01-06 2-2 open']);
    expect(days(programme(), [], '2027-01-25', MON)).toEqual([]);
  });
  it('offers nothing more today while one is under way', () => {
    expect(days(programme(), [session('1-0', MON, { status: 'in_progress' })], MON, MON)).toEqual(['12-28 1-0 resume', '12-30 1-2 open']);
  });
});

it('a dated programme keeps its dates, missed ones too', () => {
  const p = programme({ dated: true });
  expect(days(p, [], MON, '2026-12-31')).toEqual(['12-28 1-0 open', '12-30 1-2 open']);
  const planned = plannedItems({ routines: [], programmes: [p, { ...p, id: 'q', active: false }], workouts: [session('1-0', MON)] }, [MON, '2027-01-04'], '2026-12-31');
  expect(planned.map((i) => `${i.date} ${i.title}`)).toEqual(['2026-12-30 1-2', '2027-01-04 2-0', '2027-01-06 2-2']);
});

describe('one answer everywhere', () => {
  const routines = [routine('Upper', [0]), routine('Legs', [3])];
  it('the calendar has the weekly routines too, from today on', () => {
    const planned = plannedItems({ routines, programmes: [], workouts: [] }, [MON, '2027-01-04'], '2026-12-29');
    expect(planned.map((i) => `${i.date} ${i.title}`)).toEqual(['2026-12-31 Legs', '2027-01-04 Upper', '2027-01-07 Legs']);
  });
  it('a routine on the week and in the programme that day is one thing', () => {
    const p = programme({ slots: [{ week: 1, day: 0, title: 'Heavy upper', routineId: 'Upper' }] });
    const on = (workouts: Workout[]) => agendaWeek({ routines, programmes: [p], workouts }, MON, MON)[0].map((i) => `${i.title} ${i.state}`);
    expect(on([])).toEqual(['Heavy upper open']);
    expect(on([session('1-0', MON, { routineId: 'Upper' })])).toEqual(['Upper done']);
  });
  it('today, the strip and the calendar agree on every day of the week', () => {
    for (const dated of [true, false]) for (const done of [[], [session('1-0', MON)]]) for (let d = 28; d <= 31; d++) {
      const today = `2026-12-${d}`;
      const p = programme({ dated });
      const due = programmeDue(p, done, today)?.title;
      const planned = plannedItems({ routines: [], programmes: [p], workouts: done }, [MON], today).filter((i) => i.date === today).map((i) => i.title);
      expect(planned).toEqual(due ? [due] : []);
      expect(weekStrip([], done, MON, undefined, [p], today)[d - 28].dots.filter((x) => x.state === 'open')).toHaveLength(due ? 1 : 0);
    }
  });
});
