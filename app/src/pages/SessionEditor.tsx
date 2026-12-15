import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ExerciseListEditor } from '../components/ExerciseListEditor';
import { api, GROUPS, type Exercise, type Group, type SessionInput, type Template } from '../lib/api';
import { LoginForm } from '../components/LoginForm';
import { useAuth } from '../lib/auth';
import { nowInSweden } from '../lib/dates';

const empty = (groups: Group[]): SessionInput => ({
  date: nowInSweden().date,
  start: '17:30',
  end: '19:30',
  place: 'Södra berget',
  groups,
  title: '',
  description: '',
  exercises: [],
  published: false,
});

export function SessionEditor() {
  const { id } = useParams();
  const isNew = id === 'ny';
  const navigate = useNavigate();
  const auth = useAuth();

  const [form, setForm] = useState<SessionInput | null>(isNew ? empty(auth.myGroups.slice(0, 1)) : null);
  // Grupperna passet hade när det öppnades – avgör om tränaren får ändra det.
  const [originalGroups, setOriginalGroups] = useState<Group[]>([]);
  const [bank, setBank] = useState<Exercise[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.isCoach) return;
    api.exercises().then(setBank).catch((e: Error) => setError(e.message));
    if (isNew) api.templates().then(setTemplates).catch(() => setTemplates([]));
    else if (id) {
      api.session(id)
        .then(({ id: _id, ...rest }) => {
          setForm(rest);
          setOriginalGroups(rest.groups);
        })
        .catch((e: Error) => setError(e.message));
    }
  }, [id, isNew, auth.isCoach]);

  // Om inloggningen laddades efter att formuläret skapades: förvälj tränarens första grupp.
  const firstGroup = auth.myGroups[0];
  useEffect(() => {
    if (isNew && firstGroup) setForm((f) => (f && f.groups.length === 0 ? { ...f, groups: [firstGroup] } : f));
  }, [isNew, firstGroup]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.isCoach) return <LoginForm />;
  if (!form) return <main className="page">{error ? <p className="alert">{error}</p> : <p className="muted">Hämtar pass…</p>}</main>;

  const mine = (g: Group) => auth.myGroups.includes(g);
  const readOnly = !isNew && !originalGroups.every(mine);
  // Visa tränarens grupper, plus ev. andra grupper som redan finns på passet (låsta).
  const shownGroups = GROUPS.filter((g) => mine(g) || form.groups.includes(g));

  const set = <K extends keyof SessionInput>(key: K, value: SessionInput[K]) => setForm({ ...form, [key]: value });

  const toggleGroup = (g: Group) =>
    set('groups', form.groups.includes(g) ? form.groups.filter((x) => x !== g) : GROUPS.filter((x) => x === g || form.groups.includes(x)));


  const applyTemplate = (tid: string) => {
    const t = templates.find((x) => x.id === tid);
    if (!t) return;
    setForm({ ...form, title: form.title || t.title, description: t.description, exercises: t.exercises.map((e) => ({ ...e })) });
  };

  const save = async (published: boolean, ev?: FormEvent) => {
    ev?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { ...form, published };
      if (isNew) await api.createSession(body);
      else await api.updateSession(id!, body);
      navigate('/tranare');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (isNew || !confirm('Ta bort passet? Det går inte att ångra.')) return;
    try {
      await api.deleteSession(id!);
      navigate('/tranare');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <main className="page editor">
      <div className="toolbar">
        <Link to="/tranare" className="btn btn-ghost btn-small">← Pass</Link>
        <h1 className="page-title">{isNew ? 'Nytt pass' : 'Ändra pass'}</h1>
      </div>

      {readOnly && (
        <p className="alert">
          Passet gäller {originalGroups.join(', ')} och du kan bara ändra pass för dina grupper ({auth.myGroups.join(', ') || 'inga'}).
        </p>
      )}

      <form className="editor-grid" onSubmit={(e) => save(true, e)}>
        <fieldset className="editor-fieldset" disabled={readOnly}>
        <section className="card form">
          {isNew && templates.length > 0 && (
            <label>Utgå från mall
              <select defaultValue="" onChange={(e) => applyTemplate(e.target.value)}>
                <option value="">Ingen mall</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.title}{t.focus && ` (${t.focus})`}</option>)}
              </select>
            </label>
          )}
          <div className="grid-3">
            <label>Datum<input type="date" required value={form.date} onChange={(e) => set('date', e.target.value)} /></label>
            <label>Start<input type="time" required value={form.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label>Slut<input type="time" required value={form.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
          <label>Plats<input maxLength={80} value={form.place} onChange={(e) => set('place', e.target.value)} /></label>
          <fieldset>
            <legend>Grupper</legend>
            <div className="chips">
              {shownGroups.map((g) => (
                <button key={g} type="button" className={`toggle${form.groups.includes(g) ? ' on' : ''}`} aria-pressed={form.groups.includes(g)} disabled={!mine(g)} onClick={() => toggleGroup(g)}>{g}</button>
              ))}
            </div>
            {shownGroups.length === 0 && <p className="alert">Du har inga grupper. Be admin lägga till dig i en grupp.</p>}
          </fieldset>
          <label>Rubrik<input required maxLength={100} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="T.ex. Fram–bak: friåkning och kortkäpp" /></label>
          <label>Kort beskrivning<textarea rows={4} maxLength={2000} value={form.description} onChange={(e) => set('description', e.target.value)} /></label>
          <label className="pct-field">Tävlingslik bana (%)
            <span className="pct-input">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                step={1}
                value={form.competitionPct ?? ''}
                onChange={(e) => set('competitionPct', e.target.value === '' ? undefined : Math.min(100, Math.max(0, Math.round(Number(e.target.value)))))}
                placeholder="0–100"
              />
              <span aria-hidden="true">%</span>
            </span>
            <span className="hint">Hur stor del av passet som var i tävlingslik bana. Syns bara för tränare.</span>
          </label>
        </section>

        <section className="editor-exercises">
          <ExerciseListEditor value={form.exercises} onChange={(list) => set('exercises', list)} bank={bank} />

          {error && <p className="alert">{error}</p>}
          {notice && <p className="notice">{notice}</p>}
          <div className="form-actions">
            {!isNew && <button type="button" className="btn btn-danger-ghost" onClick={remove}>Ta bort</button>}
            {!isNew && <Link className="btn btn-ghost" to={`/tranare/filmer?pass=${id}`}>Filmer</Link>}
            <span className="spacer" />
            {auth.isAdmin && (
              <button type="button" className="btn btn-ghost" disabled={form.exercises.length === 0} onClick={() => setSavingTemplate(true)}>
                Spara som mall
              </button>
            )}
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => save(false)}>Spara utkast</button>
            <button type="submit" className="btn btn-primary" disabled={busy || form.groups.length === 0 || !form.groups.every(mine)}>
              {busy ? 'Sparar…' : form.published ? 'Spara' : 'Publicera'}
            </button>
          </div>
        </section>
        </fieldset>
      </form>

      {savingTemplate && (
        <SaveTemplateDialog
          form={form}
          onClose={() => setSavingTemplate(false)}
          onSaved={(t) => {
            setSavingTemplate(false);
            setNotice(`Mallen "${t.title}" är sparad och finns nu i listan när man skapar pass.`);
            setTemplates((list) => [...list, t].sort((a, b) => a.title.localeCompare(b.title, 'sv')));
          }}
        />
      )}

    </main>
  );
}

/** Admin: spara passets rubrik, beskrivning och övningar (med texter) som en ny mall. */
function SaveTemplateDialog({ form, onClose, onSaved }: { form: SessionInput; onClose: () => void; onSaved: (t: Template) => void }) {
  const [title, setTitle] = useState(form.title);
  const [focus, setFocus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const t = await api.createTemplate({ title, focus, description: form.description, exercises: form.exercises });
      onSaved(t);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dialog-backdrop" role="dialog" aria-modal="true" aria-label="Spara som mall" onClick={onClose}>
      <form className="card form dialog-small" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h2>Spara som mall</h2>
        <p className="muted small">Mallen får passets beskrivning och {form.exercises.length} övningar med sina texter. Datum, tid och grupper sparas inte.</p>
        <label>Namn på mallen<input required autoFocus maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Fokus (valfritt)<input maxLength={60} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="T.ex. Fram–bak" /></label>
        {error && <p className="alert">{error}</p>}
        <div className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Avbryt</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sparar…' : 'Spara mall'}</button>
        </div>
      </form>
    </div>
  );
}
