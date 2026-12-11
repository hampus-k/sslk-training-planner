import type { HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { readToken, tokenFromRequest, type CurrentUser } from './auth';
import { ValidationError } from './model';
import { users } from './storage';

/** Den inloggade användaren, eller null. Slås upp i tabellen vid varje anrop. */
export async function currentUser(req: HttpRequest): Promise<CurrentUser | null> {
  const token = tokenFromRequest(req);
  const username = token ? readToken(token) : null;
  if (!username) return null;
  const user = await users.get(username);
  return user ? { username: user.username, role: user.role } : null;
}

/** Både tränare och admin får hantera pass och övningar. */
export async function isCoach(req: HttpRequest): Promise<boolean> {
  return (await currentUser(req)) !== null;
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): HttpResponseInit => ({
  status,
  jsonBody: body,
  headers: { 'Cache-Control': 'no-store', ...headers },
});

export const error = (status: number, message: string): HttpResponseInit => json({ error: message }, status);

type Handler = (req: HttpRequest, ctx: InvocationContext) => Promise<HttpResponseInit>;
type UserHandler = (req: HttpRequest, ctx: InvocationContext, user: CurrentUser) => Promise<HttpResponseInit>;

/** Kräver inloggad tränare eller admin. */
export function coachOnly(fn: UserHandler): Handler {
  return safe(async (req, ctx) => {
    const user = await currentUser(req);
    return user ? fn(req, ctx, user) : error(401, 'Du behöver logga in');
  });
}

/** Kräver inloggad admin. */
export function adminOnly(fn: UserHandler): Handler {
  return safe(async (req, ctx) => {
    const user = await currentUser(req);
    if (!user) return error(401, 'Du behöver logga in');
    return user.role === 'admin' ? fn(req, ctx, user) : error(403, 'Endast för admin');
  });
}

export function safe(fn: Handler): Handler {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof ValidationError) return error(400, e.message);
      if (e instanceof SyntaxError) return error(400, 'Ogiltig JSON');
      ctx.error(e);
      return error(500, 'Något gick fel på servern');
    }
  };
}
