// Buntar servern till en fil: dist/server.mjs (inga node_modules behövs i drift).
import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['node:*'],
  logLevel: 'warning',
});
console.log('Server byggd: server/dist/server.mjs');
