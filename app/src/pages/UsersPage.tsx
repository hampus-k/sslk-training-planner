import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LoginForm } from '../components/LoginForm';
import { api, type Role, type UserInfo } from '../lib/api';
import { useAuth } from '../lib/auth';

const roleLabel = (r: Role) => (r === 'admin' ? 'Admin' : 'Tränare');

/** Admin lägger till, tar bort och byter lösenord på användare. */
export function UsersPage() {
  const auth = useAuth();
  const [list, setList] = useState<UserInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = () => api.users().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (auth.isAdmin) load();
  }, [auth.isAdmin]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  if (!auth.isAdmin) return <main className="page narrow"><p className="alert">Endast admin kan hantera användare.</p></main>;

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(done);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const resetPassword = (u: UserInfo) => {
    const pw = prompt(`Nytt lösenord för ${u.username} (minst 6 tecken):`);
    if (pw) run(() => api.updateUser(u.username, { password: pw }), `Lösenordet för ${u.username} är ändrat.`);
  };

  const toggleRole = (u: UserInfo) => {
    const role: Role = u.role === 'admin' ? 'tranare' : 'admin';
    run(() => api.updateUser(u.username, { role }), `${u.username} är nu ${roleLabel(role).toLowerCase()}.`);
  };

  const remove = (u: UserInfo) => {
    if (confirm(`Ta bort ${u.username}? Hen kan inte logga in längre.`)) {
      run(() => api.deleteUser(u.username), `${u.username} är borttagen.`);
    }
  };

  return (
    <main className="page">
      <div className="toolbar">
        <Link to="/tranare" className="btn btn-ghost btn-small">← Pass</Link>
        <h1 className="page-title">Användare</h1>
      </div>

      <NewUserForm onCreate={(u) => run(() => api.createUser(u), `${u.username} är tillagd. Skicka användarnamn och lösenord till hen.`)} />

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="alert">{error}</p>}
      {!list && !error && <p className="muted">Hämtar användare…</p>}

      <ul className="user-rows">
        {list?.map((u) => {
          const me = u.username === auth.user!.username;
          return (
            <li key={u.username} className="card user-row">
              <div className="user-info">
                <span className="user-name">{u.username}{me && ' (du)'}</span>
                <span className={`chip ${u.role === 'admin' ? 'chip-red' : 'chip-blue'}`}>{roleLabel(u.role)}</span>
              </div>
              <div className="user-actions">
                <button className="btn btn-ghost btn-small" onClick={() => resetPassword(u)}>Nytt lösenord</button>
                {!me && <button className="btn btn-ghost btn-small" onClick={() => toggleRole(u)}>Gör till {u.role === 'admin' ? 'tränare' : 'admin'}</button>}
                {!me && <button className="btn btn-danger-ghost btn-small" onClick={() => remove(u)}>Ta bort</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

function NewUserForm({ onCreate }: { onCreate: (u: { username: string; password: string; role: Role }) => Promise<void> }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('tranare');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await onCreate({ username, password, role });
    setUsername('');
    setPassword('');
    setRole('tranare');
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Lägg till användare</h2>
      <div className="grid-2">
        <label>Användarnamn
          <input required autoCapitalize="none" autoCorrect="off" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="t.ex. anna" />
        </label>
        <label>Lösenord
          <input required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="minst 6 tecken" />
        </label>
      </div>
      <fieldset>
        <legend>Roll</legend>
        <div className="chips">
          {(['tranare', 'admin'] as Role[]).map((r) => (
            <button key={r} type="button" className={`toggle${role === r ? ' on' : ''}`} aria-pressed={role === r} onClick={() => setRole(r)}>{roleLabel(r)}</button>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="btn btn-primary">Lägg till</button>
    </form>
  );
}
