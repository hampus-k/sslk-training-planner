import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { VideoEmbed } from '../components/VideoEmbed';
import { api, type MyVideo } from '../lib/api';
import { longDate } from '../lib/dates';
import { riderLogout, useRiders } from '../lib/rider';
import { groupPath } from '../lib/useGroup';

/** Filmer för de åkare som loggat in med sin personliga länk i den här telefonen. */
export function MyVideosPage() {
  const { loading, riders } = useRiders();
  const [videos, setVideos] = useState<MyVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ids = riders.map((r) => r.id).join(',');

  useEffect(() => {
    if (!ids) return setVideos([]);
    api.myVideos().then(setVideos).catch((e: Error) => setError(e.message));
  }, [ids]);

  if (loading) return <main className="page"><p className="muted">Laddar…</p></main>;

  if (riders.length === 0) {
    return (
      <main className="page narrow">
        <div className="card empty-card">
          <h1>Mina filmer</h1>
          <p>Här ser du filmer från träningen där du är med. Öppna den personliga länken du fått av din tränare för att logga in.</p>
          <Link className="btn btn-primary" to="/">Till passen</Link>
        </div>
      </main>
    );
  }

  const logout = (id: string, name: string) => {
    if (confirm(`Logga ut ${name} från den här telefonen? Du behöver din personliga länk för att logga in igen.`)) riderLogout(id);
  };

  const group = riders[0].group;

  return (
    <main className="page">
      <div className="toolbar">
        <h1 className="page-title">Mina filmer</h1>
      </div>
      <div className="rider-chips">
        {riders.map((r) => (
          <span key={r.id} className="rider-chip">
            <strong>{r.name}</strong> {r.group}
            <button type="button" className="link-btn" onClick={() => logout(r.id, r.name)} aria-label={`Logga ut ${r.name}`}>Logga ut</button>
          </span>
        ))}
      </div>

      {error && <p className="alert">{error}</p>}
      {!videos && !error && <p className="muted">Hämtar filmer…</p>}
      {videos?.length === 0 && (
        <div className="card empty-card">
          <h2>Inga filmer än</h2>
          <p>När tränarna lägger upp filmer där du är med syns de här.</p>
        </div>
      )}
      <div className="exercise-list">
        {videos?.map((v) => (
          <article key={v.id} className="card exercise">
            <VideoEmbed youtubeId={v.youtubeId} title={v.title || 'Film'} />
            <div className="exercise-body">
              <span className="muted small">{longDate(v.date)}{riders.length > 1 && ` · ${v.for.join(', ')}`}</span>
              <h3>{v.title || 'Film från träningen'}</h3>
              {v.sessionId && (
                <Link className="small" to={`${groupPath(group)}?pass=${v.sessionId}`}>Passet: {v.sessionTitle}</Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
