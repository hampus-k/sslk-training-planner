import type { HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ValidationError } from './model';

export const ROLE_COACH = 'tranare';

interface ClientPrincipal {
  userId: string;
  userDetails: string;
  userRoles: string[];
}

/**
 * Static Web Apps lägger in den inloggade användaren i headern
 * x-ms-client-principal. För hanterade funktioner sätts den av plattformen
 * och kan inte förfalskas av klienten.
 */
export function principal(req: HttpRequest): ClientPrincipal | null {
  const header = req.headers.get('x-ms-client-principal');
  if (!header) return null;
  try {
    return JSON.parse(Buffer.from(header, 'base64').toString('utf8')) as ClientPrincipal;
  } catch {
    return null;
  }
}

export function isCoach(req: HttpRequest): boolean {
  return principal(req)?.userRoles?.includes(ROLE_COACH) ?? false;
}

export const json = (body: unknown, status = 200): HttpResponseInit => ({
  status,
  jsonBody: body,
  headers: { 'Cache-Control': 'no-store' },
});

export const error = (status: number, message: string): HttpResponseInit => json({ error: message }, status);

type Handler = (req: HttpRequest, ctx: InvocationContext) => Promise<HttpResponseInit>;

/** Kräver tränarroll (skyddas också i staticwebapp.config.json) och fångar fel. */
export function coachOnly(fn: Handler): Handler {
  return safe(async (req, ctx) => (isCoach(req) ? fn(req, ctx) : error(403, 'Endast för tränare')));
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
