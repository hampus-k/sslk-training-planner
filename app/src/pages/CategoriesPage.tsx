import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LoginForm } from '../components/LoginForm';
import { api, CATEGORY_COLORS, type Category } from '../lib/api';
import { useAuth } from '../lib/auth';
import { categoryColor, reloadCategories, useCategories } from '../lib/categories';

/** Admin lägger till, byter namn på, sorterar och tar bort övningskategorier. */
export function CategoriesPage() {
  const auth = useAuth();
  const list = useCategories();
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  if (!auth.isAdmin) return <main className="page narrow"><p className="alert">Endast admin kan hantera kategorier.</p></main>;

  const run = async (fn: () => Promise<unknown>, done: string): Promise<boolean> => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await fn();
      await reloadCategories();
      setNotice(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const l = label.trim();
    if (l && (await run(() => api.createCategory(l), `${l} är tillagd.`))) setLabel('');
  };

  const rename = (c: Category) => {
    const l = prompt('Nytt namn på kategorin:', c.label)?.trim();
    if (l && l !== c.label) run(() => api.updateCategory(c.id, { label: l }), `${c.label} heter nu ${l}.`);
  };

  const move = (i: number, d: -1 | 1) => {
    const ids = list.map((c) => c.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    run(() => api.orderCategories(ids), 'Ordningen är sparad.');
  };

  const remove = async (c: Category) => {
    let used = 0;
    try {
      used = (await api.exercises()).filter((e) => e.categories.includes(c.id)).length;
    } catch {
      /* visa frågan ändå */
    }
    const note = used ? ` Den tas bort från ${used} övning${used === 1 ? '' : 'ar'} (övningarna finns kvar).` : '';
    if (confirm(`Ta bort kategorin ${c.label}?${note}`)) run(() => api.deleteCategory(c.id), `${c.label} är borttagen.`);
  };

  return (
    <main className="page narrow">
      <div className="toolbar">
        <Link to="/ovningar" className="btn btn-ghost btn-small">← Övningar</Link>
        <h1 className="page-title">Kategorier</h1>
      </div>

      <form className="card form" onSubmit={add}>
        <h2>Ny kategori</h2>
        <label>Namn
          <input required maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="t.ex. Skärning" />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || !label.trim()}>Lägg till</button>
      </form>

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="alert">{error}</p>}

      <p className="muted small">Ordningen här är ordningen på filterknapparna i övningsbanken.</p>
      <ul className="category-rows">
        {list.map((c, i) => (
          <li key={c.id} className="card category-row">
            <span className={`cat-chip cat-${categoryColor(c.id)} category-name`}>{c.label}</span>
            <span className="color-picks" role="group" aria-label={`Färg för ${c.label}`}>
              {CATEGORY_COLORS.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  className={`color-pick cat-${col.id}`}
                  title={col.label}
                  aria-label={col.label}
                  aria-pressed={categoryColor(c.id) === col.id}
                  disabled={busy}
                  onClick={() => run(() => api.updateCategory(c.id, { color: col.id }), `${c.label} är nu ${col.label.toLowerCase()}.`)}
                />
              ))}
            </span>
            <span className="category-actions">
              <button className="btn btn-ghost btn-small" aria-label={`Flytta ${c.label} upp`} disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</button>
              <button className="btn btn-ghost btn-small" aria-label={`Flytta ${c.label} ned`} disabled={busy || i === list.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => rename(c)}>Byt namn</button>
              <button className="btn btn-danger-ghost btn-small" disabled={busy} onClick={() => remove(c)}>Ta bort</button>
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
