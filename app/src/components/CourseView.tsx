import type { Exercise } from '../lib/api';

const KUNSKAPSARENAN = 'cms.kunskapsarenan.se';

/** Skissen för en metodisk bana. Tryck för att öppna bilden i full storlek. */
export function CourseImage({ exercise }: { exercise: Exercise }) {
  const image = exercise.course?.image;
  if (!image) return <div className="course-image course-image-empty">Ingen skiss</div>;
  const fromSsf = image.includes(KUNSKAPSARENAN);
  return (
    <a className="course-image" href={image} target="_blank" rel="noopener noreferrer" aria-label={`Visa skissen för ${exercise.name} i full storlek`}>
      <img src={image} alt={`Skiss: ${exercise.name}`} loading="lazy" />
      {fromSsf && <span className="course-credit">Bild: Svenska Skidförbundet</span>}
    </a>
  );
}

/** Ålder, nivå och fokus som etiketter. */
export function CourseChips({ exercise }: { exercise: Exercise }) {
  const c = exercise.course;
  return (
    <div className="chips">
      <span className="chip chip-red">METODISK BANA</span>
      {c?.age && <span className="chip chip-blue">{c.age}</span>}
      {c?.level && <span className="chip chip-blue">{c.level}</span>}
    </div>
  );
}

/** Instruktionerna för en bana. */
export function CourseDetails({ exercise }: { exercise: Exercise }) {
  const c = exercise.course;
  if (!c) return null;
  const rows: [string, string][] = [
    ['Fokus', c.focus],
    ['Så sätter du banan', c.setup],
    ['Uppgift', c.task],
    ['Syfte', c.purpose],
    ['Utmana', c.challenge],
  ];
  return (
    <>
      <dl className="course-details">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd className="prewrap">{v}</dd></div>
        ))}
      </dl>
      {c.source && (
        <p className="course-source">
          Efter Svenska Skidförbundets Ledarguide · <a href={c.source} target="_blank" rel="noopener noreferrer">Kunskapsarenan</a>
        </p>
      )}
    </>
  );
}
