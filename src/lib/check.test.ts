import { describe, expect, it } from 'vitest';
import { checkArea, checkFor, checkLine } from './check';

describe('the question at the end of a session', () => {
  it('is off for a new person, and kept for someone who answered it before', () => {
    expect(checkArea(undefined, [{}])).toBeUndefined();
    expect(checkArea(undefined, [{ backResponse: 'Fine' }])).toBe('back');
  });

  it('follows the choice, off included', () => {
    expect(checkArea('knee', [])).toBe('knee');
    expect(checkArea('off', [{ backResponse: 'Fine' }])).toBeUndefined();
  });

  it('an answered session keeps its own area when the choice changes', () => {
    expect(checkFor({ backResponse: 'Sore' }, 'knee')).toBe('back');
    expect(checkFor({ backResponse: 'Sore', checkArea: 'hip' }, undefined)).toBe('hip');
    expect(checkFor({}, 'knee')).toBe('knee');
    expect(checkLine({ backResponse: 'Sore', checkArea: 'hip' })).toBe('hip: Sore');
    expect(checkLine({ backResponse: 'Sore' })).toBe('back: Sore');
    expect(checkLine({})).toBe('');
  });
});
