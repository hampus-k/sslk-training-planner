import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as RPointerEvent } from 'react';
import { exportPicture, readPicture, toCanvas, type Picture } from '../lib/picture';
import { dragCorner, moveRect, type Corner, type Point, type Rect } from '../lib/shapes';

const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };

/** Hämtar stillbilden: ur en film i telefonen eller från en skärmdump, och beskär den. */
export function AnalysisSource({ onDone }: { onDone: (p: Picture) => void }) {
  const [film, setFilm] = useState<File | null>(null);
  const [still, setStill] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = (use: (f: File) => void) => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setError(null);
    if (file) use(file);
  };

  if (still) return <Crop source={still} onBack={() => setStill(null)} onDone={(r) => onDone(exportPicture(still, r))} />;
  if (film) return <FramePicker file={film} onBack={() => setFilm(null)} onPick={setStill} />;

  return (
    <section className="card form">
      <h2>Välj bild</h2>
      <label className="source-pick">
        <input className="sr-only" type="file" accept="video/*" onChange={pick(setFilm)} />
        <strong>Ta bild ur en film</strong>
        <span>Välj originalfilmen i telefonen och pausa där du vill. Filmen laddas inte upp.</span>
      </label>
      <label className="source-pick">
        <input className="sr-only" type="file" accept="image/*" onChange={pick((f) => { readPicture(f).then(setStill).catch((e: Error) => setError(e.message)); })} />
        <strong>Använd en skärmdump eller ett foto</strong>
        <span>Passar när filmen bara finns på YouTube: pausa filmen och ta en skärmdump.</span>
      </label>
      {error && <p className="alert">{error}</p>}
    </section>
  );
}

const time = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0').replace('.', ',')}`;

function FramePicker({ file, onBack, onPick }: { file: File; onBack: () => void; onPick: (c: HTMLCanvasElement) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const v = video.current!;
    const url = URL.createObjectURL(file);
    v.src = url;
    return () => {
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Tidsvisningen följer med mjukt under uppspelning (timeupdate kommer bara några gånger per sekund).
  useEffect(() => {
    if (!playing) return;
    let id = requestAnimationFrame(function tick() {
      setNow(video.current?.currentTime ?? 0);
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing]);

  const seek = (t: number) => {
    const v = video.current!;
    v.pause();
    v.currentTime = Math.min(Math.max(0, t), duration);
    setNow(v.currentTime);
  };
  const toggle = () => {
    const v = video.current!;
    if (!v.paused) return v.pause();
    v.playbackRate = slow ? 0.25 : 1;
    v.play().catch(() => setError('Filmen kunde inte spelas upp.'));
  };
  const toggleSlow = () => {
    setSlow(!slow);
    video.current!.playbackRate = slow ? 1 : 0.25;
  };
  const take = () => {
    const v = video.current!;
    v.pause();
    onPick(toCanvas(v, v.videoWidth, v.videoHeight));
  };

  return (
    <section className="card form">
      <h2>Stanna filmen där du vill</h2>
      <video
        ref={video}
        className="frame-video"
        playsInline
        muted
        preload="auto"
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          // iPhone visar ingen bild förrän filmen spelats eller spolats
          e.currentTarget.currentTime = 0.001;
        }}
        onLoadedData={() => setReady(true)}
        onSeeking={() => setReady(false)}
        onSeeked={(e) => { setReady(true); setNow(e.currentTarget.currentTime); }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setError('Filmen går inte att öppna i den här webbläsaren. Ta en skärmdump i stället.')}
        onClick={toggle}
      />
      <input className="scrubber" type="range" min={0} max={duration || 1} step={0.01} value={now} onChange={(e) => seek(Number(e.target.value))} aria-label="Plats i filmen" />
      <div className="frame-controls">
        <button type="button" className="btn btn-ghost" onClick={() => seek(now - 1 / 30)} aria-label="En bildruta bakåt">− 1 bild</button>
        <button type="button" className="btn btn-ghost" onClick={toggle}>{playing ? 'Pausa' : 'Spela'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => seek(now + 1 / 30)} aria-label="En bildruta framåt">+ 1 bild</button>
      </div>
      <div className="frame-info">
        <button type="button" className={`toggle${slow ? ' on' : ''}`} aria-pressed={slow} onClick={toggleSlow}>Slow motion</button>
        <span className="muted small">{time(now)} av {time(duration)}</span>
      </div>
      {error && <p className="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onBack}>Tillbaka</button>
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={take} disabled={!ready || !!error}>Ta bild</button>
      </div>
    </section>
  );
}

const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];

function Crop({ source, onBack, onDone }: { source: HTMLCanvasElement; onBack: () => void; onDone: (r: Rect) => void }) {
  const [rect, setRect] = useState<Rect>(FULL);
  const [preview] = useState(() => exportPicture(source, FULL).src);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ corner: Corner | null; from: Point; rect: Rect } | null>(null);

  const at = (e: RPointerEvent): Point => {
    const b = area.current!.getBoundingClientRect();
    return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height };
  };
  const start = (corner: Corner | null) => (e: RPointerEvent) => {
    e.stopPropagation();
    area.current!.setPointerCapture(e.pointerId);
    drag.current = { corner, from: at(e), rect };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    setRect(d.corner ? dragCorner(d.rect, d.corner, p) : moveRect(d.rect, p.x - d.from.x, p.y - d.from.y));
  };
  const end = () => { drag.current = null; };
  const pct = (n: number) => `${n * 100}%`;

  return (
    <section className="card form">
      <h2>Beskär runt åkaren</h2>
      <p className="muted small crop-hint">Dra i hörnen. Ju närmare, desto lättare blir det att rita.</p>
      <div className="analysis-image">
        <div
          ref={area}
          className="analysis-frame crop"
          style={{ aspectRatio: `${source.width} / ${source.height}`, maxWidth: `calc(60vh * ${source.width / source.height})` }}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <img src={preview} alt="" draggable={false} />
          <div className="crop-rect" style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }} onPointerDown={start(null)}>
            {CORNERS.map((c) => <span key={c} className={`crop-corner ${c}`} onPointerDown={start(c)} />)}
          </div>
        </div>
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onBack}>Tillbaka</button>
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={() => onDone(rect)}>Rita på bilden</button>
      </div>
    </section>
  );
}
