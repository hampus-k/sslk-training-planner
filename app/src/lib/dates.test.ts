import { describe, expect, it } from 'vitest';
import type { Session } from './api';
import { dayOfMonth, isUpcoming, nearestSession, nowInSweden, pastByMonth, seasonStartDate, stripSessions, weekdayShort } from './dates';

const s = (id: string, date: string, start = '09:30', end = '11:30'): Session => ({
  id, date, start, end, place: '', groups: ['U14'], title: id, description: '', exercises: [], published: true,
});

describe('närmaste pass', () => {
  const list = [s('a', '2026-12-10'), s('b', '2026-12-12'), s('c', '2026-12-12', '17:00', '19:00'), s('d', '2026-12-19')];

  it('väljer första passet som inte har slutat', () => {
    expect(nearestSession(list, { date: '2026-12-11', time: '20:00' })?.id).toBe('b');
    expect(nearestSession(list, { date: '2026-12-12', time: '10:00' })?.id).toBe('b');
    expect(nearestSession(list, { date: '2026-12-12', time: '11:30' })?.id).toBe('c');
  });

  it('visar senaste passet om inget kommande finns', () => {
    expect(nearestSession(list, { date: '2027-01-01', time: '00:00' })?.id).toBe('d');
    expect(isUpcoming(list[3], { date: '2027-01-01', time: '00:00' })).toBe(false);
  });

  it('räknar i svensk tid', () => {
    // 23:30 UTC den 11 dec är 00:30 den 12 dec i Sverige.
    expect(nowInSweden(new Date('2026-12-11T23:30:00Z'))).toEqual({ date: '2026-12-12', time: '00:30' });
  });

  it('formaterar datum', () => {
    expect(weekdayShort('2026-12-12')).toBe('LÖR');
    expect(dayOfMonth('2026-12-05')).toBe('5');
  });
});

describe('tidigare pass', () => {
  const list = [s('nov', '2026-11-28'), s('d1', '2026-12-05'), s('d2', '2026-12-12'), s('d3', '2026-12-19'), s('ny', '2026-12-22')];
  const now = { date: '2026-12-21', time: '10:00' };

  it('säsongen börjar 1 augusti', () => {
    expect(seasonStartDate('2026-12-21')).toBe('2026-08-01');
    expect(seasonStartDate('2027-03-01')).toBe('2026-08-01');
    expect(seasonStartDate('2026-08-01')).toBe('2026-08-01');
    expect(seasonStartDate('2026-07-31')).toBe('2025-08-01');
  });

  it('datumraden visar senaste passerade och kommande', () => {
    expect(stripSessions(list, undefined, now).map((x) => x.id)).toEqual(['d3', 'ny']);
  });

  it('ett valt äldre pass syns i datumraden', () => {
    expect(stripSessions(list, 'd1', now).map((x) => x.id)).toEqual(['d1', 'd3', 'ny']);
  });

  it('listar passerade pass nyast först per månad', () => {
    expect(pastByMonth(list, now)).toEqual([
      { month: 'DECEMBER', sessions: [list[3], list[2], list[1]] },
      { month: 'NOVEMBER', sessions: [list[0]] },
    ]);
  });
});
