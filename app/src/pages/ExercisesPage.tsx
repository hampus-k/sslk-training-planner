import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { IconSearch } from '../components/Icons';
import { CourseChips, CourseDetails, CourseImage } from '../components/CourseView';
import { VideoEmbed } from '../components/VideoEmbed';
import { api, CATEGORIES, categoryLabel, emptyCourse, type Category, type Course, type Exercise, type ExerciseInput } from '../lib/api';
import { useAuth } from '../lib/auth';

/** Övningsbanken. Alla kan titta; tränare kan lägga till och ändra. */
export function ExercisesPage() {
  const { isCoach } = useAuth();
  const [list, setList] = useState<Exercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Category | 'alla' | 'banor'>('alla');
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null);

  const load = () => api.exercises().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list ?? []).filter((e) => (cat === 'alla' || (cat === 'banor' ? e.kind === 'bana' : e.categories.includes(cat))) && (!q || e.name.toLowerCase().includes(q)));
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
        {(['alla', 'banor', ...CATEGORIES.map((c) => c.id)] as const).map((c) => (
          <button key={c} type="button" className={`filter${cat === c ? ' on' : ''}`} aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c === 'alla' ? 'Alla' : c === 'banor' ? 'Metodiska banor' : categoryLabel(c)}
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
            {e.kind === 'bana' ? <CourseImage exercise={e} /> : <VideoEmbed youtubeId={e.youtubeId} title={e.name} />}
            <div className="exercise-body">
              {e.kind === 'bana' && <CourseChips exercise={e} />}
              <h3>{e.name}</h3>
              <p className="muted small">{e.categories.map(categoryLabel).join(' · ')}</p>
              {e.description && <p className="prewrap">{e.description}</p>}
              {e.kind === 'bana' && (
                <details className="course-more">
                  <summary>Så gör du</summary>
                  <CourseDetails exercise={e} />
                </details>
              )}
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
    kind: exercise?.kind === 'bana' ? 'bana' : 'video',
    youtube: exercise?.youtubeId ? `https://www.youtube.com/watch?v=${exercise.youtubeId}` : '',
    course: exercise?.course ?? emptyCourse(),
    categories: exercise?.categories ?? [],
    description: exercise?.description ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const course = form.course ?? emptyCourse();
  const setCourse = (k: keyof Course, v: string) => setForm((f) => ({ ...f, course: { ...(f.course ?? emptyCourse()), [k]: v } }));
  const isBana = form.kind === 'bana';

  const toggleCat = (c: Category) =>
    setForm((f) => ({ ...f, categories: f.categories.includes(c) ? f.categories.filter((x) => x !== c) : [...f.categories, c] }));

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = isBana ? { ...form, youtube: '' } : { ...form, course: undefined };
      if (exercise) await api.updateExercise(exercise.id, body);
      else await api.createExercise(body);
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
      <h2>{exercise ? (isBana ? 'Ändra bana' : 'Ändra övning') : 'Ny övning'}</h2>
      {!exercise && (
        <fieldset>
          <legend>Typ</legend>
          <div className="chips">
            <button type="button" className={`toggle${!isBana ? ' on' : ''}`} aria-pressed={!isBana} onClick={() => setForm({ ...form, kind: 'video' })}>Video</button>
            <button type="button" className={`toggle${isBana ? ' on' : ''}`} aria-pressed={isBana} onClick={() => setForm({ ...form, kind: 'bana' })}>Metodisk bana</button>
          </div>
        </fieldset>
      )}
      <label>Namn<input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      {!isBana && (
        <label>YouTube-länk<input required inputMode="url" value={form.youtube} onChange={(e) => setForm({ ...form, youtube: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" /></label>
      )}
      {isBana && (
        <>
          <div className="grid-2">
            <label>Ålder<input maxLength={40} value={course.age} onChange={(e) => setCourse('age', e.target.value)} placeholder="T.ex. 9–16 år" /></label>
            <label>Nivå<input maxLength={40} value={course.level} onChange={(e) => setCourse('level', e.target.value)} placeholder="T.ex. Fortsättning" /></label>
          </div>
          <label>Fokus<input maxLength={100} value={course.focus} onChange={(e) => setCourse('focus', e.target.value)} placeholder="T.ex. Balans, sidorörelser" /></label>
          <label>Så sätter du banan<textarea required rows={3} maxLength={1000} value={course.setup} onChange={(e) => setCourse('setup', e.target.value)} /></label>
          <label>Uppgift<textarea rows={2} maxLength={1000} value={course.task} onChange={(e) => setCourse('task', e.target.value)} /></label>
          <label>Syfte<textarea rows={2} maxLength={1000} value={course.purpose} onChange={(e) => setCourse('purpose', e.target.value)} /></label>
          <label>Utmana<textarea rows={2} maxLength={1000} value={course.challenge} onChange={(e) => setCourse('challenge', e.target.value)} /></label>
          <label>Bild (länk till skiss på Kunskapsarenan)
            <input inputMode="url" value={course.image} onChange={(e) => setCourse('image', e.target.value)} placeholder="https://cms.kunskapsarenan.se/…" />
          </label>
        </>
      )}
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
