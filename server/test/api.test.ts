import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { send } from '../src/http.js';
import { createRouter } from '../src/routes.js';
import { Store } from '../src/store.js';

let server: Server;
let base: string;
const store = new Store(':memory:');

before(async () => {
  process.env.ADMIN_USERNAME = 'admin';
  process.env.ADMIN_PASSWORD = 'admin1';
  store.seedIfEmpty({
    exercises: [{ id: 'swiss-drill', name: 'Swiss-drill', youtubeId: 's-AEEhmZBk4', categories: ['fram-bak'], description: '' }],
    templates: [{ id: 't1', title: 'Mall', focus: '', description: '', exercises: [{ exerciseId: 'swiss-drill', text: '' }] }],
  });
  const router = createRouter();
  server = createServer(async (req, res) => {
    if (!(await router.handle(req, res, store))) send(res, { status: 404, body: { error: 'x' } });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.close();
  store.close();
});

async function call(method: string, path: string, body?: unknown, cookie?: string) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : undefined, setCookie: res.headers.get('set-cookie') };
}
const cookieOf = (setCookie: string | null) => setCookie!.split(';')[0];

const pass = { date: '2026-12-12', start: '09:30', end: '11:30', groups: ['U14'], title: 'Fram-bak', exercises: [{ exerciseId: 'swiss-drill', text: 'Syfte' }] };

test('hela flödet: admin, tränare, pass och behörigheter', async () => {
  assert.equal((await call('GET', '/api/auth/me')).body, null);
  assert.equal((await call('POST', '/api/auth/login', { username: 'admin', password: 'fel' })).status, 401);

  const login = await call('POST', '/api/auth/login', { username: 'Admin', password: 'admin1' });
  assert.equal(login.status, 200);
  assert.match(login.setCookie!, /HttpOnly/);
  const admin = cookieOf(login.setCookie);
  assert.deepEqual((await call('GET', '/api/auth/me', undefined, admin)).body, { username: 'admin', role: 'admin', groups: [] });

  // Bootstrap gäller bara när inga användare finns.
  process.env.ADMIN_USERNAME = 'annan';
  assert.equal((await call('POST', '/api/auth/login', { username: 'annan', password: 'admin1' })).status, 401);

  assert.equal((await call('POST', '/api/users', { username: 'anna', password: 'hemligt1' }, admin)).status, 400, 'tränare utan grupp');
  assert.equal((await call('POST', '/api/users', { username: 'anna', password: 'hemligt1', groups: ['U99'] }, admin)).status, 400);
  const created = await call('POST', '/api/users', { username: 'anna', password: 'hemligt1', groups: ['U14', 'U10', 'U14'] }, admin);
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.groups, ['U10', 'U14']);
  assert.equal((await call('POST', '/api/users', { username: 'anna', password: 'hemligt1', groups: ['U14'] }, admin)).status, 409);
  const anna = cookieOf((await call('POST', '/api/auth/login', { username: 'anna', password: 'hemligt1' })).setCookie);

  assert.equal((await call('GET', '/api/users', undefined, anna)).status, 403);
  assert.equal((await call('POST', '/api/sessions', pass)).status, 401);
  assert.equal((await call('GET', '/api/templates')).status, 401);
  assert.equal((await call('GET', '/api/templates', undefined, anna)).body.length, 1);

  const draft = await call('POST', '/api/sessions', { ...pass, published: false }, anna);
  assert.equal(draft.status, 201);
  const published = await call('POST', '/api/sessions', { ...pass, published: true }, anna);
  assert.equal((await call('GET', '/api/sessions?group=U14')).body.length, 1, 'åkare ser bara publicerade');
  assert.equal((await call('GET', '/api/sessions', undefined, anna)).body.length, 2);
  assert.equal((await call('GET', `/api/sessions/${draft.body.id}`)).status, 404);
  assert.equal((await call('GET', '/api/sessions?group=U99')).status, 400);
  assert.equal((await call('POST', '/api/sessions', { ...pass, end: '08:00' }, anna)).status, 400);

  assert.deepEqual((await call('GET', '/api/auth/me', undefined, anna)).body.groups, ['U10', 'U14']);
  // Grupptillhörighet: anna (U10, U14) får inte hantera U16-pass
  assert.equal((await call('POST', '/api/sessions', { ...pass, groups: ['U14', 'U16'] }, anna)).status, 403);
  const u16 = await call('POST', '/api/sessions', { ...pass, groups: ['U16'] }, admin);
  assert.equal(u16.status, 201, 'admin får hantera alla grupper');
  assert.equal((await call('PUT', `/api/sessions/${u16.body.id}`, pass, anna)).status, 403, 'kan inte ta över annat lags pass');
  assert.equal((await call('DELETE', `/api/sessions/${u16.body.id}`, undefined, anna)).status, 403);
  assert.equal((await call('PUT', `/api/sessions/${published.body.id}`, { ...pass, groups: ['U16'] }, anna)).status, 403);
  assert.equal((await call('POST', '/api/sessions', { ...pass, groups: ['U10'] }, anna)).status, 201, 'U10 finns');
  assert.equal((await call('POST', '/api/sessions', { ...pass, groups: ['U8'] }, admin)).status, 201, 'U8 finns');

  const upd = await call('PUT', `/api/sessions/${published.body.id}`, { ...pass, title: 'Ny', published: true }, anna);
  assert.equal(upd.body.title, 'Ny');
  assert.equal((await call('DELETE', '/api/exercises/swiss-drill', undefined, anna)).status, 409);
  assert.equal((await call('DELETE', `/api/sessions/${draft.body.id}`, undefined, anna)).status, 204);

  const ex = await call('POST', '/api/exercises', { name: 'Ny övning', youtube: 'https://youtu.be/fyrENHXtIcA', categories: ['upp-ned'] }, anna);
  assert.equal(ex.body.id, 'ny-ovning');

  // Mallar: alla tränare läser, bara admin skapar och tar bort
  const tpl = { title: 'Rotation Ö', focus: 'Rotation', description: 'Kort', exercises: [{ exerciseId: 'swiss-drill', text: 'x' }] };
  assert.equal((await call('POST', '/api/templates', tpl, anna)).status, 403);
  assert.equal((await call('POST', '/api/templates', { ...tpl, title: '' }, admin)).status, 400);
  const t1 = await call('POST', '/api/templates', tpl, admin);
  assert.equal(t1.status, 201);
  assert.equal(t1.body.id, 'rotation-o');
  assert.equal((await call('POST', '/api/templates', tpl, admin)).body.id, 'rotation-o-2');
  assert.equal((await call('GET', '/api/templates', undefined, anna)).body.length, 3);
  assert.equal((await call('PUT', '/api/templates/rotation-o', { ...tpl, focus: 'Ny' }, anna)).status, 403);
  const changed = await call('PUT', '/api/templates/rotation-o', { ...tpl, title: 'Nytt namn', exercises: [] }, admin);
  assert.equal(changed.body.id, 'rotation-o', 'id ändras inte när namnet ändras');
  assert.equal(changed.body.title, 'Nytt namn');
  assert.deepEqual(changed.body.exercises, []);
  assert.equal((await call('PUT', '/api/templates/finns-inte', tpl, admin)).status, 404);
  assert.equal((await call('DELETE', '/api/templates/rotation-o', undefined, anna)).status, 403);
  assert.equal((await call('DELETE', '/api/templates/rotation-o', undefined, admin)).status, 204);
  assert.equal((await call('DELETE', '/api/templates/rotation-o', undefined, admin)).status, 404);
  for (const t of (await call('GET', '/api/templates', undefined, admin)).body) await call('DELETE', `/api/templates/${t.id}`, undefined, admin);
  assert.deepEqual(store.seedIfEmpty({ exercises: [], templates: [tpl as never] }), { exercises: 0, templates: 0 }, 'borttagna mallar kommer inte tillbaka');

  assert.equal((await call('DELETE', '/api/users/admin', undefined, admin)).status, 400);
  assert.equal((await call('PUT', '/api/users/admin', { role: 'tranare' }, admin)).status, 400);
  assert.equal((await call('PUT', '/api/users/anna', { password: 'nyttlosen' }, admin)).status, 200);
  assert.deepEqual((await call('PUT', '/api/users/anna', { groups: ['U16'] }, admin)).body.groups, ['U16']);
  assert.equal((await call('DELETE', `/api/sessions/${u16.body.id}`, undefined, anna)).status, 204, 'ny grupp gäller direkt');
  assert.equal((await call('DELETE', '/api/users/anna', undefined, admin)).status, 204);
  assert.equal((await call('GET', '/api/auth/me', undefined, anna)).body, null, 'borttagen användare är utloggad');
  assert.equal((await call('POST', '/api/sessions', pass, anna)).status, 401);
  assert.equal((await call('PATCH', '/api/sessions')).status, 405);
});

test('metodiska banor läggs till en gång, även i befintlig databas', async () => {
  const bana = { id: 'trekappsbana', name: 'Trekäppsbana', kind: 'bana' as const, youtubeId: '', categories: [], description: '',
    course: { age: '', level: '', focus: '', setup: 'x', task: '', purpose: '', challenge: '', image: '', source: '' } };
  assert.equal(store.addExercisesOnce('test-banor', [bana]), 1);
  assert.equal((await call('GET', '/api/exercises')).body.find((e: { id: string }) => e.id === 'trekappsbana').kind, 'bana');
  store.exercises.remove('trekappsbana');
  assert.equal(store.addExercisesOnce('test-banor', [bana]), 0, 'borttagen bana kommer inte tillbaka');
  assert.equal(store.exercises.get('trekappsbana'), null);
});

test('admin med grupper begränsas till dem, admin utan grupper hanterar alla', async () => {
  const admin = cookieOf((await call('POST', '/api/auth/login', { username: 'admin', password: 'admin1' })).setCookie);
  const pass = { date: '2026-12-20', start: '09:30', end: '11:30', groups: ['U12'], title: 'Gruppadmin', exercises: [] };
  const created = await call('POST', '/api/users', { username: 'bosse', password: 'hemligt1', role: 'admin', groups: ['U12'] }, admin);
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.groups, ['U12']);
  const bosse = cookieOf((await call('POST', '/api/auth/login', { username: 'bosse', password: 'hemligt1' })).setCookie);
  assert.deepEqual((await call('GET', '/api/auth/me', undefined, bosse)).body, { username: 'bosse', role: 'admin', groups: ['U12'] });

  assert.equal((await call('POST', '/api/sessions', pass, bosse)).status, 201);
  const u16 = await call('POST', '/api/sessions', { ...pass, groups: ['U16'] }, admin);
  assert.equal(u16.status, 201, 'admin utan grupper får alla');
  assert.equal((await call('POST', '/api/sessions', { ...pass, groups: ['U16'] }, bosse)).status, 403);
  assert.equal((await call('DELETE', `/api/sessions/${u16.body.id}`, undefined, bosse)).status, 403);
  assert.equal((await call('POST', '/api/riders', { name: 'Kalle', group: 'U16' }, bosse)).status, 403);
  assert.equal((await call('POST', '/api/riders', { name: 'Lisa', group: 'U12' }, bosse)).status, 201);

  // Adminrättigheter (användare, mallar) finns kvar.
  assert.equal((await call('GET', '/api/users', undefined, bosse)).status, 200);
  const tpl = { title: 'Gruppadmins mall', focus: '', description: '', exercises: [] };
  assert.equal((await call('POST', '/api/templates', tpl, bosse)).status, 201);

  // Tas grupperna bort gäller alla grupper igen.
  assert.deepEqual((await call('PUT', '/api/users/bosse', { groups: [] }, admin)).body.groups, []);
  assert.equal((await call('DELETE', `/api/sessions/${u16.body.id}`, undefined, bosse)).status, 204);
});
