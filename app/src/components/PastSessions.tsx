import { useEffect, useRef } from 'react';
import type { Group, Session } from '../lib/api';
import { dayOfMonth, pastByMonth, weekdayShort } from '../lib/dates';
import { IconClose } from './Icons';

interface Props {
  group: Group;
  sessions: Session[];
  /** Antal filmer per pass (åkarens egna, eller alla för tränare). */
  videoCounts: Map<string, number>;
  selectedId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

/** Lista över säsongens passerade pass, nyast först och per månad. Bladet nerifrån i mobilen. */
export function PastSessions({ group, sessions, videoCounts, selectedId, onSelect, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);
  const months = pastByMonth(sessions);

  return (
    <dialog
      ref={dialogRef}
      className="past-sheet"
      aria-labelledby="past-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      // Tryck utanför bladet (på bakgrunden) stänger.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="past-head">
        <h2 id="past-title">Tidigare pass · {group}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Stäng"><IconClose /></button>
      </div>
      <div className="past-body">
        {months.length === 0 && <p className="muted">Inga tidigare pass den här säsongen.</p>}
        {months.map((m) => (
          <section key={m.month}>
            <h3 className="section-title">{m.month}</h3>
            <ul className="past-list">
              {m.sessions.map((s) => {
                const n = videoCounts.get(s.id) ?? 0;
                return (
                  <li key={s.id}>
                    <button type="button" className={`past-row${s.id === selectedId ? ' selected' : ''}`} onClick={() => onSelect(s.id)}>
                      <span className="past-date"><span>{weekdayShort(s.date)}</span><strong>{dayOfMonth(s.date)}</strong></span>
                      <span className="past-text">
                        <span className="past-title">{s.title}</span>
                        {s.place && <span className="small muted">{s.place}</span>}
                      </span>
                      {n > 0 && <span className="past-videos">▶ {n} {n === 1 ? 'film' : 'filmer'}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  );
}
