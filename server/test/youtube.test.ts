import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanDescription, fetchDescriptions } from '../src/youtube.js';

test('YouTube-beskrivning städas', () => {
  assert.equal(cleanDescription('Rad 1\r\n\r\n\r\n\r\nRad 2  \n#alpint #skidor\n'), 'Rad 1\n\nRad 2');
  assert.equal(cleanDescription('Text med #tagg i meningen'), 'Text med #tagg i meningen');
  const long = cleanDescription('ord '.repeat(400));
  assert.ok(long.length <= 1000 && long.endsWith('…'));
  assert.equal(cleanDescription('   '), '');
});

test('hämtar i omgångar om 50 och tolkar svaret', async () => {
  const urls: string[] = [];
  const ids = Array.from({ length: 60 }, (_, i) => `id${String(i).padStart(9, '0')}`);
  const fake = async (url: string) => {
    urls.push(url);
    const batch = new URL(url).searchParams.get('id')!.split(',');
    return { ok: true, status: 200, json: async () => ({ items: batch.slice(0, 2).map((id) => ({ id, snippet: { description: `Om ${id}` } })) }) };
  };
  const m = await fetchDescriptions(ids, 'NYCKEL', fake);
  assert.equal(urls.length, 2);
  assert.ok(urls[0].startsWith('https://www.googleapis.com/youtube/v3/videos?part=snippet&id='));
  assert.equal(m.get(ids[0]), `Om ${ids[0]}`);
  assert.equal(m.size, 4);
  await assert.rejects(fetchDescriptions(['x'], 'FEL', async () => ({ ok: false, status: 403, json: async () => ({}) })), /API-nyckeln/);
});
