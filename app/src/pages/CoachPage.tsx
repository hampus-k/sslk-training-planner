import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, GROUPS, type Group, type Session } from '../lib/api';
import { groupPath } from '../lib/useGroup';
import { LoginForm } from '../components/LoginForm';
import { logout, useAuth } from '../lib/auth';
import { competitionTotals, formatDuration, seasonLabel, seasonOf, seasonsWithData } from '../lib/competition';
import { IconPlus } from '../components/Icons';
import { isUpcoming, longDate, nowInSweden } from '../lib/dates';

export function CoachPage() {
  const auth = useAuth();
  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  return <SessionList user={auth.user.username} isAdmin={auth.isAdmin} canManageUsers={auth.canManageUsers} role={auth.user.role} allGroups={auth.allGroups} myGroups={auth.myGroups} />;
}

function SessionList({ user, isAdmin, canManageUsers, role, allGroups, myGroups }: { user: string; isAdmin: boolean; canManageUsers: boolean; role: string; allGroups: boolean; myGroups: Group[] }) {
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
      <div className="toolbar coach-head">
        <h1 className="page-title">Pass</h1>
        {myGroups.length > 0 && (
          <Link className="btn btn-primary" to="/tranare/pass/ny"><IconPlus /> Nytt pass</Link>
        )}
      </div>
      <nav className="coach-nav" aria-label="Tränarmeny">
        <Link to="/tranare/filmer">Filmer</Link>
        <Link to="/tranare/akare">Åkare</Link>
        {isAdmin && <Link to="/tranare/mallar">Mallar</Link>}
        {canManageUsers && <Link to="/tranare/anvandare">Användare</Link>}
      </nav>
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
      {visible && <CompetitionSummary sessions={visible} groups={allGroups || showAll || myGroups.length === 0 ? GROUPS : myGroups} />}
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
      <RiderLinks groups={allGroups || myGroups.length === 0 ? GROUPS : myGroups} />
      <p className="muted small">
        Inloggad som <strong>{user}</strong>{role === 'admin' ? ' (admin)' : role === 'gruppadmin' ? ' (gruppadmin)' : ''} ·{' '}
        <button type="button" className="link-btn" onClick={logout}>Logga ut</button>
      </p>
    </main>
  );
}

/** Kopierar text till urklipp; reservväg för äldre webbläsare. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Länkar till åkarnas sidor (utan inloggning), en kopieringsknapp per grupp. */
function RiderLinks({ groups }: { groups: readonly Group[] }) {
  const [copied, setCopied] = useState<Group | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const copy = async (g: Group) => {
    const url = `${location.origin}${groupPath(g)}`;
    if (await copyText(url)) {
      setFailed(null);
      setCopied(g);
      setTimeout(() => setCopied((c) => (c === g ? null : c)), 2000);
    } else {
      setFailed(url);
    }
  };

  return (
    <section className="rider-links">
      <p className="muted small">Länk för åkarna (utan inloggning)</p>
      <div className="rider-link-btns">
        {groups.map((g) => (
          <button key={g} type="button" className={`btn btn-ghost btn-small${copied === g ? ' copied' : ''}`} onClick={() => copy(g)}>
            {copied === g ? `✓ ${g} kopierad` : `Kopiera länk ${g}`}
          </button>
        ))}
      </div>
      <span className="sr-only" aria-live="polite">{copied ? `Länken för ${copied} är kopierad` : ''}</span>
      {failed && <p className="muted small">Kunde inte kopiera. Länken är: {failed}</p>}
    </section>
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
          {s.competitionPct !== undefined && <span className="chip chip-blue">Tävlingslik {s.competitionPct} %</span>}
          {!s.published && <span className="chip chip-grey">UTKAST</span>}
        </span>
      </Link>
    </li>
  );
}

/** Andel tävlingslik bana per grupp, för alla pass där tränaren angett procent. */
function CompetitionSummary({ sessions, groups }: { sessions: Session[]; groups: readonly Group[] }) {
  const today = nowInSweden().date;
  const seasons = seasonsWithData(sessions, today);
  // 'alla' eller säsongens startår; standard är innevarande säsong.
  const [season, setSeason] = useState<number | 'alla'>(seasonOf(today));
  const inSeason = season === 'alla' ? sessions : sessions.filter((s) => seasonOf(s.date) === season);
  const totals = competitionTotals(inSeason, groups);
  return (
    <details className="card competition-summary">
      <summary>
        <span className="cs-title">Tävlingslik bana <span className="cs-season">{season === 'alla' ? 'alla säsonger' : seasonLabel(season)}</span></span>
        <span className="cs-chips">
          {totals.map((t) => (
            <span key={t.group} className="cs-chip">{t.group} <strong>{t.pct === null ? '–' : `${t.pct} %`}</strong></span>
          ))}
        </span>
      </summary>
      <label className="cs-season-pick">Säsong
        <select value={season} onChange={(e) => setSeason(e.target.value === 'alla' ? 'alla' : Number(e.target.value))}>
          {seasons.map((y) => <option key={y} value={y}>{seasonLabel(y)}</option>)}
          <option value="alla">Alla säsonger</option>
        </select>
      </label>
      <table className="cs-table">
        <thead>
          <tr><th>Grupp</th><th>Andel</th><th>Pass</th><th>Tävlingslikt / total tid</th></tr>
        </thead>
        <tbody>
          {totals.map((t) => (
            <tr key={t.group}>
              <td>{t.group}</td>
              <td>
                {t.pct === null ? '–' : (
                  <span className="cs-bar" role="img" aria-label={`${t.pct} procent`}><span style={{ width: `${t.pct}%` }} /></span>
                )}
                {t.pct !== null && <strong> {t.pct} %</strong>}
              </td>
              <td>{t.sessions}</td>
              <td>{t.sessions ? `${formatDuration(t.competitionMinutes)} / ${formatDuration(t.minutes)}` : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Säsongen räknas 1 augusti–31 juli. Räknas på pass där procent är angiven, viktat på passens längd. Pass utan procent räknas inte.</p>
    </details>
  );
}
