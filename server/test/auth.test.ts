import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createToken, hashPassword, parseNewUser, readToken, verifyPassword } from '../src/auth.js';
import { ValidationError } from '../src/model.js';

test('lösenord hashas och verifieras', () => {
  const h = hashPassword('hemligt1');
  assert.ok(!h.includes('hemligt1'));
  assert.equal(verifyPassword('hemligt1', h), true);
  assert.equal(verifyPassword('fel', h), false);
  assert.notEqual(hashPassword('hemligt1'), h, 'olika salt varje gång');
});

test('token: äkta, manipulerad och utgången', () => {
  const now = Date.now();
  const t = createToken('anna', now);
  assert.equal(readToken(t, now), 'anna');
  const [payload, sig] = t.split('.');
  const forged = Buffer.from(JSON.stringify({ u: 'admin', exp: now + 1e9 })).toString('base64url');
  assert.equal(readToken(`${forged}.${sig}`, now), null);
  assert.equal(readToken(`${payload}.x${sig.slice(1)}`, now), null);
  assert.equal(readToken(t, now + 31 * 864e5), null);
  assert.equal(readToken('skräp', now), null);
});

test('ny användare valideras', () => {
  assert.deepEqual(parseNewUser({ username: ' Anna.B ', password: '123456', groups: ['U12'] }), {
    username: 'anna.b', password: '123456', role: 'tranare', groups: ['U12'],
  });
  assert.deepEqual(parseNewUser({ username: 'boss', password: '123456', role: 'admin' }).groups, []);
  assert.throws(() => parseNewUser({ username: 'anna', password: '123456' }), ValidationError, 'tränare kräver grupp');
  assert.throws(() => parseNewUser({ username: 'a', password: '123456' }), ValidationError);
  assert.throws(() => parseNewUser({ username: 'anna', password: '123' }), ValidationError);
  assert.throws(() => parseNewUser({ username: 'anna', password: '123456', role: 'gud' }), ValidationError);
  assert.throws(() => parseNewUser({ username: 'an/na', password: '123456' }), ValidationError);
});
