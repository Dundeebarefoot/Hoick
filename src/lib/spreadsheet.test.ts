import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { Exercise, Programme, SetEntry, Workout } from '../db/schema';
import { logTables, type LogData } from './spreadsheet';
import { columnName, writeXlsx } from './xlsx';

const exercise = (id: string, name: string, measure: Exercise['measure'] = 'weight_reps'): Exercise => ({ id, name, measure, links: [] });
const workout = (id: string, date: string, over: Partial<Workout> = {}): Workout => ({
  id, date, startedAt: 1, spaceId: 's', title: 'Strength', status: 'done', logStyle: 'sets', minutes: 40, rpe: 7, notes: 'Felt good', backResponse: 'Sore',
  items: [{ id: `${id}-squat`, exerciseId: 'squat', sets: 2, reps: '5' }], ...over,
});
const set = (w: string, setNo: number, reps: number, over: Partial<SetEntry> = {}): SetEntry => ({
  id: `${w}${setNo}`, workoutId: w, itemId: `${w}-squat`, exerciseId: 'squat', date: '2026-12-21', setNo, reps, weight: 60, ...over,
});
const data = (over: Partial<LogData> = {}): LogData => ({
  exercises: [exercise('squat', 'Back squat'), exercise('pull', 'Pull-up')],
  programmes: [{ id: 'p', name: 'Block one' } as Programme],
  workouts: [workout('b', '2026-12-28', { programmeId: 'p', slotKey: '2-0' }), workout('a', '2026-12-21'), workout('c', '2026-12-29', { status: 'in_progress' })],
  sets: [set('a', 2, 4), set('a', 1, 5), set('b', 1, 5), set('b', 2, 5), set('c', 1, 5)],
  tracks: [],
  ...over,
});
const tab = (d: LogData, name: string, scope = {}) => {
  const t = logTables(d, scope, '2026-12-30').find((x) => x.name === name)!;
  return t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c.title, r[i]])));
};

describe('the log as tables', () => {
  it('has a row for each exercise of each finished session, oldest first', () => {
    const rows = tab(data(), 'Workouts');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ Date: { date: '2026-12-21' }, Exercise: 'Back squat', Done: '60 kg × 5, 4', Planned: '2 × 5', 'Fell short': 'Yes', 'Weight moved (kg)': 540, 'Est. 1RM (kg)': 70, Minutes: 40, Notes: 'Felt good' });
    expect(rows[1]).toMatchObject({ 'Fell short': undefined, Programme: 'Block one, week 2' });
  });
  it('can be cut to a date or to one programme', () => {
    expect(tab(data(), 'Workouts', { since: '2026-12-28' })).toHaveLength(1);
    expect(tab(data(), 'Every set', { programmeId: 'p' })).toHaveLength(2);
    expect(tab(data(), 'Weeks', { programmeId: 'p' })).toEqual([{ 'Week starting': { date: '2026-12-28' }, Sessions: 1, Minutes: 40, 'Weight moved (kg)': 600 }]);
  });
  it('adds up each week', () => {
    expect(tab(data(), 'Weeks').map((r) => r['Weight moved (kg)'])).toEqual([540, 600]);
  });
  it('keeps the body weight and the body check out', () => {
    const d = data({
      workouts: [workout('a', '2026-12-21', { items: [{ id: 'a-squat', exerciseId: 'pull', sets: 1, reps: '5' }] })],
      sets: [set('a', 1, 5, { exerciseId: 'pull', weight: 10, bodyWeight: 81.5 })],
    });
    const text = JSON.stringify(logTables(d, {}, '2026-12-30'));
    expect(text).toContain('BW + 10 kg');
    expect(text).not.toMatch(/81\.5|Sore/);
  });
  it('lists what was ticked in a tick-off session, and a session with nothing in it', () => {
    const d = data({ workouts: [workout('a', '2026-12-21', { logStyle: 'session', checked: ['a-squat'] }), workout('b', '2026-12-22', { items: [], title: 'Run' })], sets: [] });
    expect(tab(d, 'Workouts').map((r) => [r.Session, r.Exercise, r.Done])).toEqual([['Strength', 'Back squat', 'Done'], ['Run', undefined, undefined]]);
  });
});

describe('the Excel file', () => {
  it('names columns past Z', () => expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']));
  it('writes text as text, numbers as numbers and dates as days', () => {
    const files = unzipSync(writeXlsx([{ name: 'A & B', columns: [{ title: 'X', width: 9 }], rows: [['=1+1 <b>\u0001'], [2.5], [{ date: '2026-12-28' }], [undefined]] }]));
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(sheet).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt;</t>');
    expect(sheet).toContain('<v>2.5</v>');
    expect(sheet).toContain('<v>46384</v>');
    expect(strFromU8(files['xl/workbook.xml'])).toContain('name="A &amp; B"');
  });
});
