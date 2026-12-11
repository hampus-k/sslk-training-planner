import { useState } from 'react';
import { GROUPS, type Group } from './api';

const KEY = 'sslk-pass.group';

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
