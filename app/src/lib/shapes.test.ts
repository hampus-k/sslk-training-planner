import { describe, expect, it } from 'vitest';
import { distance, dragCorner, hitHandle, hitShape, moveRect, moveShape, type Shape } from './shapes';

const line: Shape = { type: 'line', color: 'red', x1: 0, y1: 0, x2: 100, y2: 0 };
const circle: Shape = { type: 'circle', color: 'blue', x1: 500, y1: 500, x2: 550, y2: 500 };

describe('markeringar', () => {
  it('avstånd till streck räknas till närmaste punkt på strecket', () => {
    expect(distance(line, { x: 50, y: 10 })).toBe(10);
    expect(distance(line, { x: 130, y: 40 })).toBe(50);
  });
  it('cirkeln träffas på kanten', () => {
    expect(distance(circle, { x: 500, y: 555 })).toBe(5);
    expect(hitShape([line, circle], { x: 500, y: 500 }, 20)).toBe(-1);
    expect(hitShape([line, circle], { x: 455, y: 500 }, 20)).toBe(1);
  });
  it('ändpunkter och flytt', () => {
    expect(hitHandle(line, { x: 95, y: 5 }, 20)).toBe(2);
    expect(hitHandle(line, { x: 50, y: 0 }, 20)).toBe(0);
    expect(moveShape(line, 5, 6)).toMatchObject({ x1: 5, y1: 6, x2: 105, y2: 6 });
  });
});

describe('beskärning', () => {
  const r = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };
  it('hörn stannar i bilden och beskärningen blir aldrig för liten', () => {
    expect(dragCorner(r, 'nw', { x: -1, y: 0.1 }).x).toBe(0);
    expect(dragCorner(r, 'se', { x: 0, y: 0 }).w).toBeCloseTo(0.12);
  });
  it('flytt stannar i bilden', () => {
    expect(moveRect(r, 5, -5)).toMatchObject({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
  });
});
