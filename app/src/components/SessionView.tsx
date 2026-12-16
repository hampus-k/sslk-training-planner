import type { Exercise, Session } from '../lib/api';
import { categoryColor, categoryLabel, useCategories } from '../lib/categories';
import { CategoryChips } from './CategoryChips';
import { ExerciseDescription } from './ExerciseDescription';
import { longDate } from '../lib/dates';
import { IconClock, IconMountain } from './Icons';
import { CourseChips, CourseDetails, CourseImage } from './CourseView';
import { VideoEmbed } from './VideoEmbed';

interface Props {
  session: Session;
  exercises: Map<string, Exercise>;
  isNext: boolean;
}

export function SessionView({ session, exercises, isNext }: Props) {
  useCategories();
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
            <span key={c} className={`chip cat-chip cat-${categoryColor(c)}`}>{categoryLabel(c)}</span>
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
            {ex.kind === 'bana' ? <CourseImage exercise={ex} /> : <VideoEmbed youtubeId={ex.youtubeId} title={ex.name} />}
            <div className="exercise-body">
              {ex.kind === 'bana' && <CourseChips exercise={ex} />}
              <h3><span className="num">{i + 1}</span>{ex.name}</h3>
              {ex.kind !== 'bana' && <CategoryChips ids={ex.categories} small />}
              {se.text && <p className="prewrap coach-text">{se.text}</p>}
              {ex.kind !== 'bana' && <ExerciseDescription text={ex.description} />}
              {ex.kind === 'bana' && <CourseDetails exercise={ex} />}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
