import { categoryColor, categoryLabel, useCategories } from '../lib/categories';

/** Färgade kategorietiketter för en övning. */
export function CategoryChips({ ids, small = false }: { ids: string[]; small?: boolean }) {
  useCategories();
  if (ids.length === 0) return null;
  return (
    <span className={`cat-chips${small ? ' small' : ''}`}>
      {ids.map((id) => (
        <span key={id} className={`cat-chip cat-${categoryColor(id)}`}>{categoryLabel(id)}</span>
      ))}
    </span>
  );
}

/** Liten färgprick (i filterknappar). */
export function CategoryDot({ id }: { id: string }) {
  return <span className={`cat-dot cat-${categoryColor(id)}`} aria-hidden="true" />;
}
