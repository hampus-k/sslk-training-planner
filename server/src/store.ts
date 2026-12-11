// All data i en SQLite-fil (node:sqlite, inbyggt i Node 24 – inget att installera).
//
// Varje post sparas som JSON i tabellen docs (kind, id). Mängden data är liten
// (några hundra pass per säsong), så filtrering sker i minnet.
//
// I Azure App Service ligger filen under D:\home, som är en nätverksdisk.
// Med locking_mode=EXCLUSIVE före WAL använder SQLite inget delat minne,
// vilket krävs där (samma lösning som psl-timing). Det kräver att bara en
// process öppnar filen: web.config kör en Node-process.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import type { User } from './auth.js';
import type { Exercise, Session, Template } from './model.js';

type Kind = 'session' | 'exercise' | 'template' | 'user';

class Collection<T> {
  private readonly listStmt: StatementSync;
  private readonly getStmt: StatementSync;
  private readonly putStmt: StatementSync;
  private readonly delStmt: StatementSync;
  private readonly countStmt: StatementSync;

  constructor(db: DatabaseSync, private readonly kind: Kind, private readonly key: (v: T) => string) {
    this.listStmt = db.prepare('SELECT data FROM docs WHERE kind = ?');
    this.getStmt = db.prepare('SELECT data FROM docs WHERE kind = ? AND id = ?');
    this.putStmt = db.prepare(
      'INSERT INTO docs (kind, id, data) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET data = excluded.data',
    );
    this.delStmt = db.prepare('DELETE FROM docs WHERE kind = ? AND id = ?');
    this.countStmt = db.prepare('SELECT COUNT(*) AS n FROM docs WHERE kind = ?');
  }

  list(): T[] {
    return (this.listStmt.all(this.kind) as { data: string }[]).map((r) => JSON.parse(r.data) as T);
  }

  get(id: string): T | null {
    const row = this.getStmt.get(this.kind, id) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as T) : null;
  }

  put(value: T): void {
    this.putStmt.run(this.kind, this.key(value), JSON.stringify(value));
  }

  remove(id: string): boolean {
    return Number(this.delStmt.run(this.kind, id).changes) > 0;
  }

  count(): number {
    return Number((this.countStmt.get(this.kind) as { n: number }).n);
  }
}

export class Store {
  readonly db: DatabaseSync;
  readonly sessions: Collection<Session>;
  readonly exercises: Collection<Exercise>;
  readonly templates: Collection<Template>;
  readonly users: Collection<User>;

  /** file = ':memory:' för tester. */
  constructor(file: string, { exclusive = false } = {}) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    if (exclusive) this.db.exec('PRAGMA locking_mode = EXCLUSIVE;');
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS docs (
        kind TEXT NOT NULL,
        id   TEXT NOT NULL,
        data TEXT NOT NULL,
        PRIMARY KEY (kind, id)
      ) WITHOUT ROWID;
    `);
    this.sessions = new Collection<Session>(this.db, 'session', (s) => s.id);
    this.exercises = new Collection<Exercise>(this.db, 'exercise', (e) => e.id);
    this.templates = new Collection<Template>(this.db, 'template', (t) => t.id);
    this.users = new Collection<User>(this.db, 'user', (u) => u.username);
  }

  /** Fyller övningsbanken och mallarna första gången (rör aldrig befintliga poster). */
  seedIfEmpty(seed: { exercises: Exercise[]; templates: Template[] }): { exercises: number; templates: number } {
    let ex = 0;
    let tpl = 0;
    if (this.exercises.count() === 0) for (const e of seed.exercises) (this.exercises.put(e), ex++);
    if (this.templates.count() === 0) for (const t of seed.templates) (this.templates.put(t), tpl++);
    return { exercises: ex, templates: tpl };
  }

  /** Konsekvent kopia av databasen till en ny fil. */
  backupTo(file: string): void {
    this.db.prepare('VACUUM INTO ?').run(file);
  }

  close(): void {
    this.db.close();
  }
}
