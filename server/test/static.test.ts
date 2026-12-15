import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import { siteOrigin, withAbsoluteOgImage } from '../src/static.js';

const req = (host?: string) => ({ headers: { host } }) as IncomingMessage;

test('og:image blir absolut adress', () => {
  assert.equal(siteOrigin(req('sslk-pass.azurewebsites.net')), 'https://sslk-pass.azurewebsites.net');
  assert.equal(siteOrigin(req('localhost:8080')), 'http://localhost:8080');
  assert.equal(siteOrigin(req('evil"><script>')), null);
  assert.equal(siteOrigin(req()), null);
  const html = '<meta property="og:image" content="/icon-512.png" />';
  assert.equal(withAbsoluteOgImage(html, 'https://x.se'), '<meta property="og:image" content="https://x.se/icon-512.png" />');
  assert.equal(withAbsoluteOgImage(html, null), html);
});
