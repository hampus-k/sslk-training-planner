import { useMemo, useState, type FormEvent } from 'react';
import type { AnalysisInput, Group, RiderInfo, Session } from '../lib/api';
import type { Picture } from '../lib/picture';
import type { Shape } from '../lib/shapes';
import { AnalysisDrawing } from './AnalysisDrawing';

export type AnalysisFields = Omit<AnalysisInput, 'shapes'>;

interface Props {
  /** Saknas när analysen bara är text. */
  picture: Picture | null;
  initial: AnalysisFields & { shapes: Shape[] };
  riders: RiderInfo[];
  sessions: Session[];
  onSave: (input: AnalysisInput) => Promise<void>;
  onCancel: () => void;
}

/** Rita på bilden, skriv kommentaren och välj åkare. */
export function AnalysisForm({ picture, initial, riders, sessions, onSave, onCancel }: Props) {
  const [form, setForm] = useState<AnalysisFields>(initial);
  const [shapes, setShapes] = useState<Shape[]>(initial.shapes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ridersByGroup = useMemo(() => {
    const m = new Map<Group, RiderInfo[]>();
    for (const r of riders) m.set(r.group, [...(m.get(r.group) ?? []), r]);
    return [...m].sort(([a], [b]) => a.localeCompare(b, 'sv', { numeric: true }));
  }, [riders]);

  // Passen närmast valt datum först
  const sessionOptions = useMemo(() => {
    const day = (d: string) => Date.parse(d) / 864e5;
    return [...sessions].sort((a, b) => Math.abs(day(a.date) - day(form.date)) - Math.abs(day(b.date) - day(form.date))).slice(0, 30);
  }, [sessions, form.date]);

  const toggleRider = (id: string) =>
    setForm((f) => ({ ...f, riderIds: f.riderIds.includes(id) ? f.riderIds.filter((x) => x !== id) : [...f.riderIds, id] }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave({ ...form, sessionId: form.sessionId || undefined, shapes });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="analysis-editor" onSubmit={submit}>
      {picture && <div className="card analysis-draw-card"><AnalysisDrawing picture={picture} shapes={shapes} onChange={setShapes} /></div>}
      <div className="card form">
        <label>Kommentar till åkaren
          <textarea rows={4} required={!picture} maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="t.ex. Bra tryck på ytterskidan! Prova att …" />
        </label>
        <fieldset>
          <legend>Vilka åkare får se analysen?</legend>
          {ridersByGroup.length === 0 && <p className="muted small">Inga åkare än. Lägg till dem under Åkare först.</p>}
          {ridersByGroup.map(([g, list]) => (
            <div key={g} className="rider-pick">
              <span className="muted small">{g}</span>
              <div className="chips">
                {list.map((r) => (
                  <button key={r.id} type="button" className={`toggle${form.riderIds.includes(r.id) ? ' on' : ''}`} aria-pressed={form.riderIds.includes(r.id)} onClick={() => toggleRider(r.id)}>{r.name}</button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
        <label>Rubrik (valfritt)<input maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="t.ex. Ytterskidan i svängen" /></label>
        <div className="grid-2">
          <label>Datum<input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          <label>Pass (valfritt)
            <select value={form.sessionId ?? ''} onChange={(e) => {
              const s = sessions.find((x) => x.id === e.target.value);
              setForm({ ...form, sessionId: e.target.value, date: s?.date ?? form.date });
            }}>
              <option value="">Inget pass</option>
              {sessionOptions.map((s) => <option key={s.id} value={s.id}>{s.date} · {s.title} ({s.groups.join(', ')})</option>)}
            </select>
          </label>
        </div>
        {error && <p className="alert">{error}</p>}
        <div className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Avbryt</button>
          <button type="submit" className="btn btn-primary" disabled={busy || form.riderIds.length === 0}>{busy ? 'Sparar…' : 'Spara'}</button>
        </div>
      </div>
    </form>
  );
}
