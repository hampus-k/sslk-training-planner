import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { IconSearch } from '../components/Icons';
import { LoginForm } from '../components/LoginForm';
import { api, GROUPS, type Group, type Role, type UserInfo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { matchesUser } from '../lib/users';

const roleLabel = (r: Role) => (r === 'admin' ? 'Admin' : r === 'gruppadmin' ? 'Gruppadmin' : 'Tränare');
const ROLE_OPTIONS: Role[] = ['tranare', 'gruppadmin', 'admin'];
const roleChip = (r: Role) => (r === 'admin' ? 'chip-red' : r === 'gruppadmin' ? 'cat-chip cat-purple' : 'chip-blue');
const toggleIn = (list: Group[], g: Group) => GROUPS.filter((x) => (x === g ? !list.includes(g) : list.includes(x)));

/** Knapprad för grupper (U8–U16). */
function GroupToggles({ value, onToggle, label, enabled = () => true }: { value: Group[]; onToggle: (g: Group) => void; label: string; enabled?: (g: Group) => boolean }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {GROUPS.map((g) => (
        <button key={g} type="button" className={`toggle${value.includes(g) ? ' on' : ''}`} aria-pressed={value.includes(g)} disabled={!enabled(g)} onClick={() => onToggle(g)}>
          {g}
        </button>
      ))}
    </div>
  );
}

/** Admin hanterar alla användare; gruppadmin tränarna i sina grupper. */
export function UsersPage() {
  const auth = useAuth();
  const [list, setList] = useState<UserInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | null>(null);
  const [groupFilter, setGroupFilter] = useState<Group[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const load = () => api.users().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (auth.canManageUsers) load();
  }, [auth.canManageUsers]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;
  if (!auth.canManageUsers) return <main className="page narrow"><p className="alert">Endast admin och gruppadmin kan hantera användare.</p></main>;
  const { isAdmin, myGroups } = auth;
  // Gruppadmin börjar med sina egna grupper valda i filtret; admin ser alla.
  const groups = groupFilter ?? (isAdmin ? [] : myGroups);
  const shown = list?.filter((u) => matchesUser(u, { query, role: roleFilter, groups })) ?? [];
  // Gruppadmin: får helt hantera tränare som bara har hens grupper, och ändra hens grupper hos alla tränare.
  const fullyManages = (u: UserInfo) =>
    isAdmin || (u.role === 'tranare' && u.groups.length > 0 && u.groups.every((g) => myGroups.includes(g)));
  const groupEditable = (u: UserInfo) => (g: Group) => isAdmin || (u.role === 'tranare' && myGroups.includes(g));

  const run = async (fn: () => Promise<unknown>, done: string): Promise<boolean> => {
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

  const resetPassword = (u: UserInfo) => {
    const pw = prompt(`Nytt lösenord för ${u.username} (minst 6 tecken):`);
    if (pw) run(() => api.updateUser(u.username, { password: pw }), `Lösenordet för ${u.username} är ändrat.`);
  };

  const changeRole = (u: UserInfo, role: Role) => {
    if (role === 'gruppadmin' && u.groups.length === 0) {
      setError(`Ge ${u.username} minst en grupp innan hen blir gruppadmin.`);
      return;
    }
    run(() => api.updateUser(u.username, { role }), `${u.username} är nu ${roleLabel(role).toLowerCase()}.`);
  };

  const toggleGroup = (u: UserInfo, g: Group) => {
    const groups = toggleIn(u.groups, g);
    if (groups.length === 0 && u.role !== 'admin' && !confirm(`${u.username} får då inga grupper och kan inte planera några pass. Fortsätta?`)) return;
    const label = groups.join(', ') || (u.role === 'admin' ? 'alla grupper' : 'inga grupper');
    run(() => api.updateUser(u.username, { groups }), `${u.username}: ${label}.`);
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
        <span className="spacer" />
        {!showForm && <button className="btn btn-primary btn-small" onClick={() => setShowForm(true)}>+ Ny</button>}
      </div>

      {!isAdmin && (
        <p className="muted small">
          Som gruppadmin hanterar du tränarna i {myGroups.join(', ')}: lägga till, ge eller ta bort dina grupper, byta lösenord och ta bort
          (det sista bara för tränare som enbart har dina grupper).
        </p>
      )}
      {showForm && (
        <NewUserForm
          isAdmin={isAdmin}
          allowedGroups={isAdmin ? [...GROUPS] : myGroups}
          onCancel={() => setShowForm(false)}
          onCreate={async (u) => {
            const ok = await run(() => api.createUser(u), `${u.username} är tillagd. Skicka användarnamn och lösenord till hen.`);
            if (ok) setShowForm(false);
            return ok;
          }}
        />
      )}

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="alert">{error}</p>}

      <label className="search search-light">
        <span className="sr-only">Sök användare</span>
        <IconSearch />
        <input type="search" placeholder="Sök namn…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="ul-filters">
        <div className="filter-row light" role="group" aria-label="Roll">
          {([null, ...ROLE_OPTIONS] as (Role | null)[]).map((r) => (
            <button key={r ?? 'alla'} type="button" className={`filter${roleFilter === r ? ' on' : ''}`} aria-pressed={roleFilter === r} onClick={() => setRoleFilter(r)}>
              {r ? roleLabel(r) : 'Alla roller'}
            </button>
          ))}
        </div>
        <div className="filter-row light" role="group" aria-label="Grupper (flerval)">
          <button type="button" className={`filter${groups.length === 0 ? ' on' : ''}`} aria-pressed={groups.length === 0} onClick={() => setGroupFilter([])}>Alla grupper</button>
          {GROUPS.map((g) => (
            <button key={g} type="button" className={`filter${groups.includes(g) ? ' on' : ''}`} aria-pressed={groups.includes(g)} onClick={() => setGroupFilter(toggleIn(groups, g))}>{g}</button>
          ))}
        </div>
      </div>

      {!list && !error && <p className="muted">Hämtar användare…</p>}
      {list && (
        <p className="muted small ul-count">
          {shown.length === list.length ? `${list.length} användare` : `${shown.length} av ${list.length} användare`}
          {groups.length > 0 && ` i ${groups.join(', ')}`}
        </p>
      )}

      <ul className="ul-list">
        {shown.map((u) => {
          const me = u.username === auth.user!.username;
          const isOpen = open === u.username;
          const groupText = u.groups.length ? u.groups.join(', ') : u.role === 'admin' ? 'Alla grupper' : 'Ingen grupp';
          return (
            <li key={u.username} className={`card ul-item${isOpen ? ' open' : ''}`}>
              <button type="button" className="ul-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : u.username)}>
                <span className="ul-name">{u.username}{me && ' (du)'}</span>
                <span className={`chip ${roleChip(u.role)}`}>{roleLabel(u.role)}</span>
                <span className={`ul-groups${u.groups.length === 0 && u.role !== 'admin' ? ' warn-text' : ''}`}>{groupText}</span>
                <span className="ul-chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
              </button>
              {isOpen && (
                <div className="ul-edit">
                  <span className="ul-label">Grupper</span>
                  <GroupToggles label={`Grupper för ${u.username}`} value={u.groups} enabled={groupEditable(u)} onToggle={(g) => toggleGroup(u, g)} />
                  {u.groups.length === 0 &&
                    (u.role === 'admin'
                      ? <span className="muted small">Ingen grupp vald = alla grupper</span>
                      : <span className="warn-text small">Ingen grupp – kan inte planera pass</span>)}
                  {isAdmin && !me && (
                    <>
                      <span className="ul-label">Roll</span>
                      <div className="chips" role="group" aria-label={`Roll för ${u.username}`}>
                        {ROLE_OPTIONS.map((r) => (
                          <button key={r} type="button" className={`toggle${u.role === r ? ' on' : ''}`} aria-pressed={u.role === r} onClick={() => u.role !== r && changeRole(u, r)}>{roleLabel(r)}</button>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="ul-actions">
                    {(me || fullyManages(u)) && <button className="btn btn-ghost btn-small" onClick={() => resetPassword(u)}>Nytt lösenord</button>}
                    <span className="spacer" />
                    {!me && fullyManages(u) && <button className="btn btn-danger-ghost btn-small" onClick={() => remove(u)}>Ta bort</button>}
                    {!me && !fullyManages(u) && !isAdmin && <span className="muted small">{u.role === 'tranare' ? 'Har även andra grupper' : 'Hanteras av admin'}</span>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {list && shown.length === 0 && <p className="muted">Ingen användare matchar filtret.</p>}
    </main>
  );
}

type NewUser = { username: string; password: string; role: Role; groups: Group[] };

function NewUserForm({ onCreate, onCancel, isAdmin, allowedGroups }: { onCreate: (u: NewUser) => Promise<boolean>; onCancel: () => void; isAdmin: boolean; allowedGroups: readonly Group[] }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('tranare');
  const [groups, setGroups] = useState<Group[]>([]);
  const missingGroup = role !== 'admin' && groups.length === 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (missingGroup) return;
    if (await onCreate({ username, password, role, groups })) {
      setUsername('');
      setPassword('');
      setRole('tranare');
      setGroups([]);
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Ny användare</h2>
      <div className="grid-2">
        <label>Användarnamn
          <input required autoFocus autoCapitalize="none" autoCorrect="off" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="t.ex. anna" />
        </label>
        <label>Lösenord
          <input required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="minst 6 tecken" />
        </label>
      </div>
      {isAdmin && <fieldset>
        <legend>Roll</legend>
        <div className="chips">
          {ROLE_OPTIONS.map((r) => (
            <button key={r} type="button" className={`toggle${role === r ? ' on' : ''}`} aria-pressed={role === r} onClick={() => setRole(r)}>{roleLabel(r)}</button>
          ))}
        </div>
        {role === 'gruppadmin' && <p className="hint">Gruppadmin: som tränare, och hanterar dessutom tränarna i sina grupper. Inte mallar.</p>}
      </fieldset>}
      <fieldset>
        <legend>{role === 'admin' ? 'Grupper (ingen vald = alla grupper)' : 'Grupper (en eller flera)'}</legend>
        <GroupToggles label="Grupper" value={groups} enabled={(g) => allowedGroups.includes(g)} onToggle={(g) => setGroups((cur) => toggleIn(cur, g))} />
      </fieldset>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Avbryt</button>
        <button type="submit" className="btn btn-primary ul-submit" disabled={missingGroup}>Lägg till</button>
      </div>
    </form>
  );
}
