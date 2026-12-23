import type { ReactNode } from 'react';
import { analysisImageUrl, type MyAnalysis } from '../lib/api';
import { AnalysisImage } from './AnalysisImage';

type CardData = Pick<MyAnalysis, 'id' | 'title' | 'note' | 'height' | 'shapes'>;

/** Åkaranalys så som åkaren ser den. meta visas ovanför rubriken, children under kommentaren. */
export function AnalysisCard({ a, src = analysisImageUrl(a.id), meta, children }: { a: CardData; src?: string; meta?: ReactNode; children?: ReactNode }) {
  return (
    <article className="card exercise">
      <AnalysisImage src={src} height={a.height} shapes={a.shapes} alt={a.title || 'Stillbild med markeringar'} />
      <div className="exercise-body">
        {meta && <span className="muted small">{meta}</span>}
        <h3>{a.title || 'Åkaranalys'}</h3>
        {a.note && <p className="prewrap coach-text">{a.note}</p>}
        {children}
      </div>
    </article>
  );
}
