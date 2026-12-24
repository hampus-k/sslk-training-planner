import { randomUUID } from 'node:crypto';
import {
  bootstrapAdmin,
  canFullyManageUser,
  canManage,
  canManageUsers,
  createToken,
  groupChangeAllowed,
  hashPassword,
  loginCookie,
  logoutCookie,
  parseNewUser,
  parsePassword,
  parseRole,
  verifyPassword,
  type CurrentUser,
  type User,
} from './auth.js';
import { addAnalysisRoutes, unlinkSessionAnalyses } from './analyses.js';
import { allowedOrigin } from './cors.js';
import { HttpError, Router } from './http.js';
import { addRiderRoutes, unlinkSession } from './riders.js';
import { byOrder, nextCategoryColor, parseCategoryColor, GROUPS, isValidId, publicSession, parseCategoryLabel, parseGroups, parseExercise, parseSession, parseTemplate, RESERVED_CATEGORY_IDS, slugify, type Session } from './model.js';

const byDate = (a: Session, b: Session) => (a.date + a.start).localeCompare(b.date + b.start);
const publicUser = (u: User) => ({ username: u.username, role: u.role, groups: u.groups ?? [], createdAt: u.createdAt });
const denyGroups = (me: CurrentUser) =>
  new HttpError(403, `Du kan bara hantera pass för dina grupper (${me.groups.join(', ') || 'inga'})`);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const notFound = (what: string) => new HttpError(404, `${what} finns inte`);

export function createRouter(): Router {
  const r = new Router();

  // ---------- Inloggning ----------

  r.add('POST', '/api/auth/login', async ({ req, body, store }) => {
    const b = await body();
    const username = typeof b.username === 'string' ? b.username.trim().toLowerCase() : '';
    const password = typeof b.password === 'string' ? b.password : '';
    if (!username || !password) throw new HttpError(400, 'Fyll i användarnamn och lösenord');

    let user = store.users.get(username);
    // Första inloggningen: finns inga användare skapas admin från inställningarna.
    if (!user && store.users.count() === 0) {
      const boot = bootstrapAdmin();
      if (boot && boot.username === username && boot.password === password) {
        user = { username, role: 'admin', groups: [], passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
        store.users.put(user);
      }
    }
    if (!user || !verifyPassword(password, user.passwordHash)) {
      await pause(600); // bromsar gissningsförsök
      throw new HttpError(401, 'Fel användarnamn eller lösenord');
    }
    const me = { username: user.username, role: user.role, groups: user.groups ?? [] };
    const token = createToken(user.username);
    // En webbapp på en annan adress får inloggningen i svaret i stället för som cookie.
    if (allowedOrigin(req)) return { body: { ...me, token } };
    return { body: me, headers: { 'Set-Cookie': loginCookie(req, token) } };
  });

  r.add('POST', '/api/auth/logout', ({ req }) => ({ body: { ok: true }, headers: { 'Set-Cookie': logoutCookie(req) } }));

  r.add('GET', '/api/auth/me', ({ user }) => ({ body: user() }));

  // ---------- Användare (admin: alla · gruppadmin: tränare i sina grupper) ----------

  const requireUserAdmin = (ctx: { requireUser: () => CurrentUser }) => {
    const me = ctx.requireUser();
    if (!canManageUsers(me)) throw new HttpError(403, 'Endast för admin och gruppadmin');
    return me;
  };
  const shares = (a: readonly string[], b: readonly string[]) => a.some((g) => b.includes(g));

  // Gruppadmin ser sig själv och alla som har någon av hens grupper.
  r.add('GET', '/api/users', (ctx) => {
    const me = requireUserAdmin(ctx);
    const list = ctx.store.users
      .list()
      .filter((u) => me.role === 'admin' || u.username === me.username || shares(u.groups ?? [], me.groups));
    return { body: list.sort((a, b) => a.username.localeCompare(b.username, 'sv')).map(publicUser) };
  });

  r.add('POST', '/api/users', async (ctx) => {
    const me = requireUserAdmin(ctx);
    const { username, password, role, groups } = parseNewUser(await ctx.body());
    if (me.role === 'gruppadmin') {
      if (role !== 'tranare') throw new HttpError(403, 'Gruppadmin kan bara lägga till tränare');
      if (!groups.every((g) => me.groups.includes(g))) throw new HttpError(403, `Du kan bara ge dina egna grupper (${me.groups.join(', ')})`);
    }
    if (ctx.store.users.get(username)) throw new HttpError(409, `Användaren ${username} finns redan`);
    const user: User = { username, role, groups, passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
    ctx.store.users.put(user);
    return { status: 201, body: publicUser(user) };
  });

  r.add('PUT', '/api/users/{username}', async (ctx) => {
    const me = requireUserAdmin(ctx);
    const user = ctx.store.users.get(ctx.params.username.toLowerCase());
    if (!user) throw notFound('Användaren');
    const b = await ctx.body();
    const self = user.username === me.username;
    if (b.password !== undefined) {
      if (!self && !canFullyManageUser(me, user)) throw new HttpError(403, 'Du kan inte byta lösenord för den användaren');
      user.passwordHash = hashPassword(parsePassword(b.password));
    }
    if (b.role !== undefined) {
      if (me.role !== 'admin') throw new HttpError(403, 'Bara admin kan ändra roller');
      const role = parseRole(b.role);
      if (self && role !== 'admin') {
        throw new HttpError(400, 'Du kan inte ta bort din egen admin-behörighet');
      }
      user.role = role;
    }
    if (b.groups !== undefined) {
      const groups = parseGroups(b.groups);
      if (!groupChangeAllowed(me, user, user.groups ?? [], groups)) {
        throw new HttpError(403, `Du kan bara lägga till eller ta bort dina egna grupper (${me.groups.join(', ')}) för tränare`);
      }
      user.groups = groups;
    }
    ctx.store.users.put(user);
    return { body: publicUser(user) };
  });

  r.add('DELETE', '/api/users/{username}', (ctx) => {
    const me = requireUserAdmin(ctx);
    const username = ctx.params.username.toLowerCase();
    if (username === me.username) throw new HttpError(400, 'Du kan inte ta bort dig själv');
    const user = ctx.store.users.get(username);
    if (!user) throw notFound('Användaren');
    if (!canFullyManageUser(me, user)) throw new HttpError(403, 'Du kan bara ta bort tränare som enbart har dina grupper');
    ctx.store.users.remove(username);
    return { status: 204 };
  });

  // ---------- Pass ----------

  // GET /api/sessions?group=U14 – publicerade pass (inloggade ser även utkast)
  r.add('GET', '/api/sessions', ({ query, user, store }) => {
    const group = query.get('group');
    if (group && !(GROUPS as readonly string[]).includes(group)) throw new HttpError(400, 'Okänd grupp');
    const coach = user() !== null;
    const list = store.sessions
      .list()
      .filter((s) => s.published || coach)
      .filter((s) => !group || s.groups.includes(group as Session['groups'][number]))
      .sort(byDate);
    return { body: coach ? list : list.map(publicSession) };
  });

  r.add('GET', '/api/sessions/{id}', ({ params, user, store }) => {
    const s = isValidId(params.id) ? store.sessions.get(params.id) : null;
    const coach = user() !== null;
    if (!s || (!s.published && !coach)) throw notFound('Passet');
    return { body: coach ? s : publicSession(s) };
  });

  r.add('POST', '/api/sessions', async (ctx) => {
    const me = ctx.requireUser();
    const s = parseSession(await ctx.body(), randomUUID());
    if (!canManage(me, s.groups)) throw denyGroups(me);
    s.updatedAt = new Date().toISOString();
    ctx.store.sessions.put(s);
    return { status: 201, body: s };
  });

  r.add('PUT', '/api/sessions/{id}', async (ctx) => {
    const me = ctx.requireUser();
    const id = ctx.params.id;
    const old = isValidId(id) ? ctx.store.sessions.get(id) : null;
    if (!old) throw notFound('Passet');
    const s = parseSession(await ctx.body(), id);
    // Både gamla och nya grupper måste vara tränarens – man kan inte "ta över" ett annat lags pass
    if (!canManage(me, old.groups) || !canManage(me, s.groups)) throw denyGroups(me);
    s.updatedAt = new Date().toISOString();
    ctx.store.sessions.put(s);
    return { body: s };
  });

  r.add('DELETE', '/api/sessions/{id}', (ctx) => {
    const me = ctx.requireUser();
    const old = isValidId(ctx.params.id) ? ctx.store.sessions.get(ctx.params.id) : null;
    if (!old) throw notFound('Passet');
    if (!canManage(me, old.groups)) throw denyGroups(me);
    ctx.store.sessions.remove(old.id);
    unlinkSession(ctx.store, old.id);
    unlinkSessionAnalyses(ctx.store, old.id);
    return { status: 204 };
  });

  // ---------- Övningar ----------

  r.add('GET', '/api/exercises', ({ store }) => ({
    body: store.exercises.list().sort((a, b) => a.name.localeCompare(b.name, 'sv')),
  }));

  r.add('POST', '/api/exercises', async (ctx) => {
    ctx.requireUser();
    const draft = parseExercise(await ctx.body(), 'tmp', ctx.store.categoryIds());
    const base = slugify(draft.name) || (draft.youtubeId || draft.instagram?.split('/')[1] || 'ovning').toLowerCase();
    let id = base;
    for (let n = 2; ctx.store.exercises.get(id); n++) id = `${base}-${n}`;
    const ex = { ...draft, id };
    ctx.store.exercises.put(ex);
    return { status: 201, body: ex };
  });

  r.add('PUT', '/api/exercises/{id}', async (ctx) => {
    ctx.requireUser();
    const id = ctx.params.id;
    if (!isValidId(id) || !ctx.store.exercises.get(id)) throw notFound('Övningen');
    const ex = parseExercise(await ctx.body(), id, ctx.store.categoryIds());
    ctx.store.exercises.put(ex);
    return { body: ex };
  });

  r.add('DELETE', '/api/exercises/{id}', (ctx) => {
    ctx.requireUser();
    const id = ctx.params.id;
    if (!isValidId(id)) throw notFound('Övningen');
    const used = ctx.store.sessions.list().filter((s) => s.exercises.some((e) => e.exerciseId === id)).length;
    const inTemplate = ctx.store.templates.list().some((t) => t.exercises.some((e) => e.exerciseId === id));
    if (used || inTemplate) {
      throw new HttpError(409, `Övningen används i ${used} pass eller en mall och kan inte tas bort`);
    }
    if (!ctx.store.exercises.remove(id)) throw notFound('Övningen');
    return { status: 204 };
  });

  // ---------- Kategorier (läses av alla, ändras av alla tränare) ----------

  r.add('GET', '/api/categories', ({ store }) => ({ body: store.categories.list().sort(byOrder) }));

  r.add('POST', '/api/categories', async (ctx) => {
    ctx.requireUser();
    const label = parseCategoryLabel(await ctx.body());
    const all = ctx.store.categories.list();
    if (all.some((c) => c.label.toLowerCase() === label.toLowerCase())) throw new HttpError(409, `Kategorin ${label} finns redan`);
    const base = slugify(label) || 'kategori';
    let id = base;
    for (let n = 2; ctx.store.categories.get(id) || RESERVED_CATEGORY_IDS.includes(id); n++) id = `${base}-${n}`;
    const c = { id, label, order: Math.max(0, ...all.map((x) => x.order)) + 1, color: nextCategoryColor(all) };
    ctx.store.categories.put(c);
    return { status: 201, body: c };
  });

  // PUT /api/categories – ny ordning: { ids: [...] }
  r.add('PUT', '/api/categories', async (ctx) => {
    ctx.requireUser();
    const b = await ctx.body();
    const ids = Array.isArray(b.ids) ? b.ids : [];
    const all = ctx.store.categories.list();
    if (ids.length !== all.length || !all.every((c) => ids.includes(c.id))) throw new HttpError(400, 'Ordningen måste innehålla alla kategorier');
    for (const c of all) ctx.store.categories.put({ ...c, order: ids.indexOf(c.id) + 1 });
    return { body: ctx.store.categories.list().sort(byOrder) };
  });

  // PUT /api/categories/{id} – byt namn (id:t är oförändrat, så övningarna behåller kategorin)
  r.add('PUT', '/api/categories/{id}', async (ctx) => {
    ctx.requireUser();
    const old = isValidId(ctx.params.id) ? ctx.store.categories.get(ctx.params.id) : null;
    if (!old) throw notFound('Kategorin');
    // { label } och/eller { color }
    const b = await ctx.body();
    const label = b.label === undefined ? old.label : parseCategoryLabel(b);
    const color = b.color === undefined ? old.color : parseCategoryColor(b.color);
    if (ctx.store.categories.list().some((c) => c.id !== old.id && c.label.toLowerCase() === label.toLowerCase())) {
      throw new HttpError(409, `Kategorin ${label} finns redan`);
    }
    const c = { ...old, label, color };
    ctx.store.categories.put(c);
    return { body: c };
  });

  // DELETE – kategorin tas också bort från övningarna (övningarna finns kvar)
  r.add('DELETE', '/api/categories/{id}', (ctx) => {
    ctx.requireUser();
    const id = ctx.params.id;
    if (!isValidId(id) || !ctx.store.categories.remove(id)) throw notFound('Kategorin');
    for (const e of ctx.store.exercises.list()) {
      if (e.categories.includes(id)) ctx.store.exercises.put({ ...e, categories: e.categories.filter((c) => c !== id) });
    }
    return { status: 204 };
  });

  // GET /api/templates – passmallar från säsongsplaneringen (för inloggade)
  r.add('GET', '/api/templates', ({ requireUser, store }) => {
    requireUser();
    return { body: store.templates.list().sort((a, b) => a.title.localeCompare(b.title, 'sv')) };
  });

  // Mallar skapas, ändras och tas bort av admin.
  r.add('POST', '/api/templates', async (ctx) => {
    ctx.requireAdmin();
    const draft = parseTemplate(await ctx.body(), 'tmp');
    const base = slugify(draft.title) || 'mall';
    let id = base;
    for (let n = 2; ctx.store.templates.get(id); n++) id = `${base}-${n}`;
    const t = { ...draft, id };
    ctx.store.templates.put(t);
    return { status: 201, body: t };
  });

  r.add('PUT', '/api/templates/{id}', async (ctx) => {
    ctx.requireAdmin();
    const id = ctx.params.id;
    if (!isValidId(id) || !ctx.store.templates.get(id)) throw notFound('Mallen');
    const t = parseTemplate(await ctx.body(), id);
    ctx.store.templates.put(t);
    return { body: t };
  });

  r.add('DELETE', '/api/templates/{id}', (ctx) => {
    ctx.requireAdmin();
    if (!isValidId(ctx.params.id) || !ctx.store.templates.remove(ctx.params.id)) throw notFound('Mallen');
    return { status: 204 };
  });

  addRiderRoutes(r);
  addAnalysisRoutes(r);

  return r;
}
