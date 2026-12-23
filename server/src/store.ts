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
import type { Analysis } from './analyses.js';
import type { User } from './auth.js';
import { DEFAULT_CATEGORIES, nextCategoryColor, type Category, type Exercise, type Session, type Template } from './model.js';
import type { Rider, Video } from './riders.js';

type Kind = 'session' | 'exercise' | 'template' | 'user' | 'meta' | 'rider' | 'video' | 'category' | 'analysis';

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
  readonly riders: Collection<Rider>;
  readonly videos: Collection<Video>;
  readonly categories: Collection<Category>;
  /** Åkaranalyser. Sparas och tas bort med putAnalysis/removeAnalysis, så att bilden följer med. */
  readonly analyses: Collection<Analysis>;
  /** Markeringar för engångsuppdateringar av innehåll */
  private readonly meta: Collection<{ id: string; at: string }>;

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
      CREATE TABLE IF NOT EXISTS images (
        id   TEXT PRIMARY KEY,
        data BLOB NOT NULL
      );
    `);
    this.sessions = new Collection<Session>(this.db, 'session', (s) => s.id);
    this.exercises = new Collection<Exercise>(this.db, 'exercise', (e) => e.id);
    this.templates = new Collection<Template>(this.db, 'template', (t) => t.id);
    this.users = new Collection<User>(this.db, 'user', (u) => u.username);
    this.riders = new Collection<Rider>(this.db, 'rider', (r) => r.id);
    this.videos = new Collection<Video>(this.db, 'video', (v) => v.id);
    this.meta = new Collection<{ id: string; at: string }>(this.db, 'meta', (m) => m.id);
    this.categories = new Collection<Category>(this.db, 'category', (c) => c.id);
    this.analyses = new Collection<Analysis>(this.db, 'analysis', (a) => a.id);
    // Standardkategorierna skapas en gång; det admin tar bort kommer inte tillbaka.
    if (!this.meta.get('kategorier-v1')) {
      for (const c of DEFAULT_CATEGORIES) if (!this.categories.get(c.id)) this.categories.put(c);
      this.meta.put({ id: 'kategorier-v1', at: new Date().toISOString() });
    }
    // Kategorier från före färgerna får standardfärg (eller nästa lediga).
    if (!this.meta.get('kategorifarger-v1')) {
      const list = this.categories.list().sort((a, b) => a.order - b.order);
      const done: Category[] = list.filter((c) => c.color);
      for (const c of list) {
        if (c.color) continue;
        const color = DEFAULT_CATEGORIES.find((d) => d.id === c.id)?.color ?? nextCategoryColor(done);
        const updated = { ...c, color };
        this.categories.put(updated);
        done.push(updated);
      }
      this.meta.put({ id: 'kategorifarger-v1', at: new Date().toISOString() });
    }
  }

  private transaction(work: () => void): void {
    this.db.exec('BEGIN');
    try {
      work();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  /** Utan image ändras inte bilden. */
  putAnalysis(a: Analysis, image?: Uint8Array): void {
    this.transaction(() => {
      if (image) this.db.prepare('INSERT OR REPLACE INTO images (id, data) VALUES (?, ?)').run(a.id, image);
      this.analyses.put(a);
    });
  }

  removeAnalysis(id: string): void {
    this.transaction(() => {
      this.db.prepare('DELETE FROM images WHERE id = ?').run(id);
      this.analyses.remove(id);
    });
  }

  getImage(id: string): Uint8Array | null {
    const row = this.db.prepare('SELECT data FROM images WHERE id = ?').get(id) as { data: Uint8Array } | undefined;
    return row?.data ?? null;
  }

  /** Kategori-id:n i visningsordning. */
  categoryIds(): string[] {
    return this.categories.list().sort((a, b) => a.order - b.order).map((c) => c.id);
  }

  /**
   * Lägger till nya övningar en gång per nyckel (t.ex. de metodiska banorna), även i en
   * befintlig databas. Övningar som redan finns rörs inte, och sådant som tagits bort
   * efteråt kommer inte tillbaka.
   */
  addExercisesOnce(key: string, list: Exercise[]): number {
    if (this.meta.get(key)) return 0;
    let n = 0;
    for (const e of list) if (!this.exercises.get(e.id)) (this.exercises.put(e), n++);
    this.meta.put({ id: key, at: new Date().toISOString() });
    return n;
  }

  /**
   * Fyller övningsbanken och mallarna i en ny databas. Görs bara när båda är tomma,
   * så att mallar som admin tagit bort inte kommer tillbaka vid omstart.
   */
  seedIfEmpty(seed: { exercises: Exercise[]; templates: Template[] }): { exercises: number; templates: number } {
    if (this.exercises.count() > 0 || this.templates.count() > 0) return { exercises: 0, templates: 0 };
    for (const e of seed.exercises) this.exercises.put(e);
    for (const t of seed.templates) this.templates.put(t);
    return { exercises: seed.exercises.length, templates: seed.templates.length };
  }

  close(): void {
    this.db.close();
  }
}
