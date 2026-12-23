import type { ReactNode } from 'react';
import { length, WIDTH, type Shape } from '../lib/shapes';

function arrowHead(s: Shape): string {
  const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
  const size = Math.min(42, Math.max(20, length(s) * 0.4));
  const wing = (turn: number) => `${s.x2 - size * Math.cos(angle + turn)},${s.y2 - size * Math.sin(angle + turn)}`;
  return `${wing(0.5)} ${s.x2},${s.y2} ${wing(-0.5)}`;
}

function Outline({ s }: { s: Shape }) {
  if (s.type === 'circle') return <circle cx={s.x1} cy={s.y1} r={length(s)} />;
  return (
    <>
      <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} />
      {s.type === 'arrow' && <polyline points={arrowHead(s)} />}
    </>
  );
}

/** Vit kant runt strecket, så att det syns mot både snö och skog. */
export const ShapeMark = ({ s }: { s: Shape }) => (
  <g className={`mark mark-${s.color}`}>
    <g className="mark-halo"><Outline s={s} /></g>
    <g className="mark-line"><Outline s={s} /></g>
  </g>
);

/** Stillbild med markeringar. Höjden är given i förväg, så att sidan inte hoppar när bilden laddas. */
export function AnalysisImage({ src, height, shapes, alt, children }: { src: string; height: number; shapes: Shape[]; alt: string; children?: ReactNode }) {
  return (
    <div className="analysis-image">
      <div className="analysis-frame" style={{ aspectRatio: `${WIDTH} / ${height}`, maxWidth: `calc(68vh * ${WIDTH / height})` }}>
        <img src={src} alt={alt} loading="lazy" draggable={false} />
        <svg viewBox={`0 0 ${WIDTH} ${height}`} aria-hidden="true">
          {shapes.map((s, i) => <ShapeMark key={i} s={s} />)}
        </svg>
        {children}
      </div>
    </div>
  );
}
