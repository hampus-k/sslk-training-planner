import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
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

/** Instagram-logga (vit), för affisch och miniatyr. */
function InstagramGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="#fff" strokeWidth="2" />
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="2" />
      <circle cx="17.3" cy="6.7" r="1.3" fill="#fff" />
    </svg>
  );
}

const igLabel = (ig: string) => (ig.startsWith('reel/') ? 'Reel' : ig.startsWith('tv/') ? 'Video' : 'Inlägg');

/**
 * Instagram-inlägg eller Reel via Instagrams officiella inbäddning (instagram.com/…/embed).
 * Laddas först när man trycker – Instagram sätter annars cookies direkt. Höjden följer
 * inlägget (Instagram skickar sin höjd med postMessage, som deras eget embed-skript läser).
 */
export function InstagramEmbed({ instagram, title }: { instagram: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const url = `https://www.instagram.com/${instagram}/`;

  useEffect(() => {
    if (!playing) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== 'https://www.instagram.com' || e.source !== frame.current?.contentWindow) return;
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        const h = Number(data?.details?.height);
        if (data?.type === 'MEASURE' && h > 100 && h < 3000) setHeight(Math.ceil(h));
      } catch {
        /* andra meddelanden */
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [playing]);

  if (playing) {
    return (
      <div className="ig-embed">
        <iframe
          ref={frame}
          src={`${url}embed/`}
          title={title}
          style={height ? { height } : undefined}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <a className="ig-open" href={url} target="_blank" rel="noopener noreferrer">Öppna i Instagram ↗</a>
      </div>
    );
  }
  return (
    <button type="button" className="video video-poster ig-poster" onClick={() => setPlaying(true)} aria-label={`Visa ${igLabel(instagram).toLowerCase()} på Instagram: ${title}`}>
      <span className="ig-poster-inner">
        <InstagramGlyph size={44} />
        <span className="ig-poster-text">Instagram · {igLabel(instagram)}</span>
        <span className="ig-poster-hint">Tryck för att visa</span>
      </span>
    </button>
  );
}

/** Övningens video: YouTube eller Instagram. */
export function ExerciseVideo({ exercise }: { exercise: Exercise }) {
  return exercise.instagram
    ? <InstagramEmbed instagram={exercise.instagram} title={exercise.name} />
    : <VideoEmbed youtubeId={exercise.youtubeId} title={exercise.name} />;
}

/** Liten bild i listor: videons miniatyr, Instagram-märke eller banans skiss. */
export function Thumb({ exercise }: { exercise: Exercise }) {
  if (exercise.kind === 'bana') {
    return exercise.course?.image
      ? <img className="thumb thumb-course" src={exercise.course.image} alt="" loading="lazy" onError={hide} />
      : <span className="thumb thumb-course" />;
  }
  if (exercise.instagram) {
    return (
      <span className="thumb thumb-ig" role="img" aria-label={`Instagram ${igLabel(exercise.instagram)}`}>
        <InstagramGlyph size={22} />
      </span>
    );
  }
  return <img className="thumb" src={`https://i.ytimg.com/vi/${exercise.youtubeId}/mqdefault.jpg`} alt="" loading="lazy" onError={hide} />;
}
