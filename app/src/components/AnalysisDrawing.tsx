import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { Picture } from '../lib/picture';
import { hitHandle, hitShape, length, MAX_SHAPES, moveShape, WIDTH, type Point, type Shape, type ShapeColor, type ShapeType } from '../lib/shapes';
import { AnalysisImage } from './AnalysisImage';

type Tool = ShapeType | 'move';

const TOOLS: { id: Tool; label: string; icon: JSX.Element }[] = [
  { id: 'line', label: 'Streck', icon: <path d="M4 18L18 4" /> },
  { id: 'arrow', label: 'Pil', icon: <path d="M4 18L18 4M9 4h9v9" /> },
  { id: 'circle', label: 'Cirkel', icon: <circle cx="11" cy="11" r="7.5" /> },
  { id: 'move', label: 'Flytta', icon: <path d="M11 2.5v17M2.5 11h17M8.5 5L11 2.5 13.5 5M8.5 17l2.5 2.5 2.5-2.5M5 8.5L2.5 11 5 13.5M17 8.5l2.5 2.5-2.5 2.5" /> },
];
const COLORS: { id: ShapeColor; label: string }[] = [
  { id: 'red', label: 'Röd' },
  { id: 'yellow', label: 'Gul' },
  { id: 'blue', label: 'Blå' },
];

/** Räckvidd för fingret, i skärmpunkter */
const REACH = 26;
const MIN_LENGTH = 10;

interface Drag {
  index: number;
  /** 1 eller 2 = ändpunkt, 0 = hela markeringen */
  handle: 0 | 1 | 2;
  from: Point;
  shape: Shape;
  /** Läget före draget, för Ångra */
  before: Shape[];
  /** Skärmpunkter per bildenhet */
  scale: number;
  isNew: boolean;
}

/** Bilden med ritverktyg. Tryck på en markering för att välja den. */
export function AnalysisDrawing({ picture, shapes, onChange }: { picture: Picture; shapes: Shape[]; onChange: (s: Shape[]) => void }) {
  const [tool, setTool] = useState<Tool>('line');
  const [color, setColor] = useState<ShapeColor>('red');
  const [selected, setSelected] = useState(-1);
  const [history, setHistory] = useState<Shape[][]>([]);
  const drag = useRef<Drag | null>(null);

  const commit = (before: Shape[], next: Shape[]) => {
    setHistory((h) => [...h, before]);
    onChange(next);
  };

  const at = (e: RPointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const scale = b.width / WIDTH;
    const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
    return { scale, x: clamp((e.clientX - b.left) / scale, WIDTH), y: clamp((e.clientY - b.top) / scale, picture.height) };
  };

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary || drag.current) return;
    const { scale, x, y } = at(e);
    const from = { x, y };
    const reach = REACH / scale;
    if (tool === 'move') {
      const handle = shapes[selected] ? hitHandle(shapes[selected], from, reach) : 0;
      const index = handle ? selected : hitShape(shapes, from, reach);
      setSelected(index);
      if (index < 0) return;
      drag.current = { index, handle, from, shape: shapes[index], before: shapes, scale, isNew: false };
    } else {
      if (shapes.length >= MAX_SHAPES) return;
      const shape: Shape = { type: tool, color, x1: x, y1: y, x2: x, y2: y };
      drag.current = { index: shapes.length, handle: 2, from, shape, before: shapes, scale, isNew: true };
      setSelected(-1);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const dragged = (d: Drag, p: Point): Shape => {
    if (d.handle === 1) return { ...d.shape, x1: p.x, y1: p.y };
    if (d.handle === 2) return { ...d.shape, x2: p.x, y2: p.y };
    return moveShape(d.shape, p.x - d.from.x, p.y - d.from.y);
  };

  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    const next = [...d.before];
    next[d.index] = dragged(d, at(e));
    onChange(next);
  };

  const up = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || !e.isPrimary) return;
    drag.current = null;
    const p = at(e);
    const s = dragged(d, p);
    if (d.isNew && length(s) * d.scale < MIN_LENGTH) {
      // Bara ett tryck: välj markeringen under fingret i stället för att rita en ny
      onChange(d.before);
      const hit = hitShape(d.before, p, REACH / d.scale);
      if (hit >= 0) {
        setSelected(hit);
        setTool('move');
      }
      return;
    }
    if (!d.isNew && Math.hypot(p.x - d.from.x, p.y - d.from.y) * d.scale < 3) return onChange(d.before);
    const next = [...d.before];
    next[d.index] = s;
    commit(d.before, next);
  };

  const cancel = () => {
    if (drag.current) onChange(drag.current.before);
    drag.current = null;
  };

  const pickTool = (t: Tool) => {
    setTool(t);
    if (t !== 'move') setSelected(-1);
  };
  const pickColor = (c: ShapeColor) => {
    setColor(c);
    if (shapes[selected] && shapes[selected].color !== c) commit(shapes, shapes.map((s, i) => (i === selected ? { ...s, color: c } : s)));
  };
  const undo = () => {
    onChange(history[history.length - 1]);
    setHistory(history.slice(0, -1));
    setSelected(-1);
  };
  const remove = () => {
    commit(shapes, shapes.filter((_, i) => i !== selected));
    setSelected(-1);
  };

  const sel = shapes[selected];
  const activeColor = sel?.color ?? color;

  return (
    <div className="drawing">
      <AnalysisImage src={picture.src} height={picture.height} shapes={shapes} alt="Stillbild att rita på">
        <svg className="draw-surface" viewBox={`0 0 ${WIDTH} ${picture.height}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
          {sel && [[sel.x1, sel.y1], [sel.x2, sel.y2]].map(([x, y], i) => <circle key={i} className="draw-handle" cx={x} cy={y} r={24} />)}
        </svg>
      </AnalysisImage>
      <div className="draw-tools">
        <div className="draw-group" role="group" aria-label="Verktyg">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" className={`draw-tool${tool === t.id ? ' on' : ''}`} aria-pressed={tool === t.id} onClick={() => pickTool(t.id)}>
              <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{t.icon}</svg>
              {t.label}
            </button>
          ))}
        </div>
        <div className="draw-group draw-group-2">
          {COLORS.map((c) => (
            <button key={c.id} type="button" className={`draw-color mark-${c.id}`} aria-label={c.label} aria-pressed={activeColor === c.id} onClick={() => pickColor(c.id)} />
          ))}
          <span className="spacer" />
          <button type="button" className="btn btn-danger-ghost btn-small" onClick={remove} disabled={!sel}>Ta bort</button>
          <button type="button" className="btn btn-ghost btn-small" onClick={undo} disabled={history.length === 0}>Ångra</button>
        </div>
      </div>
    </div>
  );
}
