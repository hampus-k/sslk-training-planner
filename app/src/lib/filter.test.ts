import { describe, expect, it } from 'vitest';
import { matchesFilter, toggleFilter, type Exercise } from './api';

const video: Exercise = { id: 'v', name: 'Video', youtubeId: 'abcdefghijk', categories: ['rotation'], description: '' };
const bana: Exercise = { id: 'b', name: 'Bana', kind: 'bana', youtubeId: '', categories: ['rotation'], description: '' };

describe('matchesFilter', () => {
  it('visar banor bara när "Metodiska banor" är valt', () => {
    expect(matchesFilter(bana, [])).toBe(false);
    expect(matchesFilter(bana, ['rotation'])).toBe(false);
    expect(matchesFilter(bana, ['banor'])).toBe(true);
    expect(matchesFilter(bana, ['rotation', 'banor'])).toBe(true);
  });
  it('videoövningar visas under Alla och när någon av de valda kategorierna matchar', () => {
    expect(matchesFilter(video, [])).toBe(true);
    expect(matchesFilter(video, ['rotation'])).toBe(true);
    expect(matchesFilter(video, ['fram-bak'])).toBe(false);
    expect(matchesFilter(video, ['fram-bak', 'rotation'])).toBe(true);
    expect(matchesFilter(video, ['banor'])).toBe(false);
  });
});

describe('toggleFilter', () => {
  it('slår på och av', () => {
    expect(toggleFilter([], 'rotation')).toEqual(['rotation']);
    expect(toggleFilter(['rotation', 'banor'], 'rotation')).toEqual(['banor']);
  });
});
