import { app } from '@azure/functions';
import { coachOnly, error, json, safe } from '../lib/http';
import { isValidId, parseExercise, slugify } from '../lib/model';
import { exercises, sessions, templates } from '../lib/storage';

// GET /api/exercises – hela övningsbanken (öppen för alla)
app.http('exercises-list', {
  route: 'exercises',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: safe(async () => {
    const list = (await exercises.list()).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    return json(list);
  }),
});

app.http('exercises-create', {
  route: 'exercises',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: coachOnly(async (req) => {
    const body = await req.json();
    const draft = parseExercise(body, 'tmp');
    const base = slugify(draft.name) || draft.youtubeId.toLowerCase();
    const existing = new Set((await exercises.list()).map((e) => e.id));
    let id = base;
    for (let n = 2; existing.has(id); n++) id = `${base}-${n}`;
    const ex = { ...draft, id };
    await exercises.put(ex);
    return json(ex, 201);
  }),
});

app.http('exercises-update', {
  route: 'exercises/{id}',
  methods: ['PUT'],
  authLevel: 'anonymous',
  handler: coachOnly(async (req) => {
    const id = req.params.id;
    if (!isValidId(id) || !(await exercises.get(id))) return error(404, 'Övningen finns inte');
    const ex = parseExercise(await req.json(), id);
    await exercises.put(ex);
    return json(ex);
  }),
});

app.http('exercises-delete', {
  route: 'exercises/{id}',
  methods: ['DELETE'],
  authLevel: 'anonymous',
  handler: coachOnly(async (req) => {
    const id = req.params.id;
    if (!isValidId(id)) return error(404, 'Övningen finns inte');
    const [allSessions, allTemplates] = await Promise.all([sessions.list(), templates.list()]);
    const usedIn = allSessions.filter((s) => s.exercises.some((e) => e.exerciseId === id));
    if (usedIn.length || allTemplates.some((t) => t.exercises.some((e) => e.exerciseId === id))) {
      return error(409, `Övningen används i ${usedIn.length} pass eller en mall och kan inte tas bort`);
    }
    if (!(await exercises.remove(id))) return error(404, 'Övningen finns inte');
    return { status: 204 };
  }),
});

// GET /api/templates – passmallar från säsongsplaneringen (för tränare)
app.http('templates-list', {
  route: 'templates',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: coachOnly(async () => json((await templates.list()).sort((a, b) => a.title.localeCompare(b.title, 'sv')))),
});
