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
const yt = 'https://youtu.be/fyrENHXtIcA';

test('åkare, personlig länk och filmer', async () => {
  const admin = cookieOf((await call('POST', '/api/auth/login', { username: 'admin', password: 'admin1' })).setCookie);
  await call('POST', '/api/users', { username: 'anna', password: 'hemligt1', groups: ['U14'] }, admin);
  const anna = cookieOf((await call('POST', '/api/auth/login', { username: 'anna', password: 'hemligt1' })).setCookie);

  // Åkare skapas av tränare, bara i egna grupper
  assert.equal((await call('POST', '/api/riders', { name: 'Ella', group: 'U14' })).status, 401);
  assert.equal((await call('POST', '/api/riders', { name: 'Kalle', group: 'U16' }, anna)).status, 403);
  const ella = (await call('POST', '/api/riders', { name: 'Ella', group: 'U14' }, anna)).body;
  const hugo = (await call('POST', '/api/riders', { name: 'Hugo', group: 'U14' }, anna)).body;
  const kalle = (await call('POST', '/api/riders', { name: 'Kalle', group: 'U16' }, admin)).body;
  assert.equal(ella.key.length, 24);
  assert.equal((await call('GET', '/api/riders', undefined, anna)).body.length, 2, 'tränaren ser sina grupper');

  // Pass och filmer
  const pass = (await call('POST', '/api/sessions', { date: '2026-12-12', start: '09:30', end: '11:30', groups: ['U14'], title: 'Pass', exercises: [], published: true }, anna)).body;
  assert.equal((await call('POST', '/api/videos', { youtube: yt, date: '2026-12-12', riderIds: [] }, anna)).status, 400, 'måste ha mottagare');
  assert.equal((await call('POST', '/api/videos', { youtube: yt, date: '2026-12-12', riderIds: [kalle.id] }, anna)).status, 403);
  assert.equal((await call('POST', '/api/videos', { youtube: yt, date: '2026-12-12', riderIds: ['finns-inte'] }, anna)).status, 400);
  const vElla = (await call('POST', '/api/videos', { youtube: yt, title: 'Åk 1', date: '2026-12-12', sessionId: pass.id, riderIds: [ella.id, hugo.id] }, anna)).body;
  const vGroup = (await call('POST', '/api/videos', { youtube: 'https://youtu.be/s-AEEhmZBk4', title: 'Hela U14', date: '2026-12-10', groups: ['U14'] }, anna)).body;
  await call('POST', '/api/videos', { youtube: yt, title: 'Bara Kalle', date: '2026-12-12', riderIds: [kalle.id] }, admin);

  // Utan inloggning: allt som förut, inga filmer
  assert.equal((await call('GET', '/api/sessions?group=U14')).body.length, 1);
  assert.deepEqual((await call('GET', '/api/rider/videos')).body, []);
  assert.deepEqual((await call('GET', '/api/rider/me')).body, { riders: [] });

  // Personlig länk
  assert.equal((await call('POST', '/api/rider/login', { key: 'x'.repeat(24) })).status, 401);
  const login = await call('POST', '/api/rider/login', { key: ella.key });
  assert.equal(login.status, 200);
  assert.match(login.setCookie!, /HttpOnly/);
  let phone = cookieOf(login.setCookie);
  assert.deepEqual(login.body.riders, [{ id: ella.id, name: 'Ella', group: 'U14' }]);

  const mine = (await call('GET', '/api/rider/videos', undefined, phone)).body;
  assert.deepEqual(mine.map((v: { title: string }) => v.title), ['Åk 1', 'Hela U14'], 'egna + gruppens, nyast först');
  assert.equal(mine[0].sessionTitle, 'Pass');
  assert.deepEqual(mine[0].for, ['Ella']);
  assert.equal(JSON.stringify(mine).includes(hugo.id), false, 'andra åkare avslöjas inte');
  assert.equal((await call('GET', `/api/rider/videos?session=${pass.id}`, undefined, phone)).body.length, 1);

  // Syskon i samma telefon
  phone = cookieOf((await call('POST', '/api/rider/login', { key: kalle.key }, phone)).setCookie);
  assert.equal((await call('GET', '/api/rider/me', undefined, phone)).body.riders.length, 2);
  assert.equal((await call('GET', '/api/rider/videos', undefined, phone)).body.length, 3);
  phone = cookieOf((await call('POST', '/api/rider/logout', { id: kalle.id }, phone)).setCookie);
  assert.equal((await call('GET', '/api/rider/videos', undefined, phone)).body.length, 2);

  // Ny länk: den gamla och telefonens inloggning slutar gälla
  const renewed = (await call('POST', `/api/riders/${ella.id}/new-link`, undefined, anna)).body;
  assert.notEqual(renewed.key, ella.key);
  assert.deepEqual((await call('GET', '/api/rider/me', undefined, phone)).body.riders, []);
  assert.equal((await call('POST', '/api/rider/login', { key: ella.key })).status, 401);
  phone = cookieOf((await call('POST', '/api/rider/login', { key: renewed.key })).setCookie);

  // Pass tas bort: filmen finns kvar men utan koppling
  assert.equal((await call('DELETE', `/api/sessions/${pass.id}`, undefined, anna)).status, 204);
  const after1 = (await call('GET', '/api/rider/videos', undefined, phone)).body;
  assert.equal(after1.length, 2);
  assert.equal(after1[0].sessionId, undefined);

  // Film ändras och tas bort
  assert.equal((await call('PUT', `/api/videos/${vGroup.id}`, { youtube: yt, title: 'Ny', date: '2026-12-11', groups: ['U16'] }, anna)).status, 403);
  assert.equal((await call('PUT', `/api/videos/${vGroup.id}`, { youtube: yt, title: 'Ny', date: '2026-12-11', groups: ['U14'] }, anna)).body.title, 'Ny');
  assert.equal((await call('DELETE', `/api/videos/${vGroup.id}`, undefined, anna)).status, 204);

  // Åkare tas bort: tas ur filmer; filmer utan mottagare försvinner
  await call('DELETE', `/api/riders/${hugo.id}`, undefined, anna);
  assert.deepEqual(store.videos.get(vElla.id)!.riderIds, [ella.id]);
  await call('DELETE', `/api/riders/${ella.id}`, undefined, anna);
  assert.equal(store.videos.get(vElla.id), null);
  assert.deepEqual((await call('GET', '/api/rider/me', undefined, phone)).body.riders, []);
});
