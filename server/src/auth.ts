// Enkel inloggning med användarnamn och lösenord.
//
// * Lösenord sparas som scrypt-hash med salt, aldrig i klartext.
// * Inloggningen hålls i en HttpOnly-cookie med HMAC-signatur
//   (SESSION_SECRET). Användaren slås upp vid varje anrop, så en borttagen
//   användare loggas ut direkt.
// * Första admin skapas från ADMIN_USERNAME/ADMIN_PASSWORD när det inte finns
//   några användare alls.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { parseGroups, ValidationError, type Group } from './model.js';

/** admin: hela klubben · gruppadmin: tränare + användare i sina grupper · tranare: pass m.m. i sina grupper */
export type Role = 'admin' | 'gruppadmin' | 'tranare';
export const ROLES: readonly Role[] = ['admin', 'gruppadmin', 'tranare'];

/** Får hantera (vissa) användare: admin alla, gruppadmin tränare i sina grupper. */
export const canManageUsers = (me: CurrentUser) => me.role === 'admin' || me.role === 'gruppadmin';

/**
 * Får me helt hantera target (lösenord, ta bort)? Admin: alla. Gruppadmin: tränare
 * vars alla grupper är gruppadminens (en tränare som även har andra grupper rörs inte).
 */
export function canFullyManageUser(me: CurrentUser, target: { username: string; role: Role; groups?: readonly string[] }): boolean {
  if (me.role === 'admin') return true;
  if (me.role !== 'gruppadmin' || target.role !== 'tranare') return false;
  const g = target.groups ?? [];
  return g.length > 0 && g.every((x) => (me.groups as readonly string[]).includes(x));
}

/** Gruppadmin får bara lägga till/ta bort sina egna grupper hos en tränare; övriga grupper måste vara oförändrade. */
export function groupChangeAllowed(me: CurrentUser, target: { role: Role }, oldGroups: readonly string[], newGroups: readonly string[]): boolean {
  if (me.role === 'admin') return true;
  if (me.role !== 'gruppadmin' || target.role !== 'tranare') return false;
  const mine = me.groups as readonly string[];
  const others = (l: readonly string[]) => l.filter((g) => !mine.includes(g)).sort().join(',');
  return others(oldGroups) === others(newGroups);
}

export interface User {
  username: string;
  role: Role;
  /** Grupper som tränaren ansvarar för. Admin hanterar alla grupper oavsett. */
  groups?: Group[];
  passwordHash: string;
  createdAt: string;
}

export interface CurrentUser {
  username: string;
  role: Role;
  groups: Group[];
}

/** Admin utan tilldelade grupper hanterar alla grupper; annars gäller de tilldelade. */
export const hasAllGroups = (user: CurrentUser) => user.role === 'admin' && user.groups.length === 0;

/** Får användaren hantera pass/åkare/filmer i alla dessa grupper? */
export function canManage(user: CurrentUser, groups: readonly Group[]): boolean {
  return hasAllGroups(user) || groups.every((g) => user.groups.includes(g));
}

/** Hör gruppen till användarens grupper? */
export const inMyGroups = (user: CurrentUser, g: Group) => hasAllGroups(user) || user.groups.includes(g);

export const COOKIE = 'sslk_session';
const SESSION_DAYS = 30;
const USERNAME_RE = /^[a-z0-9._-]{2,40}$/;

// ---------- Lösenord ----------

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [kind, saltB64, hashB64] = stored.split('$');
  if (kind !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length);
  return timingSafeEqual(actual, expected);
}

// ---------- Sessionscookie ----------

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (isLocal()) return 'lokal-utveckling-inte-hemlig';
  throw new Error('SESSION_SECRET saknas eller är kortare än 16 tecken');
}

const isLocal = () => !process.env.WEBSITE_SITE_NAME && !process.env.WEBSITE_INSTANCE_ID;

const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url');

export function createToken(username: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: now + SESSION_DAYS * 864e5 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Returnerar användarnamnet om token är äkta och inte har gått ut. */
export function readToken(token: string, now = Date.now()): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof u === 'string' && typeof exp === 'number' && exp > now ? u : null;
  } catch {
    return null;
  }
}

export function tokenFromRequest(req: IncomingMessage, name = COOKIE): string | null {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

/** Inloggningen från en webbapp på en annan adress, där cookien inte skickas med: `Authorization: Bearer <token>`. */
export const bearerToken = (req: IncomingMessage): string | null =>
  /^Bearer ([\w.-]+)$/.exec(req.headers.authorization ?? '')?.[1] ?? null;

/** Signerar valfri JSON-data (används för åkarnas cookie). */
export function signData(data: unknown): string {
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Läser signerad JSON-data, eller null om signaturen inte stämmer. */
export function readSigned<T>(token: string | null): T | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

/** Secure-flaggan sätts överallt utom lokalt (http://localhost). */
export function cookieAttrs(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-host'];
  const host = (Array.isArray(fwd) ? fwd[0] : fwd) ?? req.headers.host ?? '';
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || isLocal();
  return `Path=/; HttpOnly; SameSite=Lax${local ? '' : '; Secure'}`;
}

export const loginCookie = (req: IncomingMessage, token: string) =>
  `${COOKIE}=${token}; ${cookieAttrs(req)}; Max-Age=${SESSION_DAYS * 86400}`;

export const logoutCookie = (req: IncomingMessage) => `${COOKIE}=; ${cookieAttrs(req)}; Max-Age=0`;

// ---------- Validering ----------

export function parseNewUser(body: unknown): { username: string; password: string; role: Role; groups: Group[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  const username = parseUsername(b.username);
  const password = parsePassword(b.password);
  const role = parseRole(b.role ?? 'tranare');
  const groups = parseGroups(b.groups);
  if (role === 'tranare' && groups.length === 0) throw new ValidationError('Välj minst en grupp för tränaren');
  if (role === 'gruppadmin' && groups.length === 0) throw new ValidationError('Välj minst en grupp för gruppadmin');
  return { username, password, role, groups };
}

export function parseRole(v: unknown): Role {
  if (!ROLES.includes(v as Role)) throw new ValidationError('Okänd roll');
  return v as Role;
}

export function parseUsername(v: unknown): string {
  const username = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (!USERNAME_RE.test(username)) {
    throw new ValidationError('Användarnamnet ska vara 2–40 tecken: a–z, 0–9, punkt, bindestreck eller understreck');
  }
  return username;
}

export function parsePassword(v: unknown): string {
  if (typeof v !== 'string' || v.length < 6) throw new ValidationError('Lösenordet ska vara minst 6 tecken');
  if (v.length > 200) throw new ValidationError('Lösenordet är för långt');
  return v;
}

/** Inloggningsuppgifter för första admin, om de är satta. */
export function bootstrapAdmin(): { username: string; password: string } | null {
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  return username && password ? { username, password } : null;
}
