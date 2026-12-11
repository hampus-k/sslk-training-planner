import type { Exercise, Session } from '../lib/api';
import { categoryLabel } from '../lib/api';
import { longDate } from '../lib/dates';
import { IconClock, IconMountain } from './Icons';
import { VideoEmbed } from './VideoEmbed';

interface Props {
  session: Session;
  exercises: Map<string, Exercise>;
  isNext: boolean;
}

export function SessionView({ session, exercises, isNext }: Props) {
  const items = session.exercises
    .map((se) => ({ se, ex: exercises.get(se.exerciseId) }))
    .filter((x): x is { se: typeof x.se; ex: Exercise } => !!x.ex);
  const focus = [...new Set(items.flatMap((x) => x.ex.categories))].filter((c) => c !== 'inspiration').slice(0, 2);

  return (
    <div className="session">
      <section className="card session-head">
        <div className="chips">
          {isNext && <span className="chip chip-red">NÄSTA PASS</span>}
          {!session.published && <span className="chip chip-grey">UTKAST</span>}
          {focus.map((c) => (
            <span key={c} className="chip chip-blue">{categoryLabel(c)}</span>
          ))}
          {session.groups.map((g) => (
            <span key={g} className="chip chip-outline">{g}</span>
          ))}
        </div>
        <h1>{session.title}</h1>
        <div className="meta">
          <div><IconClock /> {longDate(session.date)} · {session.start}–{session.end}</div>
          {session.place && <div><IconMountain /> {session.place}</div>}
        </div>
        {session.description && <p className="prewrap">{session.description}</p>}
      </section>

      {items.length > 0 && <h2 className="section-title">ÖVNINGAR · {items.length}</h2>}
      <div className="exercise-list">
        {items.map(({ se, ex }, i) => (
          <article key={`${ex.id}-${i}`} className="card exercise">
            <VideoEmbed youtubeId={ex.youtubeId} title={ex.name} />
            <div className="exercise-body">
              <h3><span className="num">{i + 1}</span>{ex.name}</h3>
              {se.text && <p className="prewrap">{se.text}</p>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
