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
  return { status: res.status, body: text ? JSON.parse(text) : undefined, cookie: (res.headers.get('set-cookie') ?? '').split(';')[0] };
}
const image = (id: string, cookie?: string) => fetch(`${base}/api/analyses/${id}/image`, { headers: cookie ? { Cookie: cookie } : {} });

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const dataUrl = (b: Buffer) => `data:image/jpeg;base64,${b.toString('base64')}`;
const line = { type: 'line', color: 'red', x1: 100, y1: 200.4, x2: 300, y2: 400 };

test('åkaranalys: behörighet, åkarens vy och borttagning', async () => {
  const admin = (await call('POST', '/api/auth/login', { username: 'admin', password: 'admin1' })).cookie;
  for (const [username, group] of [['anna', 'U14'], ['bo', 'U16']]) {
    await call('POST', '/api/users', { username, password: 'hemligt1', groups: [group] }, admin);
  }
  const anna = (await call('POST', '/api/auth/login', { username: 'anna', password: 'hemligt1' })).cookie;
  const bo = (await call('POST', '/api/auth/login', { username: 'bo', password: 'hemligt1' })).cookie;
  const rider = async (name: string, group: string) => (await call('POST', '/api/riders', { name, group }, admin)).body;
  const [ella, hugo, kalle] = [await rider('Ella', 'U14'), await rider('Hugo', 'U14'), await rider('Kalle', 'U16')];
  const phone = async (key: string) => (await call('POST', '/api/rider/login', { key })).cookie;
  const [ellaPhone, hugoPhone] = [await phone(ella.key), await phone(hugo.key)];
  const pass = (await call('POST', '/api/sessions', { date: '2026-12-12', start: '09:30', end: '11:30', groups: ['U14'], title: 'Pass', exercises: [], published: true }, anna)).body;

  const input = { title: 'Ytterskidan', note: 'Bra!', date: '2026-12-12', sessionId: pass.id, riderIds: [ella.id], height: 562.5, shapes: [line], image: dataUrl(jpeg) };
  const post = (change: object, cookie?: string) => call('POST', '/api/analyses', { ...input, ...change }, cookie);

  assert.equal((await post({})).status, 401);
  assert.equal((await post({ riderIds: [] }, anna)).status, 400);
  assert.equal((await post({ riderIds: [ella.id, kalle.id] }, anna)).status, 403, 'bara åkare i egna grupper');
  assert.equal((await post({ image: 'data:image/svg+xml;base64,AAAA' }, anna)).status, 400);
  assert.equal((await post({ image: dataUrl(Buffer.from('<html>')) }, anna)).status, 400, 'innehållet måste vara JPEG');
  assert.equal((await post({ image: dataUrl(Buffer.concat([jpeg, Buffer.alloc(700 * 1024)])) }, anna)).status, 400, 'för stor');
  assert.equal((await post({ shapes: [{ ...line, color: 'url(x)' }] }, anna)).status, 400);
  assert.equal((await post({ shapes: Array(41).fill(line) }, anna)).status, 400);
  assert.equal(store.analyses.count(), 0);

  const a = (await post({ riderIds: [ella.id, hugo.id] }, anna)).body;
  assert.equal(a.height, 563);
  assert.equal(a.shapes[0].y1, 200);

  // Bilden: bara de valda åkarna och tränare i gruppen
  const ok = await image(a.id, ellaPhone);
  assert.equal(ok.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await ok.arrayBuffer()), jpeg);
  assert.equal((await image(a.id, anna)).status, 200);
  assert.equal((await image(a.id)).status, 404);
  assert.equal((await image(a.id, bo)).status, 404, 'tränare i annan grupp');
  assert.deepEqual((await call('GET', '/api/analyses', undefined, bo)).body, []);

  // Åkaren ser sin bild men inte vilka andra som ser den
  const mine = (await call('GET', '/api/rider/analyses', undefined, ellaPhone)).body;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].sessionTitle, 'Pass');
  assert.deepEqual(mine[0].for, ['Ella']);
  assert.equal(JSON.stringify(mine).includes(hugo.id), false);
  assert.equal(JSON.stringify(mine).includes('anna'), false);
  assert.deepEqual((await call('GET', '/api/rider/analyses')).body, []);

  // Ändra: Hugo tas bort som mottagare och tappar åtkomsten
  const { image: _, ...change } = input;
  assert.equal((await call('PUT', `/api/analyses/${a.id}`, change, bo)).status, 403);
  assert.equal((await call('PUT', `/api/analyses/${a.id}`, { ...change, note: 'Ny' }, anna)).body.note, 'Ny');
  assert.equal((await image(a.id, hugoPhone)).status, 404);

  // Pass tas bort: bilden finns kvar utan koppling
  await call('DELETE', `/api/sessions/${pass.id}`, undefined, anna);
  assert.equal(store.analyses.get(a.id)!.sessionId, undefined);

  // Åkaren tas bort: bild utan mottagare försvinner helt
  await call('DELETE', `/api/riders/${ella.id}`, undefined, anna);
  assert.equal(store.analyses.get(a.id), null);
  assert.equal(store.getImage(a.id), null);

  const b = (await post({ riderIds: [hugo.id], sessionId: undefined }, anna)).body;
  assert.equal((await call('DELETE', `/api/analyses/${b.id}`, undefined, bo)).status, 403);
  assert.equal((await call('DELETE', `/api/analyses/${b.id}`, undefined, anna)).status, 204);
  assert.equal(store.getImage(b.id), null);
});

test('åkaranalys på en film: koppling, byte av bild och bara text', async () => {
  const admin = (await call('POST', '/api/auth/login', { username: 'admin', password: 'admin1' })).cookie;
  const rider = async (name: string) => (await call('POST', '/api/riders', { name, group: 'U12' }, admin)).body;
  const [siri, olle] = [await rider('Siri'), await rider('Olle')];
  const phone = (await call('POST', '/api/rider/login', { key: siri.key })).cookie;
  const film = async (riderId: string) =>
    (await call('POST', '/api/videos', { youtube: 'dQw4w9WgXcQ', title: 'Film', date: '2026-12-12', riderIds: [riderId], groups: [] }, admin)).body;
  const [siris, olles] = [await film(siri.id), await film(olle.id)];
  const input = { title: 'Film', note: 'Bra!', date: '2026-12-12', videoId: siris.id, riderIds: [siri.id], shapes: [] };
  const mine = async () => (await call('GET', '/api/rider/analyses', undefined, phone)).body;

  assert.equal((await call('POST', '/api/analyses', { ...input, videoId: 'saknas' }, admin)).status, 400);
  assert.equal((await call('POST', '/api/analyses', { ...input, note: ' ' }, admin)).status, 400, 'varken bild eller text');

  // Bara text
  const a = (await call('POST', '/api/analyses', { ...input, shapes: [line] }, admin)).body;
  assert.equal(a.height, undefined);
  assert.deepEqual(a.shapes, [], 'inget att rita på');
  assert.equal((await image(a.id, phone)).status, 404);
  assert.equal((await mine())[0].videoId, siris.id);

  // En bild läggs till och byts. Utan image ligger den kvar.
  const put = (change: object) => call('PUT', `/api/analyses/${a.id}`, { ...input, ...change }, admin);
  assert.equal((await put({ image: dataUrl(jpeg), height: 500 })).body.height, 500);
  const jpeg2 = Buffer.concat([jpeg, Buffer.from([7])]);
  assert.equal((await put({ image: dataUrl(jpeg2), height: 700 })).body.height, 700);
  assert.equal((await put({ note: '' })).body.height, 700);
  assert.deepEqual(Buffer.from(await (await image(a.id, phone)).arrayBuffer()), jpeg2);
  assert.equal((await put({ image: 'data:text/html;base64,AAAA', height: 500 })).status, 400);

  // En film som åkaren inte får se nämns inte
  await put({ videoId: olles.id });
  assert.equal((await mine())[0].videoId, undefined);

  // Filmen tas bort: analysen finns kvar utan koppling
  await put({});
  await call('DELETE', `/api/videos/${siris.id}`, undefined, admin);
  assert.equal(store.analyses.get(a.id)!.videoId, undefined);
  assert.equal((await mine()).length, 1);
});
