import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnalysisForm } from '../components/AnalysisForm';
import { AnalysisSource } from '../components/AnalysisSource';
import { LoginForm } from '../components/LoginForm';
import { analysisImageUrl, api, type Analysis, type AnalysisInput, type Rider, type Session, type Video } from '../lib/api';
import { useAuth } from '../lib/auth';
import { nowInSweden } from '../lib/dates';
import type { Picture } from '../lib/picture';

/** Tränare: ny åkaranalys (/ny, med ?pass= eller ?film= som förval) eller ändra en befintlig. */
export function AnalysisPage() {
  const { id = 'ny' } = useParams();
  const isNew = id === 'ny';
  const auth = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const passId = params.get('pass') ?? '';
  const filmId = params.get('film') ?? '';
  const [data, setData] = useState<{ riders: Rider[]; sessions: Session[]; film?: Video; old?: Analysis } | null>(null);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.isCoach) return;
    Promise.all([api.riders(), api.sessions(), filmId ? api.videos() : [], isNew ? [] : api.analyses()])
      .then(([riders, sessions, videos, analyses]) => {
        const old = analyses.find((a) => a.id === id);
        if (!isNew && !old) return setError('Åkaranalysen finns inte längre.');
        setData({ riders, sessions, film: videos.find((v) => v.id === filmId), old });
        if (old?.height !== undefined) setPicture({ src: analysisImageUrl(old.id), height: old.height });
      })
      .catch((e: Error) => setError(e.message));
  }, [auth.isCoach, id, isNew, filmId]);

  if (auth.loading) return <main className="page"><p className="muted">Laddar…</p></main>;
  if (!auth.user) return <LoginForm />;

  const back = '/tranare/filmer?vy=bilder';
  const sessionId = passId || data?.film?.sessionId || '';
  const initial = data?.old ?? {
    title: data?.film?.title ?? '',
    note: '',
    date: data?.sessions.find((s) => s.id === sessionId)?.date ?? data?.film?.date ?? nowInSweden().date,
    sessionId,
    videoId: data?.film?.id,
    riderIds: data?.film?.riderIds ?? [],
    shapes: [],
  };

  const save = async (input: AnalysisInput) => {
    if (data?.old) await api.updateAnalysis(data.old.id, input);
    else if (picture) await api.createAnalysis({ ...input, image: picture.src, height: picture.height });
    navigate(back);
  };

  return (
    <main className="page">
      <div className="toolbar">
        <Link to={back} className="btn btn-ghost btn-small">← Åkaranalyser</Link>
        <h1 className="page-title">{isNew ? 'Ny åkaranalys' : 'Ändra åkaranalys'}</h1>
      </div>
      {error && <p className="alert">{error}</p>}
      {!data && !error && <p className="muted">Laddar…</p>}
      {data && !data.old && !picture && <AnalysisSource onDone={setPicture} />}
      {data && (data.old || picture) && (
        <AnalysisForm
          picture={picture}
          initial={initial}
          riders={data.riders}
          sessions={data.sessions.filter((s) => s.groups.some((g) => auth.myGroups.includes(g)) || s.id === initial.sessionId)}
          onSave={save}
          onCancel={() => navigate(back)}
        />
      )}
    </main>
  );
}
