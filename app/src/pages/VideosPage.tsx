import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoginForm } from '../components/LoginForm';
import { Thumb } from '../components/VideoEmbed';
import { api, type Group, type Rider, type Session, type Video, type VideoInput } from '../lib/api';
import { useAuth } from '../lib/auth';
import { longDate, nowInSweden } from '../lib/dates';

/** Tränare: filmer från träningen (olistade YouTube-länkar) och vilka åkare som får se dem. */
export function VideosPage() {
  const auth = useAuth();
  const [params] = useSearchParams();
  const passFilter = params.get('pass') ?? '';
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Video | 'new' | null>(passFilter ? 'new' : null);
  // Senast borttagna filmen, så att den kan ångras en stund.
  const [removed, setRemoved] = useState<Video | null>(null);

  const remove = async (v: Video) => {
    setError(null);
    setVideos((list) => list?.filter((x) => x.id !== v.id) ?? list);
    try {
      await api.deleteVideo(v.id);
      setRemoved(v);
    } catch (e) {
      setError((e as Error).message);
      load();
    }
  };
  const undo = async () => {
    if (!removed) return;
    const v = removed;
    setRemoved(null);
    try {
      await api.createVideo({ youtube: v.youtubeId, title: v.title, date: v.date, sessionId: v.sessionId, riderIds: v.riderIds, groups: v.groups });
    } catch (e) {
      setError((e as Error).message);
    }
    load();
  };
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 10000);
    return () => clearTimeout(t);
  }, [removed]);

  const load = () => api.videos().then(setVideos).catch((e: Error) => setError(e.message));
  useEffect(() => {
    if (!auth.isCoach) return;
    load();
    api.riders().then(setRiders).catch(() => setRiders([]));
    api.sessions().then(setSessions).catch(() => setSessions([]));
  }, [auth.isCoach]);

  const riderName = useMemo(() => new Map(riders.map((r) => [r.id, r.name])), [riders]);
  const sessionById = useMemo(() => new Map(sessions.map((s) => [s.id, s])), [sessions]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;

  const shown = (videos ?? []).filter((v) => !passFilter || v.sessionId === passFilter);
  const filterSession = passFilter ? sessionById.get(passFilter) : undefined;

  return (
    <main className="page">
      <div className="toolbar">
        <Link to={passFilter ? `/tranare/pass/${passFilter}` : '/tranare'} className="btn btn-ghost btn-small">← {passFilter ? 'Passet' : 'Pass'}</Link>
        <h1 className="page-title">Filmer</h1>
        {!editing && <button className="btn btn-primary" onClick={() => setEditing('new')}>Ny film</button>}
      </div>
      <p className="muted small">
        Ladda upp filmen som <strong>olistad</strong> på YouTube och klistra in länken här. Bara de åkare du väljer ser filmen
        (när de loggat in med sin personliga länk). <Link to="/tranare/akare">Hantera åkare</Link>
      </p>
      {filterSession && <p className="notice">Filmer från passet <strong>{filterSession.title}</strong> ({longDate(filterSession.date)}). <Link to="/tranare/filmer">Visa alla</Link></p>}

      {editing && (
        <VideoForm
          video={editing === 'new' ? null : editing}
          presetSessionId={editing === 'new' ? passFilter : ''}
          riders={riders}
          sessions={sessions}
          myGroups={auth.myGroups}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}

      {error && <p className="alert">{error}</p>}
      {!videos && !error && <p className="muted">Hämtar filmer…</p>}
      {videos && shown.length === 0 && <p className="muted">Inga filmer än.</p>}
      <ul className="session-rows">
        {shown.map((v) => {
          const s = v.sessionId ? sessionById.get(v.sessionId) : undefined;
          const who = [...v.groups.map((g) => `Hela ${g}`), ...v.riderIds.map((id) => riderName.get(id) ?? '?')];
          return (
            <li key={v.id} className="video-item">
              <button type="button" className="card video-row" onClick={() => setEditing(v)}>
                <Thumb exercise={{ id: v.id, name: v.title, youtubeId: v.youtubeId, categories: [], description: '' }} />
                <span className="video-row-text">
                  <span className="sr-date">{longDate(v.date)}{s && ` · ${s.title}`}</span>
                  <span className="sr-title">{v.title || 'Film'}</span>
                  <span className="sr-meta">{who.join(', ')}</span>
                </span>
              </button>
              <button type="button" className="video-delete" aria-label={`Ta bort ${v.title || 'filmen'}`} title="Ta bort" onClick={() => remove(v)}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
      {removed && (
        <div className="undo-bar" role="status">
          <span>Filmen <strong>{removed.title || 'utan titel'}</strong> är borttagen.</span>
          <button type="button" onClick={undo}>Ångra</button>
        </div>
      )}
    </main>
  );
}

interface FormProps {
  video: Video | null;
  presetSessionId: string;
  riders: Rider[];
  sessions: Session[];
  myGroups: Group[];
  onClose: () => void;
  onSaved: () => void;
}

function VideoForm({ video, presetSessionId, riders, sessions, myGroups, onClose, onSaved }: FormProps) {
  const [form, setForm] = useState<VideoInput>({
    youtube: video ? `https://youtu.be/${video.youtubeId}` : '',
    title: video?.title ?? '',
    date: video?.date ?? nowInSweden().date,
    sessionId: video?.sessionId ?? presetSessionId,
    riderIds: video?.riderIds ?? [],
    groups: video?.groups ?? [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ny film från ett pass: ta passets datum när passen har hämtats.
  const presetDate = sessions.find((s) => s.id === presetSessionId)?.date;
  useEffect(() => {
    if (!video && presetDate) setForm((f) => ({ ...f, date: presetDate }));
  }, [video, presetDate]);

  // Pass att koppla till: tränarens grupper, närmast valt datum först.
  const sessionOptions = useMemo(() => {
    const day = (d: string) => Date.parse(d) / 864e5;
    return sessions
      .filter((s) => s.groups.some((g) => myGroups.includes(g)) || s.id === form.sessionId)
      .sort((a, b) => Math.abs(day(a.date) - day(form.date)) - Math.abs(day(b.date) - day(form.date)))
      .slice(0, 30);
  }, [sessions, myGroups, form.date, form.sessionId]);

  const ridersByGroup = useMemo(() => {
    const m = new Map<Group, Rider[]>();
    for (const r of riders) if (myGroups.includes(r.group)) m.set(r.group, [...(m.get(r.group) ?? []), r]);
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  }, [riders, myGroups]);

  const toggleRider = (id: string) =>
    setForm((f) => ({ ...f, riderIds: f.riderIds.includes(id) ? f.riderIds.filter((x) => x !== id) : [...f.riderIds, id] }));
  const toggleGroup = (g: Group) =>
    setForm((f) => ({ ...f, groups: f.groups.includes(g) ? f.groups.filter((x) => x !== g) : [...f.groups, g] }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { ...form, sessionId: form.sessionId || undefined };
      if (video) await api.updateVideo(video.id, body);
      else await api.createVideo(body);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!video || !confirm('Ta bort filmen från appen? (Den ligger kvar på YouTube – ta bort den där också om den inte behövs.)')) return;
    try {
      await api.deleteVideo(video.id);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const nobody = form.riderIds.length === 0 && form.groups.length === 0;

  return (
    <form className="card form" onSubmit={submit}>
      <h2>{video ? 'Ändra film' : 'Ny film'}</h2>
      <label>YouTube-länk (olistad)<input required inputMode="url" value={form.youtube} onChange={(e) => setForm({ ...form, youtube: e.target.value })} placeholder="https://youtu.be/…" /></label>
      <label>Rubrik<input maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="t.ex. Ingångsbana, åk 2" /></label>
      <div className="grid-2">
        <label>Datum<input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
        <label>Pass (valfritt)
          <select value={form.sessionId} onChange={(e) => {
            const s = sessions.find((x) => x.id === e.target.value);
            setForm({ ...form, sessionId: e.target.value, date: s?.date ?? form.date });
          }}>
            <option value="">Inget pass</option>
            {sessionOptions.map((s) => <option key={s.id} value={s.id}>{s.date} · {s.title} ({s.groups.join(', ')})</option>)}
          </select>
        </label>
      </div>

      <fieldset>
        <legend>Vilka får se filmen?</legend>
        <div className="chips">
          {myGroups.map((g) => (
            <button key={g} type="button" className={`toggle${form.groups.includes(g) ? ' on' : ''}`} aria-pressed={form.groups.includes(g)} onClick={() => toggleGroup(g)}>Hela {g}</button>
          ))}
        </div>
        {ridersByGroup.length === 0 && <p className="muted small">Inga åkare än. <Link to="/tranare/akare">Lägg till åkare</Link></p>}
        {ridersByGroup.map(([g, list]) => (
          <div key={g} className="rider-pick">
            <span className="muted small">{g}</span>
            <div className="chips">
              {list.map((r) => (
                <button key={r.id} type="button" className={`toggle${form.riderIds.includes(r.id) ? ' on' : ''}`} aria-pressed={form.riderIds.includes(r.id)} onClick={() => toggleRider(r.id)}>{r.name}</button>
              ))}
            </div>
          </div>
        ))}
      </fieldset>

      {error && <p className="alert">{error}</p>}
      <div className="form-actions">
        {video && <button type="button" className="btn btn-danger-ghost" onClick={remove}>Ta bort</button>}
        <span className="spacer" />
        <button type="button" className="btn btn-ghost" onClick={onClose}>Avbryt</button>
        <button type="submit" className="btn btn-primary" disabled={busy || nobody}>{busy ? 'Sparar…' : 'Spara'}</button>
      </div>
    </form>
  );
}
