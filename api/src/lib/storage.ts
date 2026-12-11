import { TableClient, RestError } from '@azure/data-tables';
import type { User } from './auth';
import type { Exercise, Session, Template } from './model';

// Varje post sparas som JSON i fältet "data". Mängden data är liten
// (några hundra pass per säsong), så all filtrering sker i minnet.

type Kind = 'Sessions' | 'Exercises' | 'Templates' | 'Users';
const PARTITION = 'sslk';

const clients = new Map<Kind, Promise<TableClient>>();

function connectionString(): string {
  const cs = process.env.STORAGE_CONNECTION_STRING;
  if (!cs) throw new Error('STORAGE_CONNECTION_STRING är inte satt');
  return cs;
}

function table(kind: Kind): Promise<TableClient> {
  let p = clients.get(kind);
  if (!p) {
    p = (async () => {
      const client = TableClient.fromConnectionString(connectionString(), kind, {
        allowInsecureConnection: connectionString().includes('UseDevelopmentStorage'),
      });
      try {
        await client.createTable();
      } catch (e) {
        if (!(e instanceof RestError && e.statusCode === 409)) throw e;
      }
      return client;
    })();
    p.catch(() => clients.delete(kind));
    clients.set(kind, p);
  }
  return p;
}

async function listAll<T>(kind: Kind): Promise<T[]> {
  const client = await table(kind);
  const out: T[] = [];
  for await (const e of client.listEntities<{ data: string }>({
    queryOptions: { filter: `PartitionKey eq '${PARTITION}'` },
  })) {
    out.push(JSON.parse(e.data) as T);
  }
  return out;
}

async function getOne<T>(kind: Kind, id: string): Promise<T | null> {
  const client = await table(kind);
  try {
    const e = await client.getEntity<{ data: string }>(PARTITION, id);
    return JSON.parse(e.data) as T;
  } catch (e) {
    if (e instanceof RestError && e.statusCode === 404) return null;
    throw e;
  }
}

async function put(kind: Kind, id: string, value: object): Promise<void> {
  const client = await table(kind);
  await client.upsertEntity({ partitionKey: PARTITION, rowKey: id, data: JSON.stringify(value) }, 'Replace');
}

async function remove(kind: Kind, id: string): Promise<boolean> {
  const client = await table(kind);
  try {
    await client.deleteEntity(PARTITION, id);
    return true;
  } catch (e) {
    if (e instanceof RestError && e.statusCode === 404) return false;
    throw e;
  }
}

export const sessions = {
  list: () => listAll<Session>('Sessions'),
  get: (id: string) => getOne<Session>('Sessions', id),
  put: (s: Session) => put('Sessions', s.id, s),
  remove: (id: string) => remove('Sessions', id),
};

export const exercises = {
  list: () => listAll<Exercise>('Exercises'),
  get: (id: string) => getOne<Exercise>('Exercises', id),
  put: (e: Exercise) => put('Exercises', e.id, e),
  remove: (id: string) => remove('Exercises', id),
};

export const templates = {
  list: () => listAll<Template>('Templates'),
  put: (t: Template) => put('Templates', t.id, t),
};

export const users = {
  list: () => listAll<User>('Users'),
  get: (username: string) => getOne<User>('Users', username),
  put: (u: User) => put('Users', u.username, u),
  remove: (username: string) => remove('Users', username),
};
