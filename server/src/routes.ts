import { randomUUID } from 'node:crypto';
import {
  bootstrapAdmin,
  createToken,
  hashPassword,
  loginCookie,
  logoutCookie,
  parseNewUser,
  parsePassword,
  verifyPassword,
  type User,
} from './auth.js';
import { HttpError, Router } from './http.js';
import { GROUPS, isValidId, parseExercise, parseSession, slugify, ValidationError, type Session } from './model.js';

const byDate = (a: Session, b: Session) => (a.date + a.start).localeCompare(b.date + b.start);
const publicUser = (u: User) => ({ username: u.username, role: u.role, createdAt: u.createdAt });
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
        user = { username, role: 'admin', passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
        store.users.put(user);
      }
    }
    if (!user || !verifyPassword(password, user.passwordHash)) {
      await pause(600); // bromsar gissningsförsök
      throw new HttpError(401, 'Fel användarnamn eller lösenord');
    }
    return {
      body: { username: user.username, role: user.role },
      headers: { 'Set-Cookie': loginCookie(req, createToken(user.username)) },
    };
  });

  r.add('POST', '/api/auth/logout', ({ req }) => ({ body: { ok: true }, headers: { 'Set-Cookie': logoutCookie(req) } }));

  r.add('GET', '/api/auth/me', ({ user }) => ({ body: user() }));

  // ---------- Användare (admin) ----------

  r.add('GET', '/api/users', ({ requireAdmin, store }) => {
    requireAdmin();
    return { body: store.users.list().sort((a, b) => a.username.localeCompare(b.username, 'sv')).map(publicUser) };
  });

  r.add('POST', '/api/users', async (ctx) => {
    ctx.requireAdmin();
    const { username, password, role } = parseNewUser(await ctx.body());
    if (ctx.store.users.get(username)) throw new HttpError(409, `Användaren ${username} finns redan`);
    const user: User = { username, role, passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
    ctx.store.users.put(user);
    return { status: 201, body: publicUser(user) };
  });

  r.add('PUT', '/api/users/{username}', async (ctx) => {
    const me = ctx.requireAdmin();
    const user = ctx.store.users.get(ctx.params.username.toLowerCase());
    if (!user) throw notFound('Användaren');
    const b = await ctx.body();
    if (b.password !== undefined) user.passwordHash = hashPassword(parsePassword(b.password));
    if (b.role !== undefined) {
      if (b.role !== 'admin' && b.role !== 'tranare') throw new ValidationError('Okänd roll');
      if (user.username === me.username && b.role !== 'admin') {
        throw new HttpError(400, 'Du kan inte ta bort din egen admin-behörighet');
      }
      user.role = b.role;
    }
    ctx.store.users.put(user);
    return { body: publicUser(user) };
  });

  r.add('DELETE', '/api/users/{username}', (ctx) => {
    const me = ctx.requireAdmin();
    const username = ctx.params.username.toLowerCase();
    if (username === me.username) throw new HttpError(400, 'Du kan inte ta bort dig själv');
    if (!ctx.store.users.remove(username)) throw notFound('Användaren');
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
    return { body: list };
  });

  r.add('GET', '/api/sessions/{id}', ({ params, user, store }) => {
    const s = isValidId(params.id) ? store.sessions.get(params.id) : null;
    if (!s || (!s.published && !user())) throw notFound('Passet');
    return { body: s };
  });

  r.add('POST', '/api/sessions', async (ctx) => {
    ctx.requireUser();
    const s = parseSession(await ctx.body(), randomUUID());
    s.updatedAt = new Date().toISOString();
    ctx.store.sessions.put(s);
    return { status: 201, body: s };
  });

  r.add('PUT', '/api/sessions/{id}', async (ctx) => {
    ctx.requireUser();
    const id = ctx.params.id;
    if (!isValidId(id) || !ctx.store.sessions.get(id)) throw notFound('Passet');
    const s = parseSession(await ctx.body(), id);
    s.updatedAt = new Date().toISOString();
    ctx.store.sessions.put(s);
    return { body: s };
  });

  r.add('DELETE', '/api/sessions/{id}', (ctx) => {
    ctx.requireUser();
    if (!isValidId(ctx.params.id) || !ctx.store.sessions.remove(ctx.params.id)) throw notFound('Passet');
    return { status: 204 };
  });

  // ---------- Övningar ----------

  r.add('GET', '/api/exercises', ({ store }) => ({
    body: store.exercises.list().sort((a, b) => a.name.localeCompare(b.name, 'sv')),
  }));

  r.add('POST', '/api/exercises', async (ctx) => {
    ctx.requireUser();
    const draft = parseExercise(await ctx.body(), 'tmp');
    const base = slugify(draft.name) || draft.youtubeId.toLowerCase();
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
    const ex = parseExercise(await ctx.body(), id);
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

  // GET /api/templates – passmallar från säsongsplaneringen (för inloggade)
  r.add('GET', '/api/templates', ({ requireUser, store }) => {
    requireUser();
    return { body: store.templates.list().sort((a, b) => a.title.localeCompare(b.title, 'sv')) };
  });

  return r;
}
