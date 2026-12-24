// Liten router på node:http – inga ramverk att installera eller hålla uppdaterade.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { bearerToken, readToken, tokenFromRequest, type CurrentUser } from './auth.js';
import { handleCors } from './cors.js';
import { ValidationError } from './model.js';
import type { Store } from './store.js';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  params: Record<string, string>;
  query: URLSearchParams;
  store: Store;
  /** Läser JSON-kroppen (högst 1 MB). */
  body(): Promise<Record<string, unknown>>;
  /** Den inloggade användaren, eller null. Slås upp i databasen vid varje anrop. */
  user(): CurrentUser | null;
  /** Kräver inloggad tränare eller admin. */
  requireUser(): CurrentUser;
  /** Kräver inloggad admin. */
  requireAdmin(): CurrentUser;
}

export interface Reply {
  status?: number;
  body?: unknown;
  /** Binärt svar i stället för JSON (sätt Content-Type i headers) */
  raw?: Uint8Array;
  headers?: Record<string, string>;
}

type Handler = (ctx: Ctx) => Reply | Promise<Reply>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

const MAX_BODY = 1024 * 1024;

export class Router {
  private routes: Route[] = [];

  add(method: string, path: string, handler: Handler): this {
    const keys: string[] = [];
    const pattern = new RegExp(
      '^' + path.replace(/\{(\w+)\}/g, (_, k: string) => (keys.push(k), '([^/]+)')) + '/?$',
    );
    this.routes.push({ method, pattern, keys, handler });
    return this;
  }

  /** Returnerar false om ingen route matchade sökvägen. */
  async handle(req: IncomingMessage, res: ServerResponse, store: Store): Promise<boolean> {
    if (handleCors(req, res)) return true;
    const url = new URL(req.url ?? '/', 'http://x');
    const matching = this.routes.filter((r) => r.pattern.test(url.pathname));
    if (matching.length === 0) return false;
    const route = matching.find((r) => r.method === req.method);
    if (!route) {
      send(res, { status: 405, body: { error: 'Metoden stöds inte' } });
      return true;
    }
    const m = url.pathname.match(route.pattern)!;
    const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));

    let cachedUser: CurrentUser | null | undefined;
    const user = () => {
      if (cachedUser !== undefined) return cachedUser;
      const token = bearerToken(req) ?? tokenFromRequest(req);
      const name = token ? readToken(token) : null;
      const u = name ? store.users.get(name) : null;
      cachedUser = u ? { username: u.username, role: u.role, groups: u.groups ?? [] } : null;
      return cachedUser;
    };
    // Fristående funktioner (inte this), så att de går att plocka ut ur ctx.
    const requireUser = () => {
      const u = user();
      if (!u) throw new HttpError(401, 'Du behöver logga in');
      return u;
    };
    const requireAdmin = () => {
      const u = requireUser();
      if (u.role !== 'admin') throw new HttpError(403, 'Endast för admin');
      return u;
    };
    const ctx: Ctx = {
      req,
      res,
      params,
      query: url.searchParams,
      store,
      body: () => readJson(req),
      user,
      requireUser,
      requireAdmin,
    };

    try {
      send(res, await route.handler(ctx));
    } catch (e) {
      if (e instanceof HttpError) send(res, { status: e.status, body: { error: e.message } });
      else if (e instanceof ValidationError) send(res, { status: 400, body: { error: e.message } });
      else {
        console.error(e);
        send(res, { status: 500, body: { error: 'Något gick fel på servern' } });
      }
    }
    return true;
  }
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, 'För mycket data');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return {};
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    throw new HttpError(400, 'Ogiltig JSON');
  }
}

export function send(res: ServerResponse, reply: Reply): void {
  const status = reply.status ?? 200;
  const headers: Record<string, string> = { 'Cache-Control': 'no-store', ...reply.headers };
  if (reply.raw) {
    res.writeHead(status, headers).end(reply.raw);
    return;
  }
  if (reply.body === undefined || status === 204) {
    res.writeHead(status, headers).end();
    return;
  }
  res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(reply.body));
}
