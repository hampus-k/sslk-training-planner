import { useEffect, useRef } from 'react';
import type { Session } from '../lib/api';
import { IconHistory } from './Icons';
import { dayOfMonth, isUpcoming, weekdayShort } from '../lib/dates';

interface Props {
  sessions: Session[];
  selectedId?: string;
  nextId?: string;
  onSelect: (id: string) => void;
  /** Visar knappen Tidigare först i raden. */
  onHistory?: () => void;
}

const label = (s: Session) => (s.start < '12:00' ? 'Fm' : s.start < '17:00' ? 'Em' : 'Kväll');

export function DateStrip({ sessions, selectedId, nextId, onSelect, onHistory }: Props) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  // Scrolla så att det valda passet syns, även om det finns många passerade före.
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [selectedId]);

  return (
    <div className="date-strip" role="tablist" aria-label="Träningspass">
      {onHistory && (
        <button type="button" className="date-chip history" onClick={onHistory} aria-haspopup="dialog">
          <IconHistory />
          <span className="tag">Tidigare</span>
        </button>
      )}
      {sessions.map((s) => {
        const past = !isUpcoming(s);
        const selected = s.id === selectedId;
        return (
          <button
            key={s.id}
            ref={selected ? selectedRef : undefined}
            role="tab"
            aria-selected={selected}
            className={`date-chip${selected ? ' selected' : ''}${past ? ' past' : ''}`}
            onClick={() => onSelect(s.id)}
            title={s.title}
          >
            <span className="dow">{weekdayShort(s.date)}</span>
            <span className="dom">{dayOfMonth(s.date)}</span>
            <span className={`tag${s.id === nextId ? ' next' : ''}`}>
              {s.id === nextId ? 'NÄSTA' : past ? 'Klart' : label(s)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
