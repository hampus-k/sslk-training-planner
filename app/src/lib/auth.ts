import { useEffect, useState } from 'react';
import { GROUPS, type Group } from './api';

export type Role = 'admin' | 'gruppadmin' | 'tranare';

export interface CurrentUser {
  username: string;
  role: Role;
  groups: Group[];
}

export interface AuthState {
  loading: boolean;
  user: CurrentUser | null;
  isCoach: boolean;
  isAdmin: boolean;
  /** Gruppadmin: hanterar tränare i sina grupper */
  isGroupAdmin: boolean;
  /** Admin eller gruppadmin: får öppna sidan Användare */
  canManageUsers: boolean;
  /** Admin utan tilldelade grupper – hanterar alla grupper. */
  allGroups: boolean;
  /** Grupper användaren får planera pass för (admin utan grupper: alla). */
  myGroups: Group[];
}

// Delas mellan alla komponenter så att inloggning/utloggning syns överallt direkt.
let current: CurrentUser | null = null;
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function load(): Promise<void> {
  loaded ??= fetch('/api/auth/me', { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((u: CurrentUser | null) => {
      current = u;
    })
    .catch(() => {
      current = null;
    });
  return loaded;
}

export function useAuth(): AuthState {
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
  const isAdmin = current?.role === 'admin';
  const allGroups = isAdmin && (current?.groups ?? []).length === 0;
  const myGroups = allGroups ? [...GROUPS] : (current?.groups ?? []);
  const isGroupAdmin = current?.role === 'gruppadmin';
  return { loading, user: current, isCoach: current !== null, isAdmin, isGroupAdmin, canManageUsers: isAdmin || isGroupAdmin, allGroups, myGroups };
}

export async function login(username: string, password: string): Promise<void> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Inloggningen misslyckades');
  current = data as CurrentUser;
  loaded = Promise.resolve();
  notify();
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
  current = null;
  loaded = Promise.resolve();
  notify();
}
