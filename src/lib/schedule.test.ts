import { describe, expect, it } from 'vitest';
import type { Programme, Routine, Workout } from '../db/schema';
import { scheduleWeek } from '../db/queries';
import { offSchedule, routineGroups, routinesOf } from './schedule';
import { sessionsOf } from './programmeRun';

const prog = (id: string, over: Partial<Programme> = {}): Programme => ({ id, spaceId: 's', name: id, repeats: true, startDate: '2026-12-01', dated: false, weeks: 1, slots: [], active: false, ...over });
const routine = (id: string, over: Partial<Routine> = {}): Routine => ({ id, spaceId: 's', name: id, logStyle: 'sets', items: [], order: 0, days: [0], ...over });
const workout = (id: string, routineId: string, date: string): Workout => ({ id, date, startedAt: 0, spaceId: 's', routineId, title: id, status: 'done', logStyle: 'sets', items: [] });

const programmes = [prog('Barbell', { active: true }), prog('Bells'), prog('Block', { repeats: undefined, slots: [{ week: 1, day: 0, title: 'x', routineId: 'loose' }] })];
const routines = [routine('squat', { programmeId: 'Barbell' }), routine('swing', { programmeId: 'Bells' }), routine('one', { programmeId: 'Bells', single: true }), routine('loose'), routine('orphan', { programmeId: 'gone' })];

describe('which routines are on the schedule', () => {
  it('leaves out those of programmes not in use, and only those', () => {
    expect([...offSchedule(routines, programmes)]).toEqual(['swing', 'one']);
  });

  it('still shows what was logged with one before the switch', () => {
    const week = scheduleWeek(routines, [workout('w', 'swing', '2026-12-07')], '2026-12-07', undefined, offSchedule(routines, programmes));
    expect(week[0].map((c) => c.routine.id).sort()).toEqual(['loose', 'orphan', 'squat', 'swing']);
    const next = scheduleWeek(routines, [workout('w', 'swing', '2026-12-07')], '2026-12-14', undefined, offSchedule(routines, programmes));
    expect(next[0].map((c) => c.routine.id)).not.toContain('swing');
  });
});

describe('routines by programme', () => {
  const shape = (search?: string) => routineGroups(programmes, routines, search).map((g) => [g.programme?.name, g.routines.map((r) => r.id)]);

  it('puts programmes in use first and routines in none last, without single exercises', () => {
    expect(shape()).toEqual([['Barbell', ['squat']], ['Bells', ['swing']], ['Block', ['loose']], [undefined, ['orphan']]]);
    expect(routinesOf(programmes[1], routines, true).map((r) => r.id)).toEqual(['one', 'swing']);
  });

  it('finds by the routine’s name or the programme’s', () => {
    expect(shape('SWI')).toEqual([['Bells', ['swing']]]);
    expect(shape('barb')).toEqual([['Barbell', ['squat']]]);
  });
});

it('counts a repeating programme’s sessions in weeks from its first', () => {
  const log = [workout('a', 'swing', '2026-12-09'), workout('b', 'swing', '2026-12-14'), workout('c', 'squat', '2026-12-14')];
  expect(sessionsOf(programmes[1], log, routines).map((w) => [w.id, w.slotKey])).toEqual([['a', '1-2'], ['b', '2-0']]);
});
