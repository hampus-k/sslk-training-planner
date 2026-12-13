import { useMemo, useState } from 'react';
import type { Exercise, SessionExercise } from '../lib/api';
import { ExercisePicker } from './ExercisePicker';
import { IconClose, IconDown, IconPlus, IconUp } from './Icons';
import { Thumb } from './VideoEmbed';

interface Props {
  value: SessionExercise[];
  onChange: (list: SessionExercise[]) => void;
  bank: Exercise[];
}

/** Övningslista med egen text per övning, ordning och val ur övningsbanken (pass och mallar). */
export function ExerciseListEditor({ value, onChange, bank }: Props) {
  const [picking, setPicking] = useState(false);
  const byId = useMemo(() => new Map(bank.map((e) => [e.id, e])), [bank]);

  const move = (i: number, d: -1 | 1) => {
    const list = [...value];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    onChange(list);
  };

  return (
    <>
      <h2 className="section-title">ÖVNINGAR · {value.length}</h2>
      {value.map((se, i) => {
        const ex = byId.get(se.exerciseId);
        return (
          <article key={`${se.exerciseId}-${i}`} className="card edit-ex">
            <div className="edit-ex-row">
              {ex && <Thumb youtubeId={ex.youtubeId} />}
              <span className="edit-ex-name">{i + 1}. {ex?.name ?? `Okänd övning (${se.exerciseId})`}</span>
              <span className="edit-ex-actions">
                <button type="button" className="icon-btn" aria-label="Flytta upp" disabled={i === 0} onClick={() => move(i, -1)}><IconUp /></button>
                <button type="button" className="icon-btn" aria-label="Flytta ned" disabled={i === value.length - 1} onClick={() => move(i, 1)}><IconDown /></button>
                <button type="button" className="icon-btn" aria-label="Ta bort övning" onClick={() => onChange(value.filter((_, j) => j !== i))}><IconClose /></button>
              </span>
            </div>
            <label className="small-label">Text till åkarna
              <textarea rows={2} maxLength={500} value={se.text} placeholder="Syfte, antal åk, vad ska man känna…"
                onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
            </label>
          </article>
        );
      })}
      <button type="button" className="add-btn" onClick={() => setPicking(true)}><IconPlus /> Lägg till från övningsbanken</button>

      {picking && (
        <ExercisePicker
          exercises={bank}
          alreadySelected={value.map((e) => e.exerciseId)}
          onCancel={() => setPicking(false)}
          onDone={(ids) => {
            setPicking(false);
            onChange([...value, ...ids.map((exerciseId) => ({ exerciseId, text: '' }))]);
          }}
        />
      )}
    </>
  );
}
