// Serverar den byggda webbappen (app/dist) med SPA-fallback till index.html.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data: https://i.ytimg.com https://cms.kunskapsarenan.se",
    'frame-src https://www.youtube-nocookie.com https://www.instagram.com',
    // Tränarens egen film öppnas lokalt i webbläsaren (åkaranalys)
    "media-src 'self' blob:",
    "connect-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

/** Webbadressen som besökaren använde, t.ex. https://sslk-pass…azurewebsites.net (null om Host ser konstig ut). */
export function siteOrigin(req: IncomingMessage): string | null {
  const host = req.headers.host ?? '';
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return null;
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return `${local ? 'http' : 'https'}://${host}`;
}

/** Delningsförhandsvisningar kräver absolut bildadress i og:image. */
export function withAbsoluteOgImage(html: string, origin: string | null): string {
  return origin ? html.replace(/(<meta property="og:image" content=")(\/[^"]*)"/, `$1${origin}$2"`) : html;
}

export function serveStatic(webRoot: string, req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  const root = normalize(webRoot + sep);
  let file = normalize(join(root, pathname));
  if (!file.startsWith(root)) {
    res.writeHead(400).end();
    return;
  }

  let isFile = existsSync(file) && statSync(file).isFile();
  if (!isFile) {
    // Saknade filer med filändelse (t.ex. /assets/x.js) ger 404; allt annat är en sida i appen.
    if (extname(pathname)) {
      res.writeHead(404, SECURITY_HEADERS).end('Hittades inte');
      return;
    }
    file = join(root, 'index.html');
    isFile = true;
  }

  const immutable = pathname.startsWith('/assets/');
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') res.end();
  else if (extname(file) === '.html') res.end(withAbsoluteOgImage(readFileSync(file, 'utf8'), siteOrigin(req)));
  else createReadStream(file).pipe(res);
}
