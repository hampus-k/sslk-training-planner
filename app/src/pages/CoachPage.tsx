import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Session } from '../lib/api';
import { LoginForm } from '../components/LoginForm';
import { logout, useAuth } from '../lib/auth';
import { isUpcoming, longDate } from '../lib/dates';

export function CoachPage() {
  const auth = useAuth();
  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  return <SessionList user={auth.user.username} isAdmin={auth.isAdmin} />;
}

function SessionList({ user, isAdmin }: { user: string; isAdmin: boolean }) {
  const [list, setList] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    api.sessions().then(setList).catch((e: Error) => setError(e.message));
  }, []);

  const upcoming = list?.filter((s) => isUpcoming(s)) ?? [];
  const past = (list?.filter((s) => !isUpcoming(s)) ?? []).reverse();

  return (
    <main className="page">
      <div className="toolbar">
        <h1 className="page-title">Pass</h1>
        <span className="toolbar-actions">
          {isAdmin && <Link className="btn btn-ghost" to="/tranare/anvandare">Användare</Link>}
          <Link className="btn btn-primary" to="/tranare/pass/ny">Nytt pass</Link>
        </span>
      </div>
      {error && <p className="alert">{error}</p>}
      {!list && !error && <p className="muted">Hämtar pass…</p>}
      {list && upcoming.length === 0 && <p className="muted">Inga kommande pass. Skapa ett nytt!</p>}
      <ul className="session-rows">
        {upcoming.map((s) => <SessionRow key={s.id} s={s} />)}
      </ul>
      {past.length > 0 && (
        <>
          <button className="btn btn-ghost btn-small" onClick={() => setShowPast((v) => !v)}>
            {showPast ? 'Dölj' : 'Visa'} tidigare pass ({past.length})
          </button>
          {showPast && <ul className="session-rows past">{past.map((s) => <SessionRow key={s.id} s={s} />)}</ul>}
        </>
      )}
      <p className="muted small footer-note">
        Inloggad som <strong>{user}</strong>{isAdmin && ' (admin)'} ·{' '}
        <button type="button" className="link-btn" onClick={logout}>Logga ut</button>
      </p>
    </main>
  );
}

function SessionRow({ s }: { s: Session }) {
  return (
    <li>
      <Link className="card session-row" to={`/tranare/pass/${s.id}`}>
        <span className="sr-date">{longDate(s.date)} · {s.start}</span>
        <span className="sr-title">{s.title}</span>
        <span className="sr-meta">
          {s.groups.join(', ')} · {s.exercises.length} övningar
          {!s.published && <span className="chip chip-grey">UTKAST</span>}
        </span>
      </Link>
    </li>
  );
}
