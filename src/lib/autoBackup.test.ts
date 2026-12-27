import { describe, expect, it } from 'vitest';
import { dueCopies, keptName } from './autoBackup';

describe('dueCopies', () => {
  it('makes both the first time', () => {
    expect(dueCopies({}, '2027-01-14', 0)).toEqual(['latest', 'monthly']);
  });
  it('makes nothing twice on a day with nothing new', () => {
    const s = { date: '2027-01-14', done: 3 };
    expect(dueCopies({ latest: s, monthly: s }, '2027-01-14', 3)).toEqual([]);
  });
  it('makes the latest again after a finished session, and on a new day', () => {
    const s = { date: '2027-01-14', done: 3 };
    expect(dueCopies({ latest: s, monthly: s }, '2027-01-14', 4)).toEqual(['latest']);
    expect(dueCopies({ latest: s, monthly: s }, '2027-01-15', 3)).toEqual(['latest']);
  });
  it('makes the monthly one on the 1st, or the first opening after it', () => {
    const s = { date: '2027-01-31', done: 3 };
    expect(dueCopies({ latest: s, monthly: s }, '2027-02-01', 3)).toEqual(['latest', 'monthly']);
    expect(dueCopies({ latest: s, monthly: s }, '2027-02-09', 3)).toEqual(['latest', 'monthly']);
    // The same month of another year is another month.
    expect(dueCopies({ latest: s, monthly: s }, '2028-01-31', 3)).toEqual(['latest', 'monthly']);
  });
});

it('names a file that is set aside', () => {
  expect(keptName('latest', new Date(2027, 0, 5, 9, 7, 3))).toBe('hoick-backup-latest-kept-20270105-090703.json');
});
