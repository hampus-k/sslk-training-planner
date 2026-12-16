// Datamodell och validering. Allt som kommer in från klienten passerar här.

export const GROUPS = ['U8', 'U10', 'U12', 'U14', 'U16'] as const;
export type Group = (typeof GROUPS)[number];

/** Övningskategori. Admin lägger till, byter namn på, sorterar och tar bort. */
export interface Category {
  id: string;
  label: string;
  order: number;
  /** Färg ur CATEGORY_COLORS (saknas i äldre data: appen väljer efter ordning) */
  color?: string;
}

/** Färgerna kategorierna kan ha (appen har motsvarande nyanser). */
export const CATEGORY_COLORS = ['blue', 'green', 'amber', 'purple', 'rose', 'teal', 'orange', 'slate'] as const;

export function parseCategoryColor(v: unknown): string {
  if (!(CATEGORY_COLORS as readonly unknown[]).includes(v)) throw new ValidationError('Okänd färg');
  return v as string;
}

/** Första färgen som ingen kategori har, annars nästa i tur. */
export function nextCategoryColor(existing: Category[]): string {
  const used = new Set(existing.map((c) => c.color));
  return CATEGORY_COLORS.find((c) => !used.has(c)) ?? CATEGORY_COLORS[existing.length % CATEGORY_COLORS.length];
}

/** Kategorierna som finns från början (skapas en gång i varje databas). */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'fram-bak', label: 'Fram–bak', order: 1, color: 'blue' },
  { id: 'sida-sida', label: 'Sida–sida', order: 2, color: 'green' },
  { id: 'upp-ned', label: 'Upp–ned', order: 3, color: 'amber' },
  { id: 'rotation', label: 'Rotation', order: 4, color: 'purple' },
  { id: 'inspiration', label: 'Inspiration', order: 5, color: 'rose' },
];
const DEFAULT_IDS = DEFAULT_CATEGORIES.map((c) => c.id);
/** Filternamn i appen som inte får användas som kategori-id. */
export const RESERVED_CATEGORY_IDS = ['alla', 'banor'];

export const byOrder = (a: Category, b: Category) => a.order - b.order || a.label.localeCompare(b.label, 'sv');

export function parseCategoryLabel(body: unknown): string {
  const b = (body ?? {}) as Record<string, unknown>;
  return str(b.label, 'Namn', 40);
}

/** Metodisk bana: uppställning och instruktioner i stället för video. */
export interface Course {
  age: string;
  level: string;
  focus: string;
  setup: string;
  task: string;
  purpose: string;
  challenge: string;
  /** Skiss: från Kunskapsarenan eller en egen bild under /banor/ */
  image: string;
  /** Länk till källan */
  source: string;
}

export interface Exercise {
  id: string;
  name: string;
  /** 'video' (standard) eller 'bana' */
  kind?: 'video' | 'bana';
  /** Tom för banor och Instagram-övningar */
  youtubeId: string;
  /** Instagram-inlägg eller Reel: "p/KOD", "reel/KOD" eller "tv/KOD" */
  instagram?: string;
  /** Kategori-id:n */
  categories: string[];
  description: string;
  course?: Course;
  needsName?: boolean;
}

export interface SessionExercise {
  exerciseId: string;
  text: string;
}

export interface Session {
  id: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  place: string;
  groups: Group[];
  title: string;
  description: string;
  exercises: SessionExercise[];
  published: boolean;
  /** Andel av passet (0–100 %) i tävlingslik bana. Bara för tränare; saknas = ej angivet. */
  competitionPct?: number;
  updatedAt?: string;
}

export interface Template {
  id: string;
  title: string;
  focus: string;
  description: string;
  exercises: SessionExercise[];
}

export class ValidationError extends Error {}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const YT_RE = /^[A-Za-z0-9_-]{11}$/;
const ID_RE = /^[a-z0-9-]{1,80}$/;

function str(v: unknown, field: string, max: number, required = true): string {
  if (v === undefined || v === null || v === '') {
    if (required) throw new ValidationError(`${field} saknas`);
    return '';
  }
  if (typeof v !== 'string') throw new ValidationError(`${field} måste vara text`);
  const s = v.trim();
  if (required && !s) throw new ValidationError(`${field} saknas`);
  if (s.length > max) throw new ValidationError(`${field} får vara högst ${max} tecken`);
  return s;
}

function isRealDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function parseSession(body: unknown, id: string): Session {
  if (!body || typeof body !== 'object') throw new ValidationError('Ogiltig data');
  const b = body as Record<string, unknown>;

  const date = str(b.date, 'Datum', 10);
  if (!DATE_RE.test(date) || !isRealDate(date)) throw new ValidationError('Datum måste vara ÅÅÅÅ-MM-DD');
  const start = str(b.start, 'Starttid', 5);
  const end = str(b.end, 'Sluttid', 5);
  if (!TIME_RE.test(start) || !TIME_RE.test(end)) throw new ValidationError('Tid måste vara TT:MM');
  if (end <= start) throw new ValidationError('Sluttiden måste vara efter starttiden');

  const groups = parseGroups(b.groups);
  if (groups.length === 0) throw new ValidationError('Välj minst en grupp');

  const exercises = parseSessionExercises(b.exercises);

  let competitionPct: number | undefined;
  if (b.competitionPct !== undefined && b.competitionPct !== null && b.competitionPct !== '') {
    const n = Number(b.competitionPct);
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new ValidationError('Tävlingslik bana anges i hela procent, 0–100');
    competitionPct = n;
  }

  return {
    id,
    date,
    start,
    end,
    place: str(b.place, 'Plats', 80, false),
    groups,
    title: str(b.title, 'Rubrik', 100),
    description: str(b.description, 'Beskrivning', 2000, false),
    exercises,
    published: b.published === true,
    ...(competitionPct === undefined ? {} : { competitionPct }),
  };
}

/** Utan tränarinloggning: ta bort det som bara tränarna ska se. */
export function publicSession(s: Session): Session {
  const { competitionPct: _hidden, ...rest } = s;
  return rest;
}

function parseSessionExercises(v: unknown): SessionExercise[] {
  const list = v ?? [];
  if (!Array.isArray(list) || list.length > 30) throw new ValidationError('Högst 30 övningar per pass');
  return list.map((e, i) => {
    const o = (e ?? {}) as Record<string, unknown>;
    const exerciseId = str(o.exerciseId, `Övning ${i + 1}`, 80);
    if (!ID_RE.test(exerciseId)) throw new ValidationError(`Övning ${i + 1} har ogiltigt id`);
    return { exerciseId, text: str(o.text, `Text till övning ${i + 1}`, 500, false) };
  });
}

/** Grupplista: okända grupper avvisas, dubbletter tas bort, ordningen blir U8, U10, U12, U14, U16. */
export function parseGroups(v: unknown): Group[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ValidationError('Grupper måste vara en lista');
  if (!v.every((g) => (GROUPS as readonly unknown[]).includes(g))) throw new ValidationError('Okänd grupp');
  return GROUPS.filter((g) => v.includes(g));
}

/** Plockar ut YouTube-id ur en länk (watch?v=, youtu.be/, shorts/, embed/) eller ett rent id. */
export function parseYoutubeId(input: string): string | null {
  const s = input.trim();
  if (YT_RE.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');
  if (host === 'google.com' && url.pathname === '/url') {
    const q = url.searchParams.get('q');
    return q ? parseYoutubeId(q) : null;
  }
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.slice(1, 12);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v');
    const m = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
    if (!id && m) id = m[1];
  }
  return id && YT_RE.test(id) ? id : null;
}

const IG_CODE_RE = /^[A-Za-z0-9_-]{5,40}$/;

/**
 * Instagram-länk → "reel/KOD", "p/KOD" eller "tv/KOD" (null om det inte är ett inlägg/en Reel).
 * Klarar instagram.com/reel/KOD, /reels/KOD, /p/KOD, /tv/KOD, med eller utan användarnamn först,
 * och med ?igsh=… eller annat efter.
 */
export function parseInstagram(input: string): string | null {
  let url: URL;
  const s = input.trim();
  try {
    // Länkar som klistrats in utan https:// (instagram.com/p/…)
    url = new URL(/^[a-z]+:/i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^(www|m)\./, '');
  if (host !== 'instagram.com' && host !== 'instagr.am') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  for (let i = 0; i < parts.length - 1; i++) {
    const type = parts[i] === 'reels' ? 'reel' : parts[i];
    if ((type === 'p' || type === 'reel' || type === 'tv') && IG_CODE_RE.test(parts[i + 1])) return `${type}/${parts[i + 1]}`;
  }
  return null;
}

// Bilder får bara komma därifrån sidans säkerhetspolicy tillåter dem.
const IMAGE_RE = /^(https:\/\/cms\.kunskapsarenan\.se\/[A-Za-z0-9._~\/-]+|\/banor\/[a-z0-9-]+\.(svg|png|jpg|webp))$/;
const SOURCE_RE = /^https:\/\/[^\s"'<>]+$/;

function parseCourse(v: unknown): Course {
  const c = (v ?? {}) as Record<string, unknown>;
  const image = str(c.image, 'Bild', 300, false);
  if (image && !IMAGE_RE.test(image)) throw new ValidationError('Bilden måste vara en länk till cms.kunskapsarenan.se');
  const source = str(c.source, 'Källa', 300, false);
  if (source && !SOURCE_RE.test(source)) throw new ValidationError('Källan måste vara en https-länk');
  return {
    age: str(c.age, 'Ålder', 40, false),
    level: str(c.level, 'Nivå', 40, false),
    focus: str(c.focus, 'Fokus', 100, false),
    setup: str(c.setup, 'Så sätter du banan', 1000),
    task: str(c.task, 'Uppgift', 1000, false),
    purpose: str(c.purpose, 'Syfte', 1000, false),
    challenge: str(c.challenge, 'Utmana', 1000, false),
    image,
    source,
  };
}

/** validCategories: giltiga kategori-id:n i visningsordning. */
export function parseExercise(body: unknown, id: string, validCategories: readonly string[] = DEFAULT_IDS): Exercise {
  if (!body || typeof body !== 'object') throw new ValidationError('Ogiltig data');
  const b = body as Record<string, unknown>;
  const isCourse = b.kind === 'bana';
  let youtubeId = '';
  let instagram: string | null = null;
  if (!isCourse) {
    // Fältet heter video (äldre klienter skickar youtube): en YouTube- eller Instagram-länk.
    const link = str(b.video ?? b.youtube ?? b.youtubeId, 'Videolänk', 500);
    youtubeId = parseYoutubeId(link) ?? '';
    if (!youtubeId) instagram = parseInstagram(link);
    if (!youtubeId && !instagram) {
      throw new ValidationError('Länken måste gå till en YouTube-video eller ett Instagram-inlägg/en Reel');
    }
    // En flik med appen från före Instagram-stödet skickar fältet youtube och kan inte visa Instagram.
    if (instagram && b.video === undefined) {
      throw new ValidationError('Ladda om sidan (Ctrl+F5 på datorn, dra ned på mobilen) för att kunna lägga in Instagram-länkar');
    }
  }
  const cats = Array.isArray(b.categories) ? [...new Set(b.categories)] : [];
  if (!cats.every((c) => validCategories.includes(c as string))) {
    throw new ValidationError('Okänd kategori');
  }
  const ex: Exercise = {
    id,
    name: str(b.name, 'Namn', 80),
    youtubeId,
    categories: validCategories.filter((c) => cats.includes(c)),
    description: str(b.description, 'Beskrivning', 1000, false),
  };
  if (instagram) ex.instagram = instagram;
  if (isCourse) {
    ex.kind = 'bana';
    ex.course = parseCourse(b.course);
  }
  return ex;
}

/** Passmall: rubrik, fokus, beskrivning och övningar (samma regler som för pass). */
export function parseTemplate(body: unknown, id: string): Template {
  if (!body || typeof body !== 'object') throw new ValidationError('Ogiltig data');
  const b = body as Record<string, unknown>;
  return {
    id,
    title: str(b.title, 'Namn på mallen', 100),
    focus: str(b.focus, 'Fokus', 60, false),
    description: str(b.description, 'Beskrivning', 2000, false),
    exercises: parseSessionExercises(b.exercises),
  };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export function isValidId(id: string | undefined): id is string {
  return !!id && ID_RE.test(id);
}
