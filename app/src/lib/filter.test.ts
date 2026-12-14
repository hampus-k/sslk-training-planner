import { describe, expect, it } from 'vitest';
import { matchesFilter, type Exercise } from './api';

const video: Exercise = { id: 'v', name: 'Video', youtubeId: 'abcdefghijk', categories: ['rotation'], description: '' };
const bana: Exercise = { id: 'b', name: 'Bana', kind: 'bana', youtubeId: '', categories: ['rotation'], description: '' };

describe('matchesFilter', () => {
  it('visar banor bara under "Metodiska banor"', () => {
    expect(matchesFilter(bana, 'alla')).toBe(false);
    expect(matchesFilter(bana, 'rotation')).toBe(false);
    expect(matchesFilter(bana, 'banor')).toBe(true);
  });
  it('videoövningar visas under Alla och sina kategorier', () => {
    expect(matchesFilter(video, 'alla')).toBe(true);
    expect(matchesFilter(video, 'rotation')).toBe(true);
    expect(matchesFilter(video, 'fram-bak')).toBe(false);
    expect(matchesFilter(video, 'banor')).toBe(false);
  });
});
