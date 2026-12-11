import type { Session } from './api';

const TZ = 'Europe/Stockholm';

/** Dagens datum och klockslag i svensk tid, oavsett telefonens inställning. */
export function nowInSweden(now = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

/** Ett pass räknas som kommande tills det har slutat. */
export function isUpcoming(s: Session, now = nowInSweden()): boolean {
  return s.date > now.date || (s.date === now.date && s.end > now.time);
}

/** Närmaste kommande pass, annars det senaste. Listan måste vara sorterad på datum. */
export function nearestSession(list: Session[], now = nowInSweden()): Session | undefined {
  return list.find((s) => isUpcoming(s, now)) ?? list[list.length - 1];
}

const asDate = (iso: string) => new Date(`${iso}T12:00:00Z`);

export const weekdayShort = (iso: string) =>
  asDate(iso).toLocaleDateString('sv-SE', { weekday: 'short', timeZone: 'UTC' }).replace('.', '').toUpperCase();

export const dayOfMonth = (iso: string) => String(asDate(iso).getUTCDate());

export const longDate = (iso: string) => {
  const s = asDate(iso).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
