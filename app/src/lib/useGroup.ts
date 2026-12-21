import { useState } from 'react';
import { GROUPS, type Group } from './api';

const KEY = 'sslk-pass.group';

/** Gruppadress som /u14 eller /U14 → 'U14'. */
export function groupFromPath(slug: string | undefined): Group | null {
  const g = (slug ?? '').toUpperCase();
  return (GROUPS as readonly string[]).includes(g) ? (g as Group) : null;
}

export const groupPath = (g: Group) => `/${g.toLowerCase()}`;

/**
 * Gruppen som Pass ska öppnas på för en inloggad tränare/gruppadmin: den första egna gruppen.
 * null = ingen egen grupp att utgå från (ej inloggad, eller admin med alla grupper) – då gäller sparat val.
 */
export function coachGroup(a: { isCoach: boolean; allGroups: boolean; myGroups: readonly Group[] }): Group | null {
  if (!a.isCoach || a.allGroups) return null;
  return GROUPS.find((g) => a.myGroups.includes(g)) ?? null;
}

/** Åkarens grupp sparas bara i webbläsaren. Inga personuppgifter lämnar telefonen. */
export function useGroup(): [Group, (g: Group) => void] {
  const [group, setGroup] = useState<Group>(() => {
    const saved = localStorage.getItem(KEY);
    return (GROUPS as readonly string[]).includes(saved ?? '') ? (saved as Group) : 'U14';
  });
  return [
    group,
    (g) => {
      localStorage.setItem(KEY, g);
      setGroup(g);
    },
  ];
}
