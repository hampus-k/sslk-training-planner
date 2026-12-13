import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoginForm } from '../components/LoginForm';
import { api, type Exercise, type Template } from '../lib/api';
import { useAuth } from '../lib/auth';

/** Admin: se och ta bort passmallar. Nya mallar skapas från passredigeraren ("Spara som mall"). */
export function TemplatesPage() {
  const auth = useAuth();
  const [list, setList] = useState<Template[] | null>(null);
  const [bank, setBank] = useState<Exercise[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = () => api.templates().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (!auth.isAdmin) return;
    load();
    api.exercises().then(setBank).catch(() => setBank([]));
  }, [auth.isAdmin]);

  const names = useMemo(() => new Map(bank.map((e) => [e.id, e.name])), [bank]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  if (!auth.isAdmin) return <main className="page narrow"><p className="alert">Endast admin kan hantera mallar.</p></main>;

  const remove = async (t: Template) => {
    if (!confirm(`Ta bort mallen "${t.title}"? Pass som redan skapats från den påverkas inte.`)) return;
    setError(null);
    setNotice(null);
    try {
      await api.deleteTemplate(t.id);
      setNotice(`Mallen "${t.title}" är borttagen.`);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <main className="page">
      <div className="toolbar">
        <Link to="/tranare" className="btn btn-ghost btn-small">← Pass</Link>
        <h1 className="page-title">Mallar</h1>
      </div>

      <div className="card form">
        <h2>Ny mall</h2>
        <p className="muted">
          Bygg ett pass med beskrivning, övningar och texter och tryck <strong>Spara som mall</strong> längst ner.
          Passet behöver inte sparas.
        </p>
        <Link className="btn btn-primary" to="/tranare/pass/ny">Skapa mall från nytt pass</Link>
      </div>

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="alert">{error}</p>}
      {!list && !error && <p className="muted">Hämtar mallar…</p>}
      {list?.length === 0 && <p className="muted">Inga mallar ännu.</p>}

      <ul className="user-rows">
        {list?.map((t) => (
          <li key={t.id} className="card tpl-row">
            <div className="tpl-head">
              <span className="tpl-title">{t.title}</span>
              <span className="user-actions">
                {t.focus && <span className="chip chip-blue">{t.focus}</span>}
                <button className="btn btn-danger-ghost btn-small" onClick={() => remove(t)}>Ta bort</button>
              </span>
            </div>
            {t.description && <p className="muted small" style={{ margin: 0 }}>{t.description}</p>}
            <ol className="tpl-ex">
              {t.exercises.map((e, i) => <li key={`${e.exerciseId}-${i}`}>{names.get(e.exerciseId) ?? e.exerciseId}</li>)}
            </ol>
          </li>
        ))}
      </ul>
    </main>
  );
}
