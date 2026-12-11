import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { IconSearch } from '../components/Icons';
import { VideoEmbed } from '../components/VideoEmbed';
import { api, CATEGORIES, categoryLabel, type Category, type Exercise, type ExerciseInput } from '../lib/api';
import { useAuth } from '../lib/auth';

/** Övningsbanken. Alla kan titta; tränare kan lägga till och ändra. */
export function ExercisesPage() {
  const { isCoach } = useAuth();
  const [list, setList] = useState<Exercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Category | 'alla'>('alla');
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null);

  const load = () => api.exercises().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list ?? []).filter((e) => (cat === 'alla' || e.categories.includes(cat)) && (!q || e.name.toLowerCase().includes(q)));
  }, [list, query, cat]);

  return (
    <main className="page">
      <div className="toolbar">
        <h1 className="page-title">Övningsbank</h1>
        {isCoach && <button className="btn btn-primary" onClick={() => setEditing('new')}>Ny övning</button>}
      </div>
      <label className="search search-light">
        <span className="sr-only">Sök övning</span>
        <IconSearch />
        <input type="search" placeholder="Sök övning…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="filter-row light">
        {(['alla', ...CATEGORIES.map((c) => c.id)] as const).map((c) => (
          <button key={c} type="button" className={`filter${cat === c ? ' on' : ''}`} aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c === 'alla' ? 'Alla' : categoryLabel(c)}
          </button>
        ))}
      </div>

      {editing && (
        <ExerciseForm
          exercise={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}

      {error && <p className="alert">{error}</p>}
      {!list && !error && <p className="muted">Hämtar övningar…</p>}
      <div className="exercise-grid">
        {visible.map((e) => (
          <article key={e.id} className="card exercise">
            <VideoEmbed youtubeId={e.youtubeId} title={e.name} />
            <div className="exercise-body">
              <h3>{e.name}</h3>
              <p className="muted small">{e.categories.map(categoryLabel).join(' · ')}</p>
              {e.description && <p className="prewrap">{e.description}</p>}
              {isCoach && (
                <button className="btn btn-ghost btn-small" onClick={() => setEditing(e)}>
                  {e.needsName ? 'Namnge övningen' : 'Ändra'}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

function ExerciseForm({ exercise, onClose, onSaved }: { exercise: Exercise | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<ExerciseInput>({
    name: exercise && !exercise.needsName ? exercise.name : '',
    youtube: exercise ? `https://www.youtube.com/watch?v=${exercise.youtubeId}` : '',
    categories: exercise?.categories ?? [],
    description: exercise?.description ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleCat = (c: Category) =>
    setForm((f) => ({ ...f, categories: f.categories.includes(c) ? f.categories.filter((x) => x !== c) : [...f.categories, c] }));

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (exercise) await api.updateExercise(exercise.id, form);
      else await api.createExercise(form);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!exercise || !confirm(`Ta bort "${exercise.name}"?`)) return;
    try {
      await api.deleteExercise(exercise.id);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h2>{exercise ? 'Ändra övning' : 'Ny övning'}</h2>
      <label>Namn<input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label>YouTube-länk<input required inputMode="url" value={form.youtube} onChange={(e) => setForm({ ...form, youtube: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" /></label>
      <fieldset>
        <legend>Kategorier</legend>
        <div className="chips">
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={`toggle${form.categories.includes(c.id) ? ' on' : ''}`} aria-pressed={form.categories.includes(c.id)} onClick={() => toggleCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>
      <label>Beskrivning<textarea rows={3} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      {error && <p className="alert">{error}</p>}
      <div className="form-actions">
        {exercise && <button type="button" className="btn btn-danger-ghost" onClick={remove}>Ta bort</button>}
        <span className="spacer" />
        <button type="button" className="btn btn-ghost" onClick={onClose}>Avbryt</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sparar…' : 'Spara'}</button>
      </div>
    </form>
  );
}
