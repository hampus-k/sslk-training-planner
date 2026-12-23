import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, analysisImageUrl, type Analysis, type Video } from '../lib/api';
import { longDate } from '../lib/dates';
import { toDataUrl } from '../lib/picture';
import { TrashIcon } from '../lib/useVideoDelete';
import { AnalysisCard } from './AnalysisCard';

const UNDO_MS = 10000;

/** Tränarens åkaranalyser, alla eller från ett pass. Ta bort sker direkt, med Ångra en stund. */
export function CoachAnalyses({ sessionId, names, films, refresh = 0 }: { sessionId?: string; names: Map<string, string>; films: Video[]; refresh?: number }) {
  const [list, setList] = useState<Analysis[]>([]);
  const [removed, setRemoved] = useState<{ a: Analysis; image?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => api.analyses().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    load();
  }, [refresh]);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);

  const remove = async (a: Analysis) => {
    setError(null);
    try {
      // Bilden hämtas först, så att Ångra kan lägga tillbaka den
      const image = a.height === undefined ? undefined : await toDataUrl(analysisImageUrl(a.id));
      await api.deleteAnalysis(a.id);
      setRemoved({ a, image });
    } catch (e) {
      setError((e as Error).message);
    }
    load();
  };
  const undo = async () => {
    if (!removed) return;
    const { a, image } = removed;
    setRemoved(null);
    try {
      await api.createAnalysis({ title: a.title, note: a.note, date: a.date, sessionId: a.sessionId, videoId: a.videoId, riderIds: a.riderIds, shapes: a.shapes, height: a.height, image });
    } catch (e) {
      setError((e as Error).message);
    }
    load();
  };

  const filmOf = (a: Analysis) => films.find((v) => v.id === a.videoId);
  const shown = sessionId ? list.filter((a) => a.sessionId === sessionId) : list;

  return (
    <section className="my-videos">
      <div className="toolbar">
        <h2 className="section-title">ÅKARANALYSER · {shown.length}</h2>
        <Link className="btn btn-ghost btn-small" to={`/tranare/akaranalys/ny${sessionId ? `?pass=${sessionId}` : ''}`}>Ny åkaranalys</Link>
      </div>
      {error && <p className="alert">{error}</p>}
      {!sessionId && shown.length === 0 && <p className="muted">Inga åkaranalyser än. Ta en stillbild ur en film, rita på den och skicka till åkaren.</p>}
      <div className="exercise-list analysis-list">
        {shown.map((a) => (
          <AnalysisCard key={a.id} a={a} meta={longDate(a.date)}>
            {filmOf(a) && <p className="small">Visas under filmen{filmOf(a)!.title !== a.title && ` ${filmOf(a)!.title}`}</p>}
            <p className="small">Ses av: {a.riderIds.map((id) => names.get(id) ?? '?').join(', ')}</p>
            <div className="video-actions">
              <Link className="small" to={`/tranare/akaranalys/${a.id}`}>Ändra</Link>
              <button type="button" className="video-remove" onClick={() => remove(a)}><TrashIcon /> Ta bort</button>
            </div>
          </AnalysisCard>
        ))}
      </div>
      {removed && (
        <div className="undo-bar" role="status">
          <span>Åkaranalysen är borttagen.</span>
          <button type="button" onClick={undo}>Ångra</button>
        </div>
      )}
    </section>
  );
}
