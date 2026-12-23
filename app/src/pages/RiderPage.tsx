import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DateStrip } from '../components/DateStrip';
import { PastSessions } from '../components/PastSessions';
import { SessionView } from '../components/SessionView';
import { AnalysisCard, FilmAnalyses, withoutFilm } from '../components/AnalysisCard';
import { CoachAnalyses } from '../components/CoachAnalyses';
import { VideoEmbed } from '../components/VideoEmbed';
import { useRiders } from '../lib/rider';
import { useAuth } from '../lib/auth';
import { useRefresh } from '../lib/useRefresh';
import { TrashIcon, useVideoDelete } from '../lib/useVideoDelete';
import { api, GROUPS, type Exercise, type Group, type MyAnalysis, type MyVideo, type Session, type Video } from '../lib/api';
import { isUpcoming, nearestSession, nowInSweden, seasonStartDate, stripSessions } from '../lib/dates';
import { coachGroup, groupFromPath, useGroup } from '../lib/useGroup';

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
  // Inloggad tränare/gruppadmin med egna grupper: Pass öppnas alltid på den egna gruppen.
  // Väljer tränaren en annan grupp gäller det bara tills sidan lämnas, och sparas inte.
  const { isCoach, loading: authLoading, allGroups, myGroups } = useAuth();
  const ownGroup = lockedGroup ? null : coachGroup({ isCoach, allGroups, myGroups });
  const [picked, setPicked] = useState<Group | null>(null);
  const group = lockedGroup ?? (ownGroup ? (picked ?? ownGroup) : savedGroup);
  const pickGroup = (g: Group) => (ownGroup ? setPicked(g) : setGroup(g));
  // Vänta på inloggningen, så att fel grupp inte hinner visas först.
  const waitForAuth = !lockedGroup && authLoading;
  const [params, setParams] = useSearchParams();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  // Hämta om pass och filmer när man kommer tillbaka till sidan (annan flik, appen i bakgrunden).
  const refresh = useRefresh();
  const loadedGroup = useRef<Group | null>(null);
  const [exercises, setExercises] = useState<Map<string, Exercise>>(new Map());
  // Inloggad åkare (personlig länk): egna filmer visas under passet. Utan inloggning: som förut.
  const { riders } = useRiders();
  const [myVideos, setMyVideos] = useState<MyVideo[]>([]);
  const [myAnalyses, setMyAnalyses] = useState<MyAnalysis[]>([]);
  const riderIds = riders.map((r) => r.id).join(',');
  useEffect(() => {
    if (!riderIds) {
      setMyVideos([]);
      setMyAnalyses([]);
      return;
    }
    api.myVideos().then(setMyVideos).catch(() => undefined);
    api.myAnalyses().then(setMyAnalyses).catch(() => undefined);
  }, [riderIds, refresh]);

  // Inloggad tränare/admin: alla filmer från passet (i tränarens grupper), med vilka som ser dem.
  const [coachVideos, setCoachVideos] = useState<Video[]>([]);
  const [riderNames, setRiderNames] = useState<Map<string, string>>(new Map());
  const loadCoachVideos = () => api.videos().then(setCoachVideos).catch(() => undefined);
  useEffect(() => {
    if (!isCoach) return setCoachVideos([]);
    loadCoachVideos();
    api.riders().then((rs) => setRiderNames(new Map(rs.map((r) => [r.id, r.name])))).catch(() => undefined);
  }, [isCoach, refresh]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (waitForAuth) return;
    let alive = true;
    // Vid gruppbyte: töm listan. Vid omhämtning: behåll det som visas tills nya data kommit.
    if (loadedGroup.current !== group) setSessions(null);
    loadedGroup.current = group;
    setError(null);
    Promise.all([api.sessions(group), api.exercises()])
      .then(([s, e]) => {
        if (!alive) return;
        // Hela säsongen (från 1 augusti): äldre pass nås via listan Tidigare.
        const cutoff = seasonStartDate(nowInSweden().date);
        setSessions(s.filter((x) => x.published && x.date >= cutoff));
        setExercises(new Map(e.map((x) => [x.id, x])));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [group, refresh, waitForAuth]);

  // Närmaste kommande pass väljs automatiskt. Finns inget kommande visas det senaste.
  const { next, fallback } = useMemo(() => {
    if (!sessions) return { next: undefined, fallback: undefined };
    const now = nowInSweden();
    return { next: sessions.find((s) => isUpcoming(s, now)), fallback: nearestSession(sessions, now) };
  }, [sessions]);
  const selected = sessions?.find((s) => s.id === params.get('pass')) ?? fallback;

  const sessionVideos = myVideos.filter((v) => v.sessionId === selected?.id);

  const select = (id: string) => setParams(id === fallback?.id ? {} : { pass: id }, { replace: true });

  // Datumraden: kommande pass och det senaste passerade. Äldre pass finns i listan Tidigare.
  const [showPast, setShowPast] = useState(false);
  const strip = useMemo(() => (sessions ? stripSessions(sessions, selected?.id) : []), [sessions, selected?.id]);
  const hasOlder = !!sessions && sessions.some((s) => !isUpcoming(s));
  const videoCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of isCoach ? coachVideos : myVideos) if (v.sessionId) m.set(v.sessionId, (m.get(v.sessionId) ?? 0) + 1);
    return m;
  }, [isCoach, coachVideos, myVideos]);

  return (
    <>
      <div className="subheader">
        <div className="subheader-inner">
          {lockedGroup ? (
            <span className="group-select group-fixed" aria-label="Grupp">{lockedGroup}</span>
          ) : (
            <label className="group-select">
              <span className="sr-only">Grupp</span>
              <select value={group} onChange={(e) => { pickGroup(e.target.value as Group); setParams({}, { replace: true }); }}>
                {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
          )}
          {sessions && sessions.length > 0 && (
            <DateStrip sessions={strip} selectedId={selected?.id} nextId={next?.id} onSelect={select} onHistory={hasOlder ? () => setShowPast(true) : undefined} />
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
        {selected && !isCoach && <SessionVideos videos={sessionVideos} analyses={myAnalyses} showFor={riders.length > 1} />}
        {selected && !isCoach && <SessionAnalyses list={withoutFilm(myAnalyses.filter((a) => a.sessionId === selected.id), sessionVideos)} showFor={riders.length > 1} />}
        {selected && isCoach && <CoachSessionVideos sessionId={selected.id} videos={coachVideos.filter((v) => v.sessionId === selected.id)} names={riderNames} onHide={(id) => setCoachVideos((l) => l.filter((v) => v.id !== id))} onReload={loadCoachVideos} />}
        {selected && isCoach && <CoachAnalyses refresh={refresh} sessionId={selected.id} names={riderNames} films={coachVideos} />}
      </main>
      {showPast && sessions && (
        <PastSessions
          group={group}
          sessions={sessions}
          videoCounts={videoCounts}
          selectedId={selected?.id}
          onSelect={(id) => { select(id); setShowPast(false); window.scrollTo({ top: 0 }); }}
          onClose={() => setShowPast(false)}
        />
      )}
    </>
  );
}

/** Den inloggade åkarens analyser från passet som inte hör till någon av filmerna. */
function SessionAnalyses({ list, showFor }: { list: MyAnalysis[]; showFor: boolean }) {
  if (list.length === 0) return null;
  return (
    <section className="my-videos">
      <h2 className="section-title">ÅKARANALYSER · {list.length}</h2>
      <div className="exercise-list analysis-list">
        {list.map((a) => <AnalysisCard key={a.id} a={a} meta={showFor ? a.for.join(', ') : undefined} />)}
      </div>
    </section>
  );
}

/** Den inloggade åkarens filmer från passet, med tränarens analys under. */
function SessionVideos({ videos, analyses, showFor }: { videos: MyVideo[]; analyses: MyAnalysis[]; showFor: boolean }) {
  if (videos.length === 0) return null;
  return (
    <section className="my-videos">
      <h2 className="section-title">DINA FILMER FRÅN PASSET · {videos.length}</h2>
      <div className="exercise-list analysis-list">
        {videos.map((v) => (
          <article key={v.id} className="card exercise">
            <VideoEmbed youtubeId={v.youtubeId} title={v.title || 'Film'} />
            <div className="exercise-body">
              <h3>{v.title || 'Film från passet'}</h3>
              {showFor && <p className="small">{v.for.join(', ')}</p>}
            </div>
            <FilmAnalyses list={analyses.filter((a) => a.videoId === v.id)} filmTitle={v.title} />
          </article>
        ))}
      </div>
    </section>
  );
}

/** Tränarens vy: alla filmer från passet och vilka åkare som ser dem. */
function CoachSessionVideos({ sessionId, videos, names, onHide, onReload }: {
  sessionId: string;
  videos: Video[];
  names: Map<string, string>;
  onHide: (id: string) => void;
  onReload: () => void;
}) {
  const del = useVideoDelete(onHide, onReload);
  return (
    <section className="my-videos">
      {del.error && <p className="alert">{del.error}</p>}
      <h2 className="section-title">FILMER FRÅN PASSET · {videos.length}</h2>
      {videos.length === 0 && <p className="muted small">Inga filmer kopplade till passet. <Link to={`/tranare/filmer?pass=${sessionId}`}>Lägg till film</Link></p>}
      <div className="exercise-list">
        {videos.map((v) => (
          <article key={v.id} className="card exercise">
            <VideoEmbed youtubeId={v.youtubeId} title={v.title || 'Film'} />
            <div className="exercise-body">
              <h3>{v.title || 'Film från passet'}</h3>
              <p className="small">Ses av: {[...v.groups.map((g) => `hela ${g}`), ...v.riderIds.map((id) => names.get(id) ?? '?')].join(', ')}</p>
              <div className="video-actions">
                <Link className="small" to={`/tranare/filmer?pass=${sessionId}`}>Ändra filmer</Link>
                <Link className="small" to={`/tranare/akaranalys/ny?pass=${sessionId}&film=${v.id}`}>Åkaranalys</Link>
                <button type="button" className="video-remove" onClick={() => del.remove(v)}>
                  <TrashIcon /> Ta bort
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {del.undoBar}
    </section>
  );
}
