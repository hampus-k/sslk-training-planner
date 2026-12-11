// Startar SSLK Pass lokalt: lagringsemulator (Azurite), API och app.
//   npm install   (en gång)
//   npm start     -> http://localhost:4280
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const bin = (name) => path.join(root, 'node_modules', '.bin', isWin ? `${name}.cmd` : name);
const CONN = 'UseDevelopmentStorage=true';
// Lokalt loggar första admin in med admin / admin (går att ändra med miljövariabler).
const env = {
  ADMIN_USERNAME: 'admin',
  ADMIN_PASSWORD: 'admin',
  ...process.env,
  STORAGE_CONNECTION_STRING: CONN,
};
const children = [];

function run(cmd, args, opts = {}) {
  const child = spawn(cmd, args, { cwd: root, env, stdio: 'inherit', shell: isWin, ...opts });
  children.push(child);
  return child;
}

function stopAll(code = 0) {
  for (const c of children) if (!c.killed) c.kill();
  process.exit(code);
}
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

function waitForPort(port, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const sock = net.connect(port, '127.0.0.1');
      sock.once('connect', () => { sock.end(); resolve(); });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - start > timeoutMs) reject(new Error(`Port ${port} svarar inte`));
        else setTimeout(attempt, 300);
      });
    };
    attempt();
  });
}

function step(msg) {
  console.log(`\n\x1b[1m▸ ${msg}\x1b[0m`);
}

if (!existsSync(bin('azurite')) || !existsSync(path.join(root, 'api', 'node_modules'))) {
  console.error('Kör "npm install" först.');
  process.exit(1);
}

// 0. Portarna måste vara lediga, annars svarar en gammal körning i stället.
const isOpen = (port) =>
  new Promise((resolve) => {
    const sock = net.connect(port, '127.0.0.1');
    sock.once('connect', () => { sock.end(); resolve(true); });
    sock.once('error', () => { sock.destroy(); resolve(false); });
  });
for (const [port, what] of [[4280, 'appen'], [7071, 'API:t'], [10002, 'lagringsemulatorn']]) {
  if (await isOpen(port)) {
    console.error(`Port ${port} (${what}) används redan, troligen av en tidigare körning av SSLK Pass.`);
    console.error('Stäng det andra terminalfönstret eller starta om datorn och försök igen.');
    process.exit(1);
  }
}

// 1. Inställningar för Functions lokalt.
const settings = path.join(root, 'api', 'local.settings.json');
if (!existsSync(settings)) copyFileSync(path.join(root, 'api', 'local.settings.example.json'), settings);

// 2. Lagringsemulator. Datan sparas i .azurite/ mellan körningar.
step('Startar lagringsemulatorn (Azurite)');
mkdirSync(path.join(root, '.azurite'), { recursive: true });
const azurite = run(bin('azurite'), ['--silent', '--location', '.azurite', '--skipApiVersionCheck'], { stdio: 'ignore' });
azurite.on('exit', (code) => {
  if (code) {
    console.error('Azurite stoppade. Är portarna 10000–10002 upptagna av en annan Azurite?');
    stopAll(1);
  }
});
await waitForPort(10002);

// 3. Bygg API:t.
step('Bygger API');
if (spawnSync('npm', ['run', 'build'], { cwd: path.join(root, 'api'), stdio: 'inherit', shell: isWin }).status !== 0) stopAll(1);

// 4. Fyll övningsbanken första gången (skriver inte över senare ändringar).
const requireApi = createRequire(path.join(root, 'api', 'package.json'));
const { TableClient } = requireApi('@azure/data-tables');
const table = TableClient.fromConnectionString(CONN, 'Exercises', { allowInsecureConnection: true });
let hasExercises = false;
try {
  for await (const _ of table.listEntities({ queryOptions: { top: 1 } })) { hasExercises = true; break; }
} catch {
  /* tabellen finns inte än */
}
if (!hasExercises) {
  step('Fyller övningsbanken från data/seed.json');
  const seed = spawnSync('node', ['scripts/seed.mjs', '../data/seed.json'], { cwd: path.join(root, 'api'), env, stdio: 'inherit' });
  if (seed.status !== 0) stopAll(1);
}

// 5. API: Functions startas här och inte av SWA CLI, eftersom SWA CLI
//    vägrar starta Functions på Node-versioner som inte finns i dess lista.
step('Startar API (Azure Functions)');
const func = run(bin('func'), ['start', '--port', '7071'], { cwd: path.join(root, 'api') });
func.on('exit', (code) => {
  console.error(`Azure Functions stoppade (kod ${code}).`);
  stopAll(1);
});
await waitForPort(7071, 120000);

// 6. App via SWA CLI, som också emulerar inloggningen.
step(`Startar appen – öppna http://localhost:4280 (Ctrl+C avslutar). Tränarinloggning: ${env.ADMIN_USERNAME} / ${env.ADMIN_PASSWORD}`);
const swa = run(bin('swa'), ['start', 'sslk-pass']);
swa.on('exit', (code) => stopAll(code ?? 0));
