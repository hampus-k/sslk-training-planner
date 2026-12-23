// Åkare och filmer.
//
// Åkare loggar in med en personlig länk (/a/<nyckel>) i stället för lösenord. Länken sätter en
// signerad cookie som kan innehålla flera åkare (syskon i samma telefon). Allt som fungerar utan
// inloggning fortsätter att göra det: inloggningen lägger bara till åkarens egna filmer.
//
// En film är en YouTube-länk (olistad) som visas för utvalda åkare och/eller hela grupper,
// och kan kopplas till ett pass eller ligga fristående.
import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { canManage, cookieAttrs, inMyGroups, readSigned, signData, tokenFromRequest, type CurrentUser } from './auth.js';
import { removeRiderFromAnalyses, unlinkVideoAnalyses } from './analyses.js';
import { HttpError, type Router } from './http.js';
import { GROUPS, isValidId, parseGroups, parseYoutubeId, ValidationError, type Group } from './model.js';
import type { Store } from './store.js';

export interface Rider {
  id: string;
  name: string;
  group: Group;
  /** Hemlig nyckel i den personliga länken */
  key: string;
  createdAt: string;
}

export interface Video {
  id: string;
  youtubeId: string;
  title: string;
  date: string; // YYYY-MM-DD
  /** Passet filmen hör till, om något */
  sessionId?: string;
  /** Åkare som får se filmen */
  riderIds: string[];
  /** Grupper där alla åkare får se filmen */
  groups: Group[];
  createdBy: string;
  createdAt: string;
}

export const RIDER_COOKIE = 'sslk_rider';
const RIDER_DAYS = 180;
const MAX_RIDERS_PER_PHONE = 6;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const newKey = () => randomBytes(18).toString('base64url');

// ---------- Validering ----------

const text = (v: unknown, field: string, max: number, required = true): string => {
  if (v === undefined || v === null || v === '') {
    if (required) throw new ValidationError(`${field} saknas`);
    return '';
  }
  if (typeof v !== 'string') throw new ValidationError(`${field} måste vara text`);
  const s = v.trim();
  if (required && !s) throw new ValidationError(`${field} saknas`);
  if (s.length > max) throw new ValidationError(`${field} får vara högst ${max} tecken`);
  return s;
};

export function parseRider(body: unknown): { name: string; group: Group } {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = text(b.name, 'Namn', 40);
  if (!(GROUPS as readonly unknown[]).includes(b.group)) throw new ValidationError('Välj grupp');
  return { name, group: b.group as Group };
}

export function parseVideo(body: unknown, store: Store): Omit<Video, 'id' | 'createdBy' | 'createdAt'> {
  const b = (body ?? {}) as Record<string, unknown>;
  const youtubeId = parseYoutubeId(text(b.youtube ?? b.youtubeId, 'YouTube-länk', 300));
  if (!youtubeId) throw new ValidationError('Det går inte att läsa ut en YouTube-video ur länken');
  const date = text(b.date, 'Datum', 10);
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) throw new ValidationError('Datum måste vara ÅÅÅÅ-MM-DD');
  let sessionId: string | undefined;
  if (b.sessionId) {
    if (typeof b.sessionId !== 'string' || !isValidId(b.sessionId) || !store.sessions.get(b.sessionId)) {
      throw new ValidationError('Passet finns inte');
    }
    sessionId = b.sessionId;
  }
  const ids = Array.isArray(b.riderIds) ? [...new Set(b.riderIds)] : [];
  if (ids.length > 100 || !ids.every((id) => typeof id === 'string' && store.riders.get(id))) {
    throw new ValidationError('Okänd åkare');
  }
  const groups = parseGroups(b.groups);
  if (ids.length === 0 && groups.length === 0) throw new ValidationError('Välj vilka åkare (eller grupper) som ska se filmen');
  return { youtubeId, title: text(b.title, 'Rubrik', 100, false), date, sessionId, riderIds: ids as string[], groups };
}

/** Grupper som berörs av en film: valda grupper plus de valda åkarnas grupper. */
function videoGroups(v: Pick<Video, 'riderIds' | 'groups'>, store: Store): Group[] {
  const g = new Set<Group>(v.groups);
  for (const id of v.riderIds) {
    const r = store.riders.get(id);
    if (r) g.add(r.group);
  }
  return [...g];
}

// ---------- Åkarnas cookie ----------

interface RiderCookie {
  rs: { r: string; k: string }[]; // åkar-id + början av nyckeln (byts nyckeln slutar cookien gälla)
  exp: number;
}

const keyHint = (key: string) => key.slice(0, 10);

/** Inloggade åkare i den här telefonen (bara de vars länk fortfarande gäller). */
export function ridersFromRequest(req: IncomingMessage, store: Store, now = Date.now()): Rider[] {
  const c = readSigned<RiderCookie>(tokenFromRequest(req, RIDER_COOKIE));
  if (!c || !Array.isArray(c.rs) || typeof c.exp !== 'number' || c.exp < now) return [];
  return c.rs
    .map(({ r, k }) => {
      const rider = typeof r === 'string' ? store.riders.get(r) : null;
      return rider && rider.key.startsWith(k) && k.length === 10 ? rider : null;
    })
    .filter((r): r is Rider => r !== null);
}

const riderCookie = (req: IncomingMessage, riders: Rider[]) =>
  riders.length === 0
    ? `${RIDER_COOKIE}=; ${cookieAttrs(req)}; Max-Age=0`
    : `${RIDER_COOKIE}=${signData({ rs: riders.map((r) => ({ r: r.id, k: keyHint(r.key) })), exp: Date.now() + RIDER_DAYS * 864e5 })}; ${cookieAttrs(req)}; Max-Age=${RIDER_DAYS * 86400}`;

const publicRider = (r: Rider) => ({ id: r.id, name: r.name, group: r.group });

/** Det åkaren får veta om en film: aldrig vilka andra åkare som är med. */
function riderVideo(v: Video, mine: Rider[], store: Store) {
  const forWho = mine.filter((r) => v.riderIds.includes(r.id) || v.groups.includes(r.group)).map((r) => r.name);
  const session = v.sessionId ? store.sessions.get(v.sessionId) : null;
  return {
    id: v.id,
    youtubeId: v.youtubeId,
    title: v.title,
    date: v.date,
    sessionId: session?.published ? session.id : undefined,
    sessionTitle: session?.published ? session.title : undefined,
    for: forWho,
  };
}

export const visibleTo = (v: Video, riders: Rider[]) => riders.some((r) => v.riderIds.includes(r.id) || v.groups.includes(r.group));
const byDateDesc = (a: Video, b: Video) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const notFound = (what: string) => new HttpError(404, `${what} finns inte`);

function denyGroups(me: CurrentUser): HttpError {
  return new HttpError(403, `Du kan bara hantera åkare och filmer i dina grupper (${me.groups.join(', ') || 'inga'})`);
}

/** När ett pass tas bort ligger filmerna kvar, men utan koppling till passet. */
export function unlinkSession(store: Store, sessionId: string): void {
  for (const v of store.videos.list()) {
    if (v.sessionId === sessionId) {
      delete v.sessionId;
      store.videos.put(v);
    }
  }
}

export function addRiderRoutes(r: Router): void {
  // ---------- För åkare ----------

  // Personlig länk: /a/<nyckel> anropar denna. Lägger till åkaren i telefonens cookie.
  r.add('POST', '/api/rider/login', async (ctx) => {
    const b = await ctx.body();
    const key = typeof b.key === 'string' ? b.key.trim() : '';
    const rider = key.length >= 20 ? ctx.store.riders.list().find((x) => x.key === key) : undefined;
    if (!rider) {
      await pause(600);
      throw new HttpError(401, 'Länken gäller inte längre. Be din tränare om en ny.');
    }
    const current = ridersFromRequest(ctx.req, ctx.store).filter((x) => x.id !== rider.id);
    const riders = [rider, ...current].slice(0, MAX_RIDERS_PER_PHONE);
    return { body: { riders: riders.map(publicRider) }, headers: { 'Set-Cookie': riderCookie(ctx.req, riders) } };
  });

  r.add('GET', '/api/rider/me', (ctx) => ({ body: { riders: ridersFromRequest(ctx.req, ctx.store).map(publicRider) } }));

  // Logga ut en åkare (id) eller alla från telefonen.
  r.add('POST', '/api/rider/logout', async (ctx) => {
    const b = await ctx.body();
    const left = typeof b.id === 'string' ? ridersFromRequest(ctx.req, ctx.store).filter((x) => x.id !== b.id) : [];
    return { body: { riders: left.map(publicRider) }, headers: { 'Set-Cookie': riderCookie(ctx.req, left) } };
  });

  // Filmer för de inloggade åkarna (tom lista utan inloggning). ?session=<id> för ett pass.
  r.add('GET', '/api/rider/videos', (ctx) => {
    const mine = ridersFromRequest(ctx.req, ctx.store);
    if (mine.length === 0) return { body: [] };
    const session = ctx.query.get('session');
    const list = ctx.store.videos
      .list()
      .filter((v) => visibleTo(v, mine) && (!session || v.sessionId === session))
      .sort(byDateDesc)
      .map((v) => riderVideo(v, mine, ctx.store));
    return { body: list };
  });

  // ---------- För tränare ----------

  const myRiders = (me: CurrentUser, store: Store) =>
    store.riders.list().filter((x) => inMyGroups(me, x.group));

  r.add('GET', '/api/riders', (ctx) => {
    const me = ctx.requireUser();
    return { body: myRiders(me, ctx.store).sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name, 'sv')) };
  });

  r.add('POST', '/api/riders', async (ctx) => {
    const me = ctx.requireUser();
    const { name, group } = parseRider(await ctx.body());
    if (!canManage(me, [group])) throw denyGroups(me);
    const rider: Rider = { id: randomUUID(), name, group, key: newKey(), createdAt: new Date().toISOString() };
    ctx.store.riders.put(rider);
    return { status: 201, body: rider };
  });

  r.add('PUT', '/api/riders/{id}', async (ctx) => {
    const me = ctx.requireUser();
    const rider = isValidId(ctx.params.id) ? ctx.store.riders.get(ctx.params.id) : null;
    if (!rider) throw notFound('Åkaren');
    const { name, group } = parseRider(await ctx.body());
    if (!canManage(me, [rider.group, group])) throw denyGroups(me);
    const updated = { ...rider, name, group };
    ctx.store.riders.put(updated);
    return { body: updated };
  });

  // Ny personlig länk: den gamla slutar gälla direkt (även i telefoner där den använts).
  r.add('POST', '/api/riders/{id}/new-link', (ctx) => {
    const me = ctx.requireUser();
    const rider = isValidId(ctx.params.id) ? ctx.store.riders.get(ctx.params.id) : null;
    if (!rider) throw notFound('Åkaren');
    if (!canManage(me, [rider.group])) throw denyGroups(me);
    const updated = { ...rider, key: newKey() };
    ctx.store.riders.put(updated);
    return { body: updated };
  });

  r.add('DELETE', '/api/riders/{id}', (ctx) => {
    const me = ctx.requireUser();
    const rider = isValidId(ctx.params.id) ? ctx.store.riders.get(ctx.params.id) : null;
    if (!rider) throw notFound('Åkaren');
    if (!canManage(me, [rider.group])) throw denyGroups(me);
    ctx.store.riders.remove(rider.id);
    // Ta bort åkaren ur filmerna; filmer utan mottagare tas bort.
    for (const v of ctx.store.videos.list()) {
      if (!v.riderIds.includes(rider.id)) continue;
      v.riderIds = v.riderIds.filter((x) => x !== rider.id);
      if (v.riderIds.length === 0 && v.groups.length === 0) {
        unlinkVideoAnalyses(ctx.store, v.id);
        ctx.store.videos.remove(v.id);
      } else ctx.store.videos.put(v);
    }
    removeRiderFromAnalyses(ctx.store, rider.id);
    return { status: 204 };
  });

  r.add('GET', '/api/videos', (ctx) => {
    const me = ctx.requireUser();
    const session = ctx.query.get('session');
    const list = ctx.store.videos
      .list()
      .filter((v) => videoGroups(v, ctx.store).some((g) => inMyGroups(me, g)) && (!session || v.sessionId === session))
      .sort(byDateDesc);
    return { body: list };
  });

  r.add('POST', '/api/videos', async (ctx) => {
    const me = ctx.requireUser();
    const data = parseVideo(await ctx.body(), ctx.store);
    if (!canManage(me, videoGroups(data, ctx.store))) throw denyGroups(me);
    const v: Video = { ...data, id: randomUUID(), createdBy: me.username, createdAt: new Date().toISOString() };
    ctx.store.videos.put(v);
    return { status: 201, body: v };
  });

  r.add('PUT', '/api/videos/{id}', async (ctx) => {
    const me = ctx.requireUser();
    const old = isValidId(ctx.params.id) ? ctx.store.videos.get(ctx.params.id) : null;
    if (!old) throw notFound('Filmen');
    const data = parseVideo(await ctx.body(), ctx.store);
    if (!canManage(me, videoGroups(old, ctx.store)) || !canManage(me, videoGroups(data, ctx.store))) throw denyGroups(me);
    const v: Video = { ...old, ...data };
    if (!data.sessionId) delete v.sessionId;
    ctx.store.videos.put(v);
    return { body: v };
  });

  r.add('DELETE', '/api/videos/{id}', (ctx) => {
    const me = ctx.requireUser();
    const old = isValidId(ctx.params.id) ? ctx.store.videos.get(ctx.params.id) : null;
    if (!old) throw notFound('Filmen');
    if (!canManage(me, videoGroups(old, ctx.store))) throw denyGroups(me);
    unlinkVideoAnalyses(ctx.store, old.id);
    ctx.store.videos.remove(old.id);
    return { status: 204 };
  });
}
