import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { send } from '../src/http.js';
import { createRouter } from '../src/routes.js';
import { Store } from '../src/store.js';

const APP = 'https://hampus-k.github.io';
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

const login = (origin?: string) =>
  fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
    body: JSON.stringify({ username: 'admin', password: 'admin1' }),
  });

test('AlpineCam loggar in och skickar inloggningen i headern', async () => {
  const pre = await fetch(`${base}/api/riders`, { method: 'OPTIONS', headers: { Origin: APP, 'Access-Control-Request-Method': 'GET' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), APP);
  assert.match(pre.headers.get('access-control-allow-headers')!, /Authorization/);
  assert.equal(pre.headers.get('access-control-allow-credentials'), null);

  const res = await login(APP);
  assert.equal(res.headers.get('set-cookie'), null);
  const { token, username } = (await res.json()) as { token: string; username: string };
  assert.equal(username, 'admin');
  const riders = (authorization?: string) =>
    fetch(`${base}/api/riders`, { headers: { Origin: APP, ...(authorization ? { Authorization: authorization } : {}) } });
  assert.equal((await riders(`Bearer ${token}`)).status, 200);
  assert.equal((await riders(`Bearer ${token}x`)).status, 401);
  const denied = await riders();
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.get('access-control-allow-origin'), APP, 'appen ska kunna läsa felet');
});

test('andra adresser släpps inte in, och den egna sidan får cookien som förut', async () => {
  const other = await login('https://example.com');
  assert.equal(other.headers.get('access-control-allow-origin'), null);
  assert.equal(((await other.json()) as { token?: string }).token, undefined);
  const own = await login();
  assert.match(own.headers.get('set-cookie')!, /HttpOnly/);
  assert.equal(((await own.json()) as { token?: string }).token, undefined);
});
