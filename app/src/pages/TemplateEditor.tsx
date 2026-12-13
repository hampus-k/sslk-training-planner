import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ExerciseListEditor } from '../components/ExerciseListEditor';
import { LoginForm } from '../components/LoginForm';
import { api, type Exercise, type Template } from '../lib/api';
import { useAuth } from '../lib/auth';

type TemplateInput = Omit<Template, 'id'>;
const empty = (): TemplateInput => ({ title: '', focus: '', description: '', exercises: [] });

/** Admin: skapa eller ändra en passmall (/tranare/mallar/ny eller /tranare/mallar/:id). */
export function TemplateEditor() {
  const { id } = useParams();
  const isNew = id === 'ny';
  const navigate = useNavigate();
  const auth = useAuth();
  const [form, setForm] = useState<TemplateInput | null>(isNew ? empty() : null);
  const [bank, setBank] = useState<Exercise[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.isAdmin) return;
    api.exercises().then(setBank).catch((e: Error) => setError(e.message));
    if (!isNew) {
      api.templates()
        .then((list) => {
          const t = list.find((x) => x.id === id);
          if (!t) throw new Error('Mallen finns inte');
          const { id: _id, ...rest } = t;
          setForm(rest);
        })
        .catch((e: Error) => setError(e.message));
    }
  }, [id, isNew, auth.isAdmin]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  if (!auth.isAdmin) return <main className="page narrow"><p className="alert">Endast admin kan ändra mallar.</p></main>;
  if (!form) return <main className="page">{error ? <p className="alert">{error}</p> : <p className="muted">Hämtar mall…</p>}</main>;

  const set = <K extends keyof TemplateInput>(key: K, value: TemplateInput[K]) => setForm({ ...form, [key]: value });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (isNew) await api.createTemplate(form);
      else await api.updateTemplate(id!, form);
      navigate('/tranare/mallar');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Ta bort mallen "${form.title}"? Pass som redan skapats från den påverkas inte.`)) return;
    try {
      await api.deleteTemplate(id!);
      navigate('/tranare/mallar');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <main className="page editor">
      <div className="toolbar">
        <Link to="/tranare/mallar" className="btn btn-ghost btn-small">← Mallar</Link>
        <h1 className="page-title">{isNew ? 'Ny mall' : 'Ändra mall'}</h1>
      </div>

      <form className="editor-grid" onSubmit={save}>
        <section className="card form">
          <label>Namn på mallen<input required maxLength={100} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="T.ex. Fram–bak friåkning" /></label>
          <label>Fokus (valfritt)<input maxLength={60} value={form.focus} onChange={(e) => set('focus', e.target.value)} placeholder="T.ex. Balanserad och förberedd" /></label>
          <label>Beskrivning<textarea rows={6} maxLength={2000} value={form.description} onChange={(e) => set('description', e.target.value)} /></label>
          <p className="muted small">Beskrivning och övningar kopieras in när en tränare väljer mallen under <em>Nytt pass</em>.</p>
        </section>

        <section className="editor-exercises">
          <ExerciseListEditor value={form.exercises} onChange={(list) => set('exercises', list)} bank={bank} />
          {error && <p className="alert">{error}</p>}
          <div className="form-actions">
            {!isNew && <button type="button" className="btn btn-danger-ghost" onClick={remove}>Ta bort</button>}
            <span className="spacer" />
            <Link className="btn btn-ghost" to="/tranare/mallar">Avbryt</Link>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sparar…' : 'Spara mall'}</button>
          </div>
        </section>
      </form>
    </main>
  );
}
