import { app } from '@azure/functions';
import { randomUUID } from 'node:crypto';
import { coachOnly, error, isCoach, json, safe } from '../lib/http';
import { GROUPS, isValidId, parseSession, type Session } from '../lib/model';
import { sessions } from '../lib/storage';

const byDate = (a: Session, b: Session) => (a.date + a.start).localeCompare(b.date + b.start);

// GET /api/sessions?group=U14  – publicerade pass (tränare ser även utkast)
app.http('sessions-list', {
  route: 'sessions',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: safe(async (req) => {
    const group = req.query.get('group');
    if (group && !(GROUPS as readonly string[]).includes(group)) return error(400, 'Okänd grupp');
    const coach = await isCoach(req);
    const list = (await sessions.list())
      .filter((s) => s.published || coach)
      .filter((s) => !group || s.groups.includes(group as Session['groups'][number]))
      .sort(byDate);
    return json(list);
  }),
});

app.http('sessions-get', {
  route: 'sessions/{id}',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: safe(async (req) => {
    const id = req.params.id;
    if (!isValidId(id)) return error(404, 'Passet finns inte');
    const s = await sessions.get(id);
    if (!s || (!s.published && !(await isCoach(req)))) return error(404, 'Passet finns inte');
    return json(s);
  }),
});

app.http('sessions-create', {
  route: 'sessions',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: coachOnly(async (req) => {
    const s = parseSession(await req.json(), randomUUID());
    s.updatedAt = new Date().toISOString();
    await sessions.put(s);
    return json(s, 201);
  }),
});

app.http('sessions-update', {
  route: 'sessions/{id}',
  methods: ['PUT'],
  authLevel: 'anonymous',
  handler: coachOnly(async (req) => {
    const id = req.params.id;
    if (!isValidId(id) || !(await sessions.get(id))) return error(404, 'Passet finns inte');
    const s = parseSession(await req.json(), id);
    s.updatedAt = new Date().toISOString();
    await sessions.put(s);
    return json(s);
  }),
});

app.http('sessions-delete', {
  route: 'sessions/{id}',
  methods: ['DELETE'],
  authLevel: 'anonymous',
  handler: coachOnly(async (req) => {
    const id = req.params.id;
    if (!isValidId(id) || !(await sessions.remove(id))) return error(404, 'Passet finns inte');
    return { status: 204 };
  }),
});
