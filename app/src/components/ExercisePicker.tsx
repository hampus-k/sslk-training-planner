import { useEffect, useMemo, useRef, useState } from 'react';
import { matchesFilter, type Exercise, type ExerciseFilter } from '../lib/api';
import { categoryLabel, useCategories } from '../lib/categories';
import { CategoryChips, CategoryDot } from './CategoryChips';
import { ExerciseDescription } from './ExerciseDescription';
import { IconSearch } from './Icons';
import { Thumb } from './VideoEmbed';

interface Props {
  exercises: Exercise[];
  alreadySelected: string[];
  onDone: (ids: string[]) => void;
  onCancel: () => void;
}

/** Helskärmsdialog för att välja övningar ur banken. */
export function ExercisePicker({ exercises, alreadySelected, onDone, onCancel }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const categories = useCategories();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<ExerciseFilter>('alla');
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter(
      (e) => matchesFilter(e, cat) && (!q || e.name.toLowerCase().includes(q)),
    );
  }, [exercises, query, cat]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <dialog ref={dialogRef} className="picker" onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <header className="picker-head">
        <div className="row">
          <button type="button" className="link-light" onClick={onCancel}>Avbryt</button>
          <h2>ÖVNINGSBANK</h2>
          <button type="button" className="link-light strong" onClick={() => onDone(picked)}>
            Lägg till{picked.length ? ` (${picked.length})` : ''}
          </button>
        </div>
        <label className="search">
          <span className="sr-only">Sök övning</span>
          <IconSearch />
          <input type="search" placeholder="Sök övning…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="filter-row">
          {['alla', 'banor', ...categories.map((c) => c.id)].map((c) => (
            <button key={c} type="button" className={`filter${cat === c ? ' on' : ''}`} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c === 'alla' ? 'Alla' : c === 'banor' ? 'Metodiska banor' : <><CategoryDot id={c} />{categoryLabel(c)}</>}
            </button>
          ))}
        </div>
      </header>
      <div className="picker-list">
        {visible.length === 0 && <p className="empty">Inga övningar matchar.</p>}
        {visible.map((e) => (
          <label key={e.id} className="pick-row">
            <Thumb exercise={e} />
            <span className="pick-text">
              <span className="pick-name">{e.name}</span>
              <span className="pick-cats">
                {e.kind === 'bana' ? `Metodisk bana · ${e.course?.age ?? ''}` : <CategoryChips ids={e.categories} small />}
                {e.kind !== 'bana' && e.categories.length === 0 && 'Ingen kategori'}
                {alreadySelected.includes(e.id) && <span className="pick-already">redan i passet</span>}
              </span>
              {e.kind !== 'bana' && <ExerciseDescription text={e.description} />}
            </span>
            <input type="checkbox" checked={picked.includes(e.id)} onChange={() => toggle(e.id)} />
          </label>
        ))}
      </div>
    </dialog>
  );
}
