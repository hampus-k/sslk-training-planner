// Låter webbappar på andra adresser (AlpineCam) använda API:t från webbläsaren.
//
// De loggar in som vanligt men får inloggningen i svaret och skickar den i Authorization-headern.
// Cookies tillåts aldrig från andra adresser, så ingen annan sida kan utnyttja att tränaren är inloggad här.
import type { IncomingMessage, ServerResponse } from 'node:http';

const ORIGINS = ['https://hampus-k.github.io'];
const LOCAL = /^http:\/\/localhost(:\d+)?$/;

/** Webbappens adress om den får använda API:t, annars null. */
export function allowedOrigin(req: IncomingMessage): string | null {
  const origin = req.headers.origin ?? '';
  const local = !process.env.WEBSITE_SITE_NAME && LOCAL.test(origin);
  return ORIGINS.includes(origin) || local ? origin : null;
}

/** Sätter CORS-headers. Returnerar true om anropet var webbläsarens förfrågan (OPTIONS) och redan är besvarat. */
export function handleCors(req: IncomingMessage, res: ServerResponse): boolean {
  const origin = allowedOrigin(req);
  if (!origin || !(req.url ?? '').startsWith('/api/')) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  if (req.method !== 'OPTIONS') return false;
  res
    .writeHead(204, {
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '3600',
    })
    .end();
  return true;
}
