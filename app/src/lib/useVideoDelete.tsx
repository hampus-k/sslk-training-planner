import { useEffect, useState } from 'react';
import { api, type Video } from './api';

const UNDO_MS = 10000;

/**
 * Ta bort en film direkt och visa "Ångra" en stund (filmen läggs då tillbaka med
 * samma åkare, grupper, pass och åkaranalyser). hide tar bort filmen ur listan på skärmen direkt;
 * reload hämtar om listan från servern.
 */
export function useVideoDelete(hide: (id: string) => void, reload: () => void) {
  const [removed, setRemoved] = useState<{ v: Video; analysisIds: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);

  const remove = async (v: Video) => {
    setError(null);
    hide(v.id);
    try {
      // Analyserna tappar kopplingen när filmen tas bort. Ångra kopplar dem till den nya filmen.
      const analysisIds = (await api.analyses()).filter((a) => a.videoId === v.id).map((a) => a.id);
      await api.deleteVideo(v.id);
      setRemoved({ v, analysisIds });
    } catch (e) {
      setError((e as Error).message);
      reload();
    }
  };

  const undo = async () => {
    if (!removed) return;
    const { v, analysisIds } = removed;
    setRemoved(null);
    try {
      const film = await api.createVideo({ youtube: v.youtubeId, title: v.title, date: v.date, sessionId: v.sessionId, riderIds: v.riderIds, groups: v.groups });
      if (analysisIds.length > 0) {
        const linked = (await api.analyses()).filter((a) => analysisIds.includes(a.id));
        await Promise.all(linked.map(({ height: _, ...a }) => api.updateAnalysis(a.id, { ...a, videoId: film.id })));
      }
    } catch (e) {
      setError((e as Error).message);
    }
    reload();
  };

  const undoBar = removed && (
    <div className="undo-bar" role="status">
      <span>Filmen <strong>{removed.v.title || 'utan titel'}</strong> är borttagen.</span>
      <button type="button" onClick={undo}>Ångra</button>
    </div>
  );

  return { remove, undoBar, error };
}

/** Papperskorgsknapp för en film. */
export function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
