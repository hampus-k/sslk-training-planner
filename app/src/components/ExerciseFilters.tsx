import type { ReactNode } from 'react';
import { toggleFilter, type ExerciseFilter } from '../lib/api';
import { categoryLabel, useCategories } from '../lib/categories';
import { CategoryDot } from './CategoryChips';

/** Filterknappar för övningsbanken med flerval. Alla tar bort filtret. */
export function ExerciseFilters({ value, onChange, light }: { value: ExerciseFilter; onChange: (f: ExerciseFilter) => void; light?: boolean }) {
  const categories = useCategories();
  const btn = (on: boolean, onClick: () => void, label: ReactNode, key: string) => (
    <button key={key} type="button" className={`filter${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <div className={`filter-row${light ? ' light' : ''}`}>
      {btn(value.length === 0, () => onChange([]), 'Alla', 'alla')}
      {btn(value.includes('banor'), () => onChange(toggleFilter(value, 'banor')), 'Metodiska banor', 'banor')}
      {categories.map((c) =>
        btn(value.includes(c.id), () => onChange(toggleFilter(value, c.id)), <><CategoryDot id={c.id} />{categoryLabel(c.id)}</>, c.id),
      )}
    </div>
  );
}
