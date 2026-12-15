import { useEffect, useState } from 'react';

/**
 * Räknare som ökar när sidan blir synlig igen (fliken/appen hämtas upp från bakgrunden,
 * fönstret får fokus) och var `everyMs` medan sidan syns. Lägg den i ett effect-beroende
 * för att hämta om data, så att t.ex. nya filmer syns utan att man laddar om sidan.
 */
export function useRefresh(everyMs = 60_000): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let last = Date.now();
    const bump = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 3000) return;
      last = Date.now();
      setTick((t) => t + 1);
    };
    const timer = window.setInterval(bump, everyMs);
    document.addEventListener('visibilitychange', bump);
    window.addEventListener('focus', bump);
    window.addEventListener('pageshow', bump);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', bump);
      window.removeEventListener('focus', bump);
      window.removeEventListener('pageshow', bump);
    };
  }, [everyMs]);
  return tick;
}
