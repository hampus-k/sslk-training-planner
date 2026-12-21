import type { Group, Role, UserInfo } from './api';

export type UserFilter = { query: string; role: Role | null; groups: Group[] };

/**
 * Filtrering på sidan Användare. Namnsökning är skiftlägesokänslig.
 * Gruppfiltret har flerval: användaren visas om hen har någon av de valda grupperna.
 * Admin utan grupper (= alla grupper) visas bara när inget gruppfilter är valt.
 */
export function matchesUser(u: UserInfo, f: UserFilter): boolean {
  const q = f.query.trim().toLowerCase();
  if (q && !u.username.toLowerCase().includes(q)) return false;
  if (f.role && u.role !== f.role) return false;
  if (f.groups.length > 0 && !u.groups.some((g) => f.groups.includes(g))) return false;
  return true;
}
