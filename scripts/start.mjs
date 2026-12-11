// Startar den byggda servern lokalt. Första admin: admin / admin.
import { spawn } from 'node:child_process';

const env = {
  ADMIN_USERNAME: 'admin',
  ADMIN_PASSWORD: 'admin',
  PORT: '8080',
  ...process.env,
};
console.log(`\nÖppna http://localhost:${env.PORT}  (Tränare: ${env.ADMIN_USERNAME} / ${env.ADMIN_PASSWORD}, Ctrl+C avslutar)\n`);
const child = spawn(process.execPath, ['--no-warnings', 'server/dist/server.mjs'], { env, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => child.kill('SIGINT'));
