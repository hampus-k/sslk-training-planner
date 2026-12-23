// Åkaranalyser: en stillbild med streck och markeringar och en kort kommentar till åkaren.
//
// Bilden (JPEG, förminskad i telefonen) ligger i en egen tabell. Strecken sparas som
// koordinater, skilda från bilden, så att de går att ändra i efterhand.
// En åkaranalys delas bara med utvalda åkare, aldrig med en hel grupp.
// Den kan höra till en film och visas då under den. AlpineCam skickar sina analyser hit,
// med strecken redan inritade i bilden, och ibland med bara text.
import { randomUUID } from 'node:crypto';
import { canManage, inMyGroups, type CurrentUser } from './auth.js';
import { HttpError, type Router } from './http.js';
import { isValidId, ValidationError, type Group } from './model.js';
import { ridersFromRequest, visibleTo, type Rider } from './riders.js';
import type { Store } from './store.js';

const SHAPE_TYPES = ['line', 'arrow', 'circle'] as const;
const SHAPE_COLORS = ['red', 'yellow', 'blue'] as const;
const MAX_SHAPES = 40;
const MAX_IMAGE = 700 * 1024;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Bildens bredd är alltid 1000 enheter. Cirkel: (x1, y1) är mitten, (x2, y2) en punkt på kanten. */
export interface Shape {
  type: (typeof SHAPE_TYPES)[number];
  color: (typeof SHAPE_COLORS)[number];
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Analysis {
  id: string;
  title: string;
  note: string;
  date: string;
  sessionId?: string;
  /** Filmen analysen hör till, om någon */
  videoId?: string;
  riderIds: string[];
  /** Bildens höjd när bredden är 1000. Saknas när analysen bara är text. */
  height?: number;
  shapes: Shape[];
  createdBy: string;
  createdAt: string;
}

const notFound = () => new HttpError(404, 'Åkaranalysen finns inte');
const denied = () => new HttpError(403, 'Du kan bara hantera åkaranalyser för åkare i dina grupper');

function text(v: unknown, field: string, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new ValidationError(`${field} måste vara text`);
  const s = v.trim();
  if (s.length > max) throw new ValidationError(`${field} får vara högst ${max} tecken`);
  return s;
}

function parseShape(v: unknown): Shape {
  const s = (v ?? {}) as Record<string, unknown>;
  const num = (n: unknown) => {
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 10000) throw new ValidationError('Ogiltig markering');
    return Math.round(n);
  };
  if (!(SHAPE_TYPES as readonly unknown[]).includes(s.type) || !(SHAPE_COLORS as readonly unknown[]).includes(s.color)) {
    throw new ValidationError('Ogiltig markering');
  }
  return { type: s.type as Shape['type'], color: s.color as Shape['color'], x1: num(s.x1), y1: num(s.y1), x2: num(s.x2), y2: num(s.y2) };
}

export function parseAnalysis(b: Record<string, unknown>, store: Store): Omit<Analysis, 'id' | 'height' | 'createdBy' | 'createdAt'> {
  const date = text(b.date, 'Datum', 10);
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) throw new ValidationError('Datum måste vara ÅÅÅÅ-MM-DD');
  let sessionId: string | undefined;
  if (b.sessionId) {
    if (typeof b.sessionId !== 'string' || !isValidId(b.sessionId) || !store.sessions.get(b.sessionId)) throw new ValidationError('Passet finns inte');
    sessionId = b.sessionId;
  }
  let videoId: string | undefined;
  if (b.videoId) {
    if (typeof b.videoId !== 'string' || !isValidId(b.videoId) || !store.videos.get(b.videoId)) throw new ValidationError('Filmen finns inte');
    videoId = b.videoId;
  }
  const riderIds = Array.isArray(b.riderIds) ? [...new Set(b.riderIds)] : [];
  if (riderIds.length === 0) throw new ValidationError('Välj vilka åkare som ska se analysen');
  if (riderIds.length > 100 || !riderIds.every((id) => typeof id === 'string' && store.riders.get(id))) throw new ValidationError('Okänd åkare');
  const shapes = Array.isArray(b.shapes) ? b.shapes : [];
  if (shapes.length > MAX_SHAPES) throw new ValidationError(`Högst ${MAX_SHAPES} markeringar per bild`);
  return { title: text(b.title, 'Rubrik', 100), note: text(b.note, 'Kommentar', 1000), date, sessionId, videoId, riderIds: riderIds as string[], shapes: shapes.map(parseShape) };
}

/** Bilden skickas som base64 (JPEG). */
export function parseImage(v: unknown): Buffer {
  const m = typeof v === 'string' ? /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(v) : null;
  const data = m ? Buffer.from(m[1], 'base64') : null;
  if (!data || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new ValidationError('Bilden måste vara en JPEG');
  if (data.length > MAX_IMAGE) throw new ValidationError('Bilden är för stor');
  return data;
}

function parseHeight(v: unknown): number {
  if (typeof v !== 'number' || !(v >= 100 && v <= 10000)) throw new ValidationError('Ogiltig bildstorlek');
  return Math.round(v);
}

/** Bild och höjd ur anropet, eller null om ingen bild skickades. */
function parsePicture(b: Record<string, unknown>): { image: Buffer; height: number } | null {
  if (b.image === undefined || b.image === null) return null;
  return { image: parseImage(b.image), height: parseHeight(b.height) };
}

/** Utan bild måste det finnas en kommentar, och det finns inget att rita på. */
function checkContent(a: Analysis): void {
  if (a.height !== undefined) return;
  if (!a.note) throw new ValidationError('Lägg till en bild eller en kommentar');
  a.shapes = [];
}

const groupsOf = (a: Pick<Analysis, 'riderIds'>, store: Store): Group[] => [
  ...new Set(a.riderIds.map((id) => store.riders.get(id)?.group).filter((g): g is Group => !!g)),
];
const coachSees = (me: CurrentUser, a: Analysis, store: Store) => groupsOf(a, store).some((g) => inMyGroups(me, g));
const byDateDesc = (a: Analysis, b: Analysis) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/** Det åkaren får veta: aldrig vilka andra åkare som ser bilden. */
function riderAnalysis(a: Analysis, mine: Rider[], store: Store) {
  const session = a.sessionId ? store.sessions.get(a.sessionId) : null;
  const video = a.videoId ? store.videos.get(a.videoId) : null;
  return {
    id: a.id,
    title: a.title,
    note: a.note,
    date: a.date,
    height: a.height,
    shapes: a.shapes,
    sessionId: session?.published ? session.id : undefined,
    sessionTitle: session?.published ? session.title : undefined,
    videoId: video && visibleTo(video, mine) ? video.id : undefined,
    for: mine.filter((r) => a.riderIds.includes(r.id)).map((r) => r.name),
  };
}

/** När ett pass tas bort ligger åkaranalyserna kvar, men utan koppling till passet. */
export function unlinkSessionAnalyses(store: Store, sessionId: string): void {
  for (const a of store.analyses.list()) {
    if (a.sessionId !== sessionId) continue;
    delete a.sessionId;
    store.analyses.put(a);
  }
}

/** När en film tas bort ligger åkaranalyserna kvar, men utan koppling till filmen. */
export function unlinkVideoAnalyses(store: Store, videoId: string): void {
  for (const a of store.analyses.list()) {
    if (a.videoId !== videoId) continue;
    delete a.videoId;
    store.analyses.put(a);
  }
}

/** När en åkare tas bort: bilder utan mottagare tas bort helt. */
export function removeRiderFromAnalyses(store: Store, riderId: string): void {
  for (const a of store.analyses.list()) {
    if (!a.riderIds.includes(riderId)) continue;
    a.riderIds = a.riderIds.filter((x) => x !== riderId);
    if (a.riderIds.length === 0) store.removeAnalysis(a.id);
    else store.analyses.put(a);
  }
}

export function addAnalysisRoutes(r: Router): void {
  const find = (store: Store, id: string) => {
    const a = isValidId(id) ? store.analyses.get(id) : null;
    if (!a) throw notFound();
    return a;
  };

  r.add('GET', '/api/rider/analyses', (ctx) => {
    const mine = ridersFromRequest(ctx.req, ctx.store);
    if (mine.length === 0) return { body: [] };
    const list = ctx.store.analyses.list().filter((a) => mine.some((x) => a.riderIds.includes(x.id)));
    return { body: list.sort(byDateDesc).map((a) => riderAnalysis(a, mine, ctx.store)) };
  });

  // Bilden lämnas bara ut till de valda åkarna och till tränare i deras grupper.
  r.add('GET', '/api/analyses/{id}/image', (ctx) => {
    const a = find(ctx.store, ctx.params.id);
    const me = ctx.user();
    const allowed = (me && coachSees(me, a, ctx.store)) || ridersFromRequest(ctx.req, ctx.store).some((x) => a.riderIds.includes(x.id));
    const image = allowed ? ctx.store.getImage(a.id) : null;
    if (!image) throw notFound();
    return { raw: image, headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' } };
  });

  r.add('GET', '/api/analyses', (ctx) => {
    const me = ctx.requireUser();
    return { body: ctx.store.analyses.list().filter((a) => coachSees(me, a, ctx.store)).sort(byDateDesc) };
  });

  r.add('POST', '/api/analyses', async (ctx) => {
    const me = ctx.requireUser();
    const b = await ctx.body();
    const data = parseAnalysis(b, ctx.store);
    if (!canManage(me, groupsOf(data, ctx.store))) throw denied();
    const picture = parsePicture(b);
    const a: Analysis = { ...data, id: randomUUID(), height: picture?.height, createdBy: me.username, createdAt: new Date().toISOString() };
    checkContent(a);
    ctx.store.putAnalysis(a, picture?.image);
    return { status: 201, body: a };
  });

  // Utan image i anropet ligger den gamla bilden kvar.
  r.add('PUT', '/api/analyses/{id}', async (ctx) => {
    const me = ctx.requireUser();
    const old = find(ctx.store, ctx.params.id);
    const b = await ctx.body();
    const data = parseAnalysis(b, ctx.store);
    if (!canManage(me, groupsOf(old, ctx.store)) || !canManage(me, groupsOf(data, ctx.store))) throw denied();
    const picture = parsePicture(b);
    const a: Analysis = { ...old, ...data, height: picture?.height ?? old.height };
    checkContent(a);
    ctx.store.putAnalysis(a, picture?.image);
    return { body: a };
  });

  r.add('DELETE', '/api/analyses/{id}', (ctx) => {
    const me = ctx.requireUser();
    const old = find(ctx.store, ctx.params.id);
    if (!canManage(me, groupsOf(old, ctx.store))) throw denied();
    ctx.store.removeAnalysis(old.id);
    return { status: 204 };
  });
}
