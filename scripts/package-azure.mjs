// Bygger paketet för Azure App Service (Windows, Node 24, samma upplägg som psl-timing):
//
//   npm run package:azure            -> release/sslk-pass-azure.zip (och mappen release/sslk-pass-azure)
//   npm run package:azure -- --no-build   (om allt redan är byggt)
//
// Innehåll:
//   server.mjs    servern i en fil (inga node_modules)
//   web/          webbappen
//   seed.json     övningsbanken som fylls i första gången
//   banor.json    metodiska banor (läggs till en gång, även i befintlig databas)
//   package.json  "npm start"
//   web.config    för IIS/iisnode på Windows (ignoreras på Linux)
//   iisnode.cjs   startfil för iisnode (laddar server.mjs)
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'release', 'sslk-pass-azure');

if (!process.argv.includes('--no-build')) execSync('npm run build', { cwd: root, stdio: 'inherit' });
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

cpSync(join(root, 'server', 'dist', 'server.mjs'), join(out, 'server.mjs'));
cpSync(join(root, 'app', 'dist'), join(out, 'web'), { recursive: true });
cpSync(join(root, 'data', 'seed.json'), join(out, 'seed.json'));
cpSync(join(root, 'data', 'banor.json'), join(out, 'banor.json'));

writeFileSync(join(out, 'package.json'), JSON.stringify({
  name: 'sslk-pass',
  private: true,
  type: 'module',
  scripts: { start: 'node --no-warnings server.mjs' },
  engines: { node: '>=24' },
}, null, 2));

// iisnode kan inte starta en ES-modul direkt.
writeFileSync(join(out, 'iisnode.cjs'), `// Startfil för iisnode (App Service på Windows). PORT är en namngiven pipe.
process.removeAllListeners('warning'); // tystar "SQLite is an experimental feature"
import('./server.mjs');
`);

writeFileSync(join(out, 'web.config'), `<?xml version="1.0" encoding="utf-8"?>
<!-- App Service på Windows: IIS skickar allt till Node via iisnode. På Linux används inte filen. -->
<configuration>
  <system.webServer>
    <handlers>
      <add name="iisnode" path="iisnode.cjs" verb="*" modules="iisnode" />
    </handlers>
    <rewrite>
      <rules>
        <rule name="sslk-pass" stopProcessing="true">
          <match url=".*" />
          <action type="Rewrite" url="iisnode.cjs" />
        </rule>
      </rules>
    </rewrite>
    <!-- Låt serverns egna svar (t.ex. 401 vid fel lösenord) gå igenom oförändrade. -->
    <httpErrors existingResponse="PassThrough" />
    <!-- En process: SQLite-filen öppnas exklusivt. Starta inte om när datafiler ändras. -->
    <iisnode nodeProcessCountPerApplication="1" loggingEnabled="true" watchedFiles="web.config;iisnode.cjs;server.mjs" />
  </system.webServer>
</configuration>
`);

writeFileSync(join(out, 'VERSION.txt'), `SSLK Coachen\nByggd ${new Date().toISOString()}\n`);

// Zip utan toppmapp: App Service packar upp den direkt i wwwroot.
const files = {};
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files[relative(out, p).split('\\').join('/')] = readFileSync(p);
  }
};
walk(out);
const zip = join(root, 'release', 'sslk-pass-azure.zip');
writeFileSync(zip, zipSync(files, { level: 9 }));
console.log(`Klart: ${relative(root, zip)} (${Object.keys(files).length} filer)`);
