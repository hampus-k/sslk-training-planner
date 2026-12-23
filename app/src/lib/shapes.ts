// Markeringar på en bildanalys. Bildens bredd är alltid 1000 enheter, så att strecken
// hamnar rätt oavsett skärmstorlek.
export type ShapeType = 'line' | 'arrow' | 'circle';
export type ShapeColor = 'red' | 'yellow' | 'blue';

/** Cirkel: (x1, y1) är mitten och (x2, y2) en punkt på kanten. */
export interface Shape {
  type: ShapeType;
  color: ShapeColor;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const WIDTH = 1000;
export const MAX_SHAPES = 40;

export const length = (s: Shape) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);

/** Avstånd från punkten till strecket respektive cirkelns kant. */
export function distance(s: Shape, p: Point): number {
  if (s.type === 'circle') return Math.abs(Math.hypot(p.x - s.x1, p.y - s.y1) - length(s));
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2));
  return Math.hypot(p.x - s.x1 - t * dx, p.y - s.y1 - t * dy);
}

/** Närmaste markering inom räckhåll, annars -1. */
export function hitShape(shapes: Shape[], p: Point, reach: number): number {
  let best = -1;
  let bestDistance = reach;
  shapes.forEach((s, i) => {
    const d = distance(s, p);
    if (d <= bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
}

/** Vilken ändpunkt som är inom räckhåll: 1, 2 eller 0 (ingen). */
export function hitHandle(s: Shape, p: Point, reach: number): 0 | 1 | 2 {
  const d1 = Math.hypot(p.x - s.x1, p.y - s.y1);
  const d2 = Math.hypot(p.x - s.x2, p.y - s.y2);
  if (Math.min(d1, d2) > reach) return 0;
  return d1 < d2 ? 1 : 2;
}

export const moveShape = (s: Shape, dx: number, dy: number): Shape => ({ ...s, x1: s.x1 + dx, y1: s.y1 + dy, x2: s.x2 + dx, y2: s.y2 + dy });

export type Corner = 'nw' | 'ne' | 'sw' | 'se';

/** Flyttar ett hörn av beskärningen (andelar 0–1 av bilden) utan att den blir för liten eller hamnar utanför. */
export function dragCorner(r: Rect, corner: Corner, p: Point, min = 0.12): Rect {
  const right = r.x + r.w;
  const bottom = r.y + r.h;
  const x = Math.min(1, Math.max(0, p.x));
  const y = Math.min(1, Math.max(0, p.y));
  const left2 = corner.endsWith('w') ? Math.min(x, right - min) : r.x;
  const right2 = corner.endsWith('e') ? Math.max(x, r.x + min) : right;
  const top2 = corner.startsWith('n') ? Math.min(y, bottom - min) : r.y;
  const bottom2 = corner.startsWith('s') ? Math.max(y, r.y + min) : bottom;
  return { x: left2, y: top2, w: right2 - left2, h: bottom2 - top2 };
}

export const moveRect = (r: Rect, dx: number, dy: number): Rect => ({
  ...r,
  x: Math.min(1 - r.w, Math.max(0, r.x + dx)),
  y: Math.min(1 - r.h, Math.max(0, r.y + dy)),
});
