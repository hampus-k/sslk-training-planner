import type { ReactNode } from 'react';
import { analysisImageUrl, type MyAnalysis } from '../lib/api';
import { AnalysisImage } from './AnalysisImage';

type CardData = Pick<MyAnalysis, 'id' | 'title' | 'note' | 'height' | 'shapes'>;

/** Åkaranalys så som åkaren ser den. meta visas ovanför rubriken, children under kommentaren. */
export function AnalysisCard({ a, src = analysisImageUrl(a.id), meta, children }: { a: CardData; src?: string; meta?: ReactNode; children?: ReactNode }) {
  return (
    <article className="card exercise">
      {a.height !== undefined && <AnalysisImage src={src} height={a.height} shapes={a.shapes} alt={a.title || 'Stillbild med markeringar'} />}
      <div className="exercise-body">
        {meta && <span className="muted small">{meta}</span>}
        <h3>{a.title || 'Åkaranalys'}</h3>
        {a.note && <p className="prewrap coach-text">{a.note}</p>}
        {children}
      </div>
    </article>
  );
}

/** Åkaranalyserna som hör till en film, i filmens eget kort. */
export function FilmAnalyses({ list, filmTitle }: { list: CardData[]; filmTitle: string }) {
  return (
    <>
      {list.map((a) => (
        <section key={a.id} className="film-analysis">
          {a.height !== undefined && <AnalysisImage src={analysisImageUrl(a.id)} height={a.height} shapes={a.shapes} alt="Stillbild ur filmen med tränarens markeringar" />}
          <div className="exercise-body">
            <h4>{a.title && a.title !== filmTitle ? a.title : 'Åkaranalys'}</h4>
            {a.note && <p className="prewrap coach-text">{a.note}</p>}
          </div>
        </section>
      ))}
    </>
  );
}

/** Analyserna som inte visas under någon av filmerna. */
export const withoutFilm = <T extends { videoId?: string }>(list: T[], films: { id: string }[]) =>
  list.filter((a) => !films.some((f) => f.id === a.videoId));
