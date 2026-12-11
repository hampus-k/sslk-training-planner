import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Session } from '../lib/api';
import { loginUrl, logoutUrl, useAuth } from '../lib/auth';
import { isUpcoming, longDate } from '../lib/dates';

export function CoachPage() {
  const auth = useAuth();
  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.isCoach) return <LoginPrompt signedInAs={auth.user?.userDetails} />;
  return <SessionList user={auth.user!.userDetails} />;
}

function LoginPrompt({ signedInAs }: { signedInAs?: string }) {
  return (
    <main className="page narrow">
      <div className="card form">
        <h1>Tränarinloggning</h1>
        {signedInAs ? (
          <>
            <p>Du är inloggad som <strong>{signedInAs}</strong> men har inte tränarbehörighet ännu. Be en administratör skicka en inbjudan med rollen <code>tranare</code>.</p>
            <a className="btn btn-ghost" href={logoutUrl}>Logga ut</a>
          </>
        ) : (
          <>
            <p>Logga in för att lägga upp och ändra pass. Åkare behöver inte logga in.</p>
            <a className="btn btn-primary" href={loginUrl('aad')}>Logga in med Microsoft</a>
            <a className="btn btn-ghost" href={loginUrl('github')}>Logga in med GitHub</a>
          </>
        )}
      </div>
    </main>
  );
}

function SessionList({ user }: { user: string }) {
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
        <Link className="btn btn-primary" to="/tranare/pass/ny">Nytt pass</Link>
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
        Inloggad som {user} · <a href={logoutUrl}>Logga ut</a>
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
