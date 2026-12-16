import { useId, useState } from 'react';

/** Beskrivningen fälls ut under övningen när man trycker på knappen. */
export function ExerciseDescription({ text, label = 'Beskrivning' }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!text.trim()) return null;
  return (
    <div className={`ex-desc${open ? ' open' : ''}`}>
      <button
        type="button"
        className="ex-desc-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          e.preventDefault(); // inne i en <label> (övningsvalet) ska klicket inte kryssa i övningen
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <svg className="ex-desc-chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {open ? `Dölj ${label.toLowerCase()}` : `Visa ${label.toLowerCase()}`}
      </button>
      <div className="ex-desc-panel" id={id} role="region" aria-label={label} hidden={!open}>
        <p className="prewrap">{text}</p>
      </div>
    </div>
  );
}
