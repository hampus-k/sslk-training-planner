import { app } from '@azure/functions';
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
} from '../lib/auth';
import { adminOnly, currentUser, error, json, safe } from '../lib/http';
import { ValidationError } from '../lib/model';
import { users } from '../lib/storage';

const publicUser = (u: User) => ({ username: u.username, role: u.role, createdAt: u.createdAt });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

// POST /api/auth/login  { username, password }
app.http('auth-login', {
  route: 'auth/login',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: safe(async (req) => {
    const body = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) return error(400, 'Fyll i användarnamn och lösenord');

    let user = await users.get(username);

    // Första inloggningen: finns inga användare skapas admin från inställningarna.
    if (!user) {
      const boot = bootstrapAdmin();
      if (boot && boot.username === username && boot.password === password && (await users.list()).length === 0) {
        user = { username, role: 'admin', passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
        await users.put(user);
      }
    }

    if (!user || !verifyPassword(password, user.passwordHash)) {
      await pause(600); // bromsar gissningsförsök
      return error(401, 'Fel användarnamn eller lösenord');
    }
    return json({ username: user.username, role: user.role }, 200, { 'Set-Cookie': loginCookie(req, createToken(user.username)) });
  }),
});

app.http('auth-logout', {
  route: 'auth/logout',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: safe(async (req) => json({ ok: true }, 200, { 'Set-Cookie': logoutCookie(req) })),
});

// GET /api/auth/me – vem är inloggad (null om ingen)
app.http('auth-me', {
  route: 'auth/me',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: safe(async (req) => json(await currentUser(req))),
});

// ---------- Användarhantering (admin) ----------

app.http('users-list', {
  route: 'users',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: adminOnly(async () => {
    const list = (await users.list()).sort((a, b) => a.username.localeCompare(b.username, 'sv'));
    return json(list.map(publicUser));
  }),
});

app.http('users-create', {
  route: 'users',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: adminOnly(async (req) => {
    const { username, password, role } = parseNewUser(await req.json());
    if (await users.get(username)) return error(409, `Användaren ${username} finns redan`);
    const user: User = { username, role, passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
    await users.put(user);
    return json(publicUser(user), 201);
  }),
});

// PUT /api/users/{username}  { password?, role? } – nytt lösenord och/eller roll
app.http('users-update', {
  route: 'users/{username}',
  methods: ['PUT'],
  authLevel: 'anonymous',
  handler: adminOnly(async (req, _ctx, me) => {
    const user = await users.get(req.params.username?.toLowerCase() ?? '');
    if (!user) return error(404, 'Användaren finns inte');
    const body = ((await req.json()) ?? {}) as Record<string, unknown>;
    if (body.password !== undefined) user.passwordHash = hashPassword(parsePassword(body.password));
    if (body.role !== undefined) {
      if (body.role !== 'admin' && body.role !== 'tranare') throw new ValidationError('Okänd roll');
      if (user.username === me.username && body.role !== 'admin') {
        return error(400, 'Du kan inte ta bort din egen admin-behörighet');
      }
      user.role = body.role;
    }
    await users.put(user);
    return json(publicUser(user));
  }),
});

app.http('users-delete', {
  route: 'users/{username}',
  methods: ['DELETE'],
  authLevel: 'anonymous',
  handler: adminOnly(async (req, _ctx, me) => {
    const username = req.params.username?.toLowerCase() ?? '';
    if (username === me.username) return error(400, 'Du kan inte ta bort dig själv');
    if (!(await users.remove(username))) return error(404, 'Användaren finns inte');
    return { status: 204 };
  }),
});
