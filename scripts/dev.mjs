// Utvecklingsläge: Vite med snabb omladdning (http://localhost:5173) och servern
// som byggs om och startar om när koden ändras.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const isWin = process.platform === 'win32';
const env = { ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'admin', PORT: '8080', ...process.env };
const children = [];

// esbuild finns i server/node_modules
const require = createRequire(new URL('../server/package.json', import.meta.url));
const esbuild = require('esbuild');
const ctx = await esbuild.context({
  entryPoints: ['server/src/main.ts'],
  outfile: 'server/dist/server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['node:*'],
  logLevel: 'info',
});
await ctx.rebuild();
await ctx.watch();

children.push(spawn(process.execPath, ['--no-warnings', '--watch', 'server/dist/server.mjs'], { env, stdio: 'inherit' }));
children.push(spawn('npm', ['run', 'dev', '--prefix', 'app'], { stdio: 'inherit', shell: isWin }));
console.log('\nÖppna http://localhost:5173  (Tränare: admin / admin, Ctrl+C avslutar)\n');

const stop = () => {
  for (const c of children) c.kill();
  ctx.dispose();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
