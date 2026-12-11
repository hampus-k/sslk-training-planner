// Läser in övningsbanken och passmallarna (data/seed.json) i Table Storage.
//
//   STORAGE_CONNECTION_STRING="..." node scripts/seed.mjs ../data/seed.json
//
// Befintliga övningar med samma id skrivs över; pass rörs inte.
import { readFile } from 'node:fs/promises';
import { TableClient, RestError } from '@azure/data-tables';

const cs = process.env.STORAGE_CONNECTION_STRING;
const file = process.argv[2];
if (!cs || !file) {
  console.error('Användning: STORAGE_CONNECTION_STRING=... node scripts/seed.mjs <seed.json>');
  process.exit(1);
}

const seed = JSON.parse(await readFile(file, 'utf8'));
const opts = { allowInsecureConnection: cs.includes('UseDevelopmentStorage') };

async function load(tableName, items) {
  const client = TableClient.fromConnectionString(cs, tableName, opts);
  try {
    await client.createTable();
  } catch (e) {
    if (!(e instanceof RestError && e.statusCode === 409)) throw e;
  }
  for (const item of items) {
    await client.upsertEntity({ partitionKey: 'sslk', rowKey: item.id, data: JSON.stringify(item) }, 'Replace');
  }
  console.log(`${tableName}: ${items.length} poster`);
}

await load('Exercises', seed.exercises);
await load('Templates', seed.templates);
