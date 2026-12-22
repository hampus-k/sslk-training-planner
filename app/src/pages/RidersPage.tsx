import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LoginForm } from '../components/LoginForm';
import { api, riderLink, type Group, type Rider } from '../lib/api';
import { useAuth } from '../lib/auth';

/** Tränare: åkare i sina grupper och deras personliga länkar. */
export function RidersPage() {
  const auth = useAuth();
  const [list, setList] = useState<Rider[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [group, setGroup] = useState<Group | ''>('');

  const load = () => api.riders().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (auth.isCoach) load();
  }, [auth.isCoach]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;

  const groups = auth.myGroups;
  const chosenGroup = group || groups[0];

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!chosenGroup) return;
    if (await run(() => api.createRider({ name, group: chosenGroup }), `${name} är tillagd. Skicka den personliga länken till åkaren eller en förälder.`)) setName('');
  };

  const share = async (r: Rider) => {
    const url = riderLink(r);
    const text = `Hej ${r.name}! Här är din personliga länk till SSLK Coachen. Öppna den i telefonen så ser du dina filmer från träningen. Dela inte länken med någon annan.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'SSLK Coachen', text, url });
        return;
      } catch {
        /* avbrutet – kopiera i stället */
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setError(null);
    setNotice(`Länken till ${r.name} är kopierad: ${url}`);
  };

  const rename = (r: Rider) => {
    const n = prompt('Namn', r.name)?.trim();
    if (n && n !== r.name) run(() => api.updateRider(r.id, { name: n, group: r.group }), `Namnet är ändrat till ${n}.`);
  };

  const renew = (r: Rider) => {
    if (confirm(`Skapa en ny länk för ${r.name}? Den gamla slutar fungera, även i telefoner där den redan används.`)) {
      run(() => api.newRiderLink(r.id), `${r.name} har fått en ny länk. Dela den igen.`);
    }
  };

  const remove = (r: Rider) => {
    if (confirm(`Ta bort ${r.name}? Hen tas också bort ur alla filmer.`)) run(() => api.deleteRider(r.id), `${r.name} är borttagen.`);
  };

  const byGroup = new Map<Group, Rider[]>();
  for (const r of list ?? []) byGroup.set(r.group, [...(byGroup.get(r.group) ?? []), r]);

  return (
    <main className="page">
      <div className="toolbar">
        <Link to="/tranare" className="btn btn-ghost btn-small">← Pass</Link>
        <h1 className="page-title">Åkare</h1>
      </div>
      <p className="muted small">
        Varje åkare får en personlig länk. Den som öppnar länken ser sina egna filmer – allt annat i appen fungerar som vanligt utan inloggning.
        Spara bara förnamn (eller förnamn och initial).
      </p>

      {groups.length === 0 ? (
        <p className="alert">Du har inga grupper. Be admin lägga till dig i en grupp.</p>
      ) : (
        <form className="card form" onSubmit={add}>
          <h2>Lägg till åkare</h2>
          <label>Förnamn<input required maxLength={40} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="t.ex. Ella S" /></label>
          <fieldset>
            <legend>Grupp</legend>
            <div className="chips">
              {groups.map((g) => (
                <button key={g} type="button" className={`toggle${chosenGroup === g ? ' on' : ''}`} aria-pressed={chosenGroup === g} onClick={() => setGroup(g)}>{g}</button>
              ))}
            </div>
          </fieldset>
          <button type="submit" className="btn btn-primary">Lägg till</button>
        </form>
      )}

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="alert">{error}</p>}
      {!list && !error && <p className="muted">Hämtar åkare…</p>}
      {list?.length === 0 && <p className="muted">Inga åkare än.</p>}

      {[...byGroup].map(([g, riders]) => (
        <section key={g}>
          <h2 className="section-title">{g} · {riders.length}</h2>
          <ul className="user-rows">
            {riders.map((r) => (
              <li key={r.id} className="card user-row">
                <span className="user-name">{r.name}</span>
                <span className="user-actions">
                  <button className="btn btn-primary btn-small" onClick={() => share(r)}>Dela länk</button>
                  <button className="btn btn-ghost btn-small" onClick={() => rename(r)}>Byt namn</button>
                  <button className="btn btn-ghost btn-small" onClick={() => renew(r)}>Ny länk</button>
                  <button className="btn btn-danger-ghost btn-small" onClick={() => remove(r)}>Ta bort</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
