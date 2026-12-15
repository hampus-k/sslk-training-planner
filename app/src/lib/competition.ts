import type { Group, Session } from './api';

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const sessionMinutes = (s: Pick<Session, 'start' | 'end'>) => Math.max(0, minutes(s.end) - minutes(s.start));

export interface CompetitionTotal {
  group: Group;
  /** Viktat på passens längd, 0–100 (null om inget pass har procent angiven) */
  pct: number | null;
  /** Antal pass med procent angiven */
  sessions: number;
  /** Total träningstid i de passen */
  minutes: number;
  /** Tid i tävlingslik bana */
  competitionMinutes: number;
}

/**
 * Andel tävlingslik bana per grupp: summan av (procent × passets längd) delat med
 * passens sammanlagda längd. Pass utan angiven procent räknas inte.
 */
export function competitionTotals(sessions: Session[], groups: readonly Group[]): CompetitionTotal[] {
  return groups.map((group) => {
    let total = 0;
    let comp = 0;
    let n = 0;
    for (const s of sessions) {
      if (s.competitionPct === undefined || !s.groups.includes(group)) continue;
      const m = sessionMinutes(s);
      total += m;
      comp += (m * s.competitionPct) / 100;
      n++;
    }
    return { group, pct: total > 0 ? Math.round((comp / total) * 100) : null, sessions: n, minutes: total, competitionMinutes: Math.round(comp) };
  });
}

/** 95 min → "1 h 35 min" */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}
