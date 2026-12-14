import { useEffect, useState } from 'react';
import type { RiderInfo } from './api';

// Åkare som loggat in med sin personliga länk i den här telefonen (kan vara flera syskon).
// Delas mellan komponenterna så att in-/utloggning syns överallt direkt.
let current: RiderInfo[] = [];
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();
// Ökas vid varje in-/utloggning så att ett äldre svar från /api/rider/me inte skriver över den.
let version = 0;
const set = (riders: RiderInfo[]) => {
  version++;
  current = riders;
  loaded = Promise.resolve();
  listeners.forEach((l) => l());
};

function load(): Promise<void> {
  if (loaded) return loaded;
  const v = version;
  loaded = fetch('/api/rider/me', { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : { riders: [] }))
    .then((d: { riders: RiderInfo[] }) => {
      if (v === version) current = d.riders ?? [];
    })
    .catch(() => {
      if (v === version) current = [];
    });
  return loaded;
}

export function useRiders(): { loading: boolean; riders: RiderInfo[] } {
  const [, rerender] = useState(0);
  const [loading, setLoading] = useState(loaded === null);
  useEffect(() => {
    const l = () => rerender((n) => n + 1);
    listeners.add(l);
    load().then(() => setLoading(false));
    return () => {
      listeners.delete(l);
    };
  }, []);
  return { loading, riders: current };
}

async function post(url: string, body: unknown): Promise<RiderInfo[]> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Det gick inte att logga in');
  set(data.riders ?? []);
  return data.riders ?? [];
}

/** Loggar in med nyckeln ur den personliga länken. Returnerar alla inloggade åkare (den nya först). */
export const riderLogin = (key: string) => post('/api/rider/login', { key });

/** Loggar ut en åkare från telefonen. */
export const riderLogout = (id: string) => post('/api/rider/logout', { id });
