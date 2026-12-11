import { useState, type FormEvent } from 'react';
import { login } from '../lib/auth';

export function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="page narrow">
      <form className="card form" onSubmit={submit}>
        <h1>Tränarinloggning</h1>
        <p className="muted small">Åkare behöver inte logga in. Inloggning behövs bara för att lägga upp och ändra pass.</p>
        <label>Användarnamn
          <input autoComplete="username" autoCapitalize="none" autoCorrect="off" required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>Lösenord
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Loggar in…' : 'Logga in'}</button>
      </form>
    </main>
  );
}
