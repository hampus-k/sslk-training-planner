// SSLK Pass – server. Startas med `npm start` lokalt och av iisnode i Azure App Service.
//
// Miljövariabler:
//   PORT              port eller (iisnode) namngiven pipe. Standard 8080.
//   SSLK_DATA         datamapp. Standard: D:\home\data i Azure, annars ./.data
//   ADMIN_USERNAME    första admins användarnamn (bara när inga användare finns)
//   ADMIN_PASSWORD    första admins lösenord
//   SESSION_SECRET    hemlighet för inloggningscookien (krävs i Azure, minst 16 tecken)
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { send } from './http.js';
import { createRouter } from './routes.js';
import { serveStatic } from './static.js';
import { Store } from './store.js';

process.env.TZ ??= 'Europe/Stockholm';

const here = dirname(fileURLToPath(import.meta.url));
const inAzure = !!process.env.WEBSITE_SITE_NAME;
const first = (paths: string[]) => paths.find((p) => existsSync(p));

const dataDir = resolve(
  process.env.SSLK_DATA ?? (inAzure && process.env.HOME ? join(process.env.HOME, 'data') : join(process.cwd(), '.data')),
);
const webRoot = first([join(here, 'web'), resolve(here, '../../app/dist')].filter((p) => existsSync(join(p, 'index.html'))));
const seedFile = first([join(here, 'seed.json'), resolve(here, '../../data/seed.json')]);

if (inAzure && (process.env.SESSION_SECRET ?? '').length < 16) {
  console.error('SESSION_SECRET saknas eller är kortare än 16 tecken. Lägg till den under Miljövariabler.');
}

const store = new Store(join(dataDir, 'sslk-pass.db'), { exclusive: inAzure });
if (seedFile) {
  const seeded = store.seedIfEmpty(JSON.parse(readFileSync(seedFile, 'utf8')));
  if (seeded.exercises || seeded.templates) {
    console.log(`Fyllde övningsbanken: ${seeded.exercises} övningar, ${seeded.templates} passmallar.`);
  }
}
if (store.users.count() === 0 && !process.env.ADMIN_PASSWORD) {
  console.error('Inga användare finns. Sätt ADMIN_USERNAME och ADMIN_PASSWORD och logga in för att skapa admin.');
}

// Daglig kopia av databasen i datamappen/backup, de senaste 14 dagarna sparas.
function backup(): void {
  try {
    const dir = join(dataDir, 'backup');
    const file = join(dir, `sslk-pass-${new Date().toISOString().slice(0, 10)}.db`);
    mkdirSync(dir, { recursive: true });
    if (!existsSync(file)) store.backupTo(file);
    const old = readdirSync(dir).filter((f) => f.endsWith('.db')).sort().slice(0, -14);
    for (const f of old) rmSync(join(dir, f));
  } catch (e) {
    console.error('Säkerhetskopian misslyckades:', (e as Error).message);
  }
}
backup();
setInterval(backup, 6 * 3600e3).unref();

const router = createRouter();
const server = createServer(async (req, res) => {
  try {
    if (await router.handle(req, res, store)) return;
    if ((req.url ?? '').startsWith('/api/')) return send(res, { status: 404, body: { error: 'Finns inte' } });
    if (webRoot) return serveStatic(webRoot, req, res);
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Webbappen är inte byggd. Kör "npm run build".');
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500).end();
  }
});

const port = process.env.PORT ?? '8080';
server.listen(/^\d+$/.test(port) ? Number(port) : port, () => {
  console.log(`SSLK Pass kör på ${/^\d+$/.test(port) ? `http://localhost:${port}` : port}`);
  console.log(`Data: ${dataDir}${webRoot ? '' : '  (webbappen saknas – kör npm run build)'}`);
});

const shutdown = () => {
  server.close();
  store.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
