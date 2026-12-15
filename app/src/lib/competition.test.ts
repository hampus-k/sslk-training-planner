import { describe, expect, it } from 'vitest';
import type { Session } from './api';
import { competitionTotals, formatDuration } from './competition';

const s = (id: string, start: string, end: string, groups: Session['groups'], competitionPct?: number): Session => ({
  id, date: '2026-12-01', start, end, place: '', groups, title: id, description: '', exercises: [], published: true,
  ...(competitionPct === undefined ? {} : { competitionPct }),
});

describe('competitionTotals', () => {
  it('viktar på passens längd och hoppar över pass utan procent', () => {
    const list = [
      s('a', '09:00', '12:00', ['U12'], 20), // 3 h, 36 min tävlingslikt
      s('b', '17:30', '18:30', ['U12', 'U14'], 80), // 1 h, 48 min
      s('c', '17:30', '19:30', ['U12']), // ej angivet
    ];
    const [u12, u14, u16] = competitionTotals(list, ['U12', 'U14', 'U16']);
    expect(u12).toEqual({ group: 'U12', pct: 35, sessions: 2, minutes: 240, competitionMinutes: 84 });
    expect(u14.pct).toBe(80);
    expect(u16).toEqual({ group: 'U16', pct: null, sessions: 0, minutes: 0, competitionMinutes: 0 });
  });
  it('0 % räknas som angivet', () => {
    expect(competitionTotals([s('a', '10:00', '11:00', ['U8'], 0)], ['U8'])[0].pct).toBe(0);
  });
  it('formaterar tid', () => {
    expect(formatDuration(95)).toBe('1 h 35 min');
    expect(formatDuration(120)).toBe('2 h');
    expect(formatDuration(45)).toBe('45 min');
  });
});
