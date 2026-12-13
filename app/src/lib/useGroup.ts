import { useState } from 'react';
import { GROUPS, type Group } from './api';

const KEY = 'sslk-pass.group';

/** Gruppadress som /u14 eller /U14 → 'U14'. */
export function groupFromPath(slug: string | undefined): Group | null {
  const g = (slug ?? '').toUpperCase();
  return (GROUPS as readonly string[]).includes(g) ? (g as Group) : null;
}

export const groupPath = (g: Group) => `/${g.toLowerCase()}`;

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
