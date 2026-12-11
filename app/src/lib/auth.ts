import { useEffect, useState } from 'react';

export const ROLE_COACH = 'tranare';

interface ClientPrincipal {
  userDetails: string;
  userRoles: string[];
}

export interface AuthState {
  loading: boolean;
  user: ClientPrincipal | null;
  isCoach: boolean;
}

let cached: Promise<ClientPrincipal | null> | null = null;

function loadPrincipal(): Promise<ClientPrincipal | null> {
  cached ??= fetch('/.auth/me')
    .then((r) => (r.ok ? r.json() : { clientPrincipal: null }))
    .then((d) => (d.clientPrincipal as ClientPrincipal | null) ?? null)
    .catch(() => null);
  return cached;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ loading: true, user: null, isCoach: false });
  useEffect(() => {
    let alive = true;
    loadPrincipal().then((user) => {
      if (alive) setState({ loading: false, user, isCoach: !!user?.userRoles.includes(ROLE_COACH) });
    });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

export const loginUrl = (provider: 'aad' | 'github', returnTo = '/tranare') =>
  `/.auth/login/${provider}?post_login_redirect_uri=${encodeURIComponent(returnTo)}`;

export const logoutUrl = '/.auth/logout?post_logout_redirect_uri=/';
