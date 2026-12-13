import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, type Category, type Exercise } from '../lib/api';
import { categoryLabel } from '../lib/api';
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
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Category | 'alla' | 'banor'>('alla');
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter(
      (e) => (cat === 'alla' || (cat === 'banor' ? e.kind === 'bana' : e.categories.includes(cat))) && (!q || e.name.toLowerCase().includes(q)),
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
          {(['alla', 'banor', ...CATEGORIES.map((c) => c.id)] as const).map((c) => (
            <button key={c} type="button" className={`filter${cat === c ? ' on' : ''}`} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c === 'alla' ? 'Alla' : c === 'banor' ? 'Metodiska banor' : categoryLabel(c)}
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
                {e.kind === 'bana' && `Metodisk bana · ${e.course?.age ?? ''} · `}{e.categories.map(categoryLabel).join(' · ') || 'Ingen kategori'}
                {alreadySelected.includes(e.id) && ' · redan i passet'}
              </span>
            </span>
            <input type="checkbox" checked={picked.includes(e.id)} onChange={() => toggle(e.id)} />
          </label>
        ))}
      </div>
    </dialog>
  );
}
