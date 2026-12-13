import { useState, type SyntheticEvent } from 'react';
import type { Exercise } from '../lib/api';

// Utan nät eller om videon tagits bort: visa bara den mörka rutan.
const hide = (e: SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.style.visibility = 'hidden';
};

interface Props {
  youtubeId: string;
  title: string;
}

/**
 * Visar en miniatyrbild och laddar YouTube-spelaren först när man trycker.
 * Sidan blir snabb på mobilnät, och youtube-nocookie.com sätter inga
 * spårningscookies förrän videon spelas.
 */
export function VideoEmbed({ youtubeId, title }: Props) {
  const [playing, setPlaying] = useState(false);

  if (playing) {
    return (
      <div className="video">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0&playsinline=1`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  return (
    <button type="button" className="video video-poster" onClick={() => setPlaying(true)} aria-label={`Spela video: ${title}`}>
      <img src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`} alt="" loading="lazy" onError={hide} />
      <svg className="video-play" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#C8102E" />
        <path d="M26 21l18 11-18 11z" fill="#fff" />
      </svg>
    </button>
  );
}

/** Liten bild i listor: videons miniatyr eller banans skiss. */
export function Thumb({ exercise }: { exercise: Exercise }) {
  if (exercise.kind === 'bana') {
    return exercise.course?.image
      ? <img className="thumb thumb-course" src={exercise.course.image} alt="" loading="lazy" onError={hide} />
      : <span className="thumb thumb-course" />;
  }
  return <img className="thumb" src={`https://i.ytimg.com/vi/${exercise.youtubeId}/mqdefault.jpg`} alt="" loading="lazy" onError={hide} />;
}
