import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { DateStrip } from '../components/DateStrip';
import { SessionView } from '../components/SessionView';
import { VideoEmbed } from '../components/VideoEmbed';
import { useRiders } from '../lib/rider';
import { api, GROUPS, type Exercise, type Group, type MyVideo, type Session } from '../lib/api';
import { isUpcoming, nearestSession, nowInSweden } from '../lib/dates';
import { groupFromPath, useGroup } from '../lib/useGroup';

const HISTORY_DAYS = 14;

/** /u14 m.fl.: bara den gruppens pass, utan gruppväljare. */
export function GroupRiderPage() {
  const { group: slug } = useParams();
  const group = groupFromPath(slug);
  const [saved, setSaved] = useGroup();
  // Kom ihåg gruppen, så att startsidan också visar den (t.ex. från hemskärmen).
  useEffect(() => {
    if (group && group !== saved) setSaved(group);
  }, [group, saved, setSaved]);
  if (!group) return <main className="page"><h1 className="page-title">Sidan finns inte</h1></main>;
  return <RiderPage lockedGroup={group} />;
}

export function RiderPage({ lockedGroup }: { lockedGroup?: Group }) {
  const [savedGroup, setGroup] = useGroup();
  const group = lockedGroup ?? savedGroup;
  const [params, setParams] = useSearchParams();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [exercises, setExercises] = useState<Map<string, Exercise>>(new Map());
  // Inloggad åkare (personlig länk): egna filmer visas under passet. Utan inloggning: som förut.
  const { riders } = useRiders();
  const [myVideos, setMyVideos] = useState<MyVideo[]>([]);
  const riderIds = riders.map((r) => r.id).join(',');
  useEffect(() => {
    if (!riderIds) return setMyVideos([]);
    api.myVideos().then(setMyVideos).catch(() => setMyVideos([]));
  }, [riderIds]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSessions(null);
    setError(null);
    Promise.all([api.sessions(group), api.exercises()])
      .then(([s, e]) => {
        if (!alive) return;
        // Visa passerade pass två veckor bakåt, resten är kommande.
        const cutoff = new Date(Date.now() - HISTORY_DAYS * 864e5).toISOString().slice(0, 10);
        setSessions(s.filter((x) => x.published && x.date >= cutoff));
        setExercises(new Map(e.map((x) => [x.id, x])));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [group]);

  // Närmaste kommande pass väljs automatiskt. Finns inget kommande visas det senaste.
  const { next, fallback } = useMemo(() => {
    if (!sessions) return { next: undefined, fallback: undefined };
    const now = nowInSweden();
    return { next: sessions.find((s) => isUpcoming(s, now)), fallback: nearestSession(sessions, now) };
  }, [sessions]);
  const selected = sessions?.find((s) => s.id === params.get('pass')) ?? fallback;

  const select = (id: string) => setParams(id === fallback?.id ? {} : { pass: id }, { replace: true });

  return (
    <>
      <div className="subheader">
        <div className="subheader-inner">
          {lockedGroup ? (
            <span className="group-select group-fixed" aria-label="Grupp">{lockedGroup}</span>
          ) : (
            <label className="group-select">
              <span className="sr-only">Grupp</span>
              <select value={group} onChange={(e) => { setGroup(e.target.value as Group); setParams({}, { replace: true }); }}>
                {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
          )}
          {sessions && sessions.length > 0 && (
            <DateStrip sessions={sessions} selectedId={selected?.id} nextId={next?.id} onSelect={select} />
          )}
        </div>
      </div>
      <main className="page">
        {error && <p className="alert">Kunde inte hämta passen: {error}</p>}
        {!error && !sessions && <p className="muted">Hämtar pass…</p>}
        {sessions && sessions.length === 0 && (
          <div className="card empty-card">
            <h1>Inga planerade pass för {group}</h1>
            <p>När tränarna lägger upp nästa pass syns det här.</p>
          </div>
        )}
        {selected && <SessionView session={selected} exercises={exercises} isNext={selected.id === next?.id} />}
        {selected && <SessionVideos videos={myVideos.filter((v) => v.sessionId === selected.id)} showFor={riders.length > 1} />}
      </main>
    </>
  );
}

/** Den inloggade åkarens filmer från passet. */
function SessionVideos({ videos, showFor }: { videos: MyVideo[]; showFor: boolean }) {
  if (videos.length === 0) return null;
  return (
    <section className="my-videos">
      <h2 className="section-title">DINA FILMER FRÅN PASSET · {videos.length}</h2>
      <div className="exercise-list">
        {videos.map((v) => (
          <article key={v.id} className="card exercise">
            <VideoEmbed youtubeId={v.youtubeId} title={v.title || 'Film'} />
            <div className="exercise-body">
              <h3>{v.title || 'Film från passet'}</h3>
              {showFor && <p className="small">{v.for.join(', ')}</p>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
