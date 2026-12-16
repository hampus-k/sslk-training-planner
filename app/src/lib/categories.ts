import { useEffect, useState } from 'react';
import { api, CATEGORY_COLORS, type Category } from './api';

// Kategorierna delas mellan alla komponenter och hämtas en gång (eller när admin ändrat dem).
let current: Category[] = [];
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function reloadCategories(): Promise<void> {
  loaded = api
    .categories()
    .then((list) => {
      current = list;
      listeners.forEach((l) => l());
    })
    .catch(() => {
      loaded = null; // försök igen nästa gång
    });
  return loaded;
}

/** Kategorins färg (namn i CATEGORY_COLORS); äldre data utan färg får en efter ordningen. */
export function categoryColor(id: string): string {
  const i = current.findIndex((c) => c.id === id);
  if (i < 0) return 'slate';
  return current[i].color ?? CATEGORY_COLORS[i % CATEGORY_COLORS.length].id;
}

/** Namnet på en kategori (id:t om den inte finns, t.ex. innan listan hämtats). */
export const categoryLabel = (id: string) => current.find((c) => c.id === id)?.label ?? id;

/** Kategorierna i visningsordning. Komponenten ritas om när de hämtats eller ändrats. */
export function useCategories(): Category[] {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    if (!loaded) reloadCategories();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return current;
}
