import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, GROUPS, type Group, type Session } from '../lib/api';
import { groupPath } from '../lib/useGroup';
import { LoginForm } from '../components/LoginForm';
import { logout, useAuth } from '../lib/auth';
import { isUpcoming, longDate } from '../lib/dates';

export function CoachPage() {
  const auth = useAuth();
  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  return <SessionList user={auth.user.username} isAdmin={auth.isAdmin} allGroups={auth.allGroups} myGroups={auth.myGroups} />;
}

function SessionList({ user, isAdmin, allGroups, myGroups }: { user: string; isAdmin: boolean; allGroups: boolean; myGroups: Group[] }) {
  const [list, setList] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    api.sessions().then(setList).catch((e: Error) => setError(e.message));
  }, []);

  // Tränare ser i första hand pass för sina egna grupper.
  const visible = allGroups || showAll ? list : list?.filter((s) => s.groups.some((g) => myGroups.includes(g)));
  const upcoming = visible?.filter((s) => isUpcoming(s)) ?? [];
  const past = (visible?.filter((s) => !isUpcoming(s)) ?? []).reverse();

  return (
    <main className="page">
      <div className="toolbar">
        <h1 className="page-title">Pass</h1>
        <span className="toolbar-actions">
          <Link className="btn btn-ghost" to="/tranare/filmer">Filmer</Link>
          <Link className="btn btn-ghost" to="/tranare/akare">Åkare</Link>
          {isAdmin && <Link className="btn btn-ghost" to="/tranare/mallar">Mallar</Link>}
          {isAdmin && <Link className="btn btn-ghost" to="/tranare/anvandare">Användare</Link>}
          {myGroups.length > 0 && <Link className="btn btn-primary" to="/tranare/pass/ny">Nytt pass</Link>}
        </span>
      </div>
      {!allGroups && (
        <div className="coach-filter">
          {myGroups.length === 0 ? (
            <p className="alert">Du har inga grupper ännu. Be admin lägga till dig i en grupp för att kunna planera pass.</p>
          ) : (
            <span className="muted small">Dina grupper: <strong>{myGroups.join(', ')}</strong></span>
          )}
          <button type="button" className={`toggle${showAll ? ' on' : ''}`} aria-pressed={showAll} onClick={() => setShowAll((v) => !v)}>
            Visa alla grupper
          </button>
        </div>
      )}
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
        Länk för åkarna (utan inloggning):{' '}
        {(allGroups || myGroups.length === 0 ? GROUPS : myGroups).map((g, i) => (
          <span key={g}>{i > 0 && ' · '}<Link to={groupPath(g)}>{location.host}{groupPath(g)}</Link></span>
        ))}
      </p>
      <p className="muted small">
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
