import type { Shape } from './shapes';

export const GROUPS = ['U8', 'U10', 'U12', 'U14', 'U16'] as const;
export type Group = (typeof GROUPS)[number];

/** Övningskategori (admin hanterar dem under Övningar → Kategorier). */
export interface Category {
  id: string;
  label: string;
  order: number;
  color?: string;
}

/** Kategorifärgerna (namn → CSS-klassen cat-<namn>), i den ordning nya kategorier får dem. */
export const CATEGORY_COLORS = [
  { id: 'blue', label: 'Blå' },
  { id: 'green', label: 'Grön' },
  { id: 'amber', label: 'Gul' },
  { id: 'purple', label: 'Lila' },
  { id: 'rose', label: 'Rosa' },
  { id: 'teal', label: 'Turkos' },
  { id: 'orange', label: 'Orange' },
  { id: 'slate', label: 'Grå' },
] as const;

/** Metodisk bana: uppställning och instruktioner i stället för video. */
export interface Course {
  age: string;
  level: string;
  focus: string;
  setup: string;
  task: string;
  purpose: string;
  challenge: string;
  image: string;
  source: string;
}

export const emptyCourse = (): Course => ({ age: '', level: '', focus: '', setup: '', task: '', purpose: '', challenge: '', image: '', source: '' });

export interface Exercise {
  id: string;
  name: string;
  kind?: 'video' | 'bana';
  youtubeId: string;
  /** Instagram-inlägg eller Reel: "p/KOD", "reel/KOD" eller "tv/KOD" */
  instagram?: string;
  /** Kategori-id:n */
  categories: string[];
  description: string;
  course?: Course;
  needsName?: boolean;
}

export const isCourse = (e: Exercise) => e.kind === 'bana';

/** 'alla', 'banor' eller ett kategori-id */
/** Valda filter: kategori-id:n och/eller 'banor'. Tom lista = Alla. */
export type ExerciseFilter = string[];

/**
 * Flerval: övningen visas om den matchar något av de valda filtren.
 * Metodiska banor visas bara när filtret "Metodiska banor" är valt; Alla (tom lista) visar videoövningarna.
 */
export function matchesFilter(e: Exercise, f: ExerciseFilter): boolean {
  if (isCourse(e)) return f.includes('banor');
  return f.length === 0 || e.categories.some((c) => f.includes(c));
}

/** Slår på/av ett filter i listan. */
export function toggleFilter(f: ExerciseFilter, id: string): ExerciseFilter {
  return f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
}

export interface SessionExercise {
  exerciseId: string;
  text: string;
}

export interface Session {
  id: string;
  date: string;
  start: string;
  end: string;
  place: string;
  groups: Group[];
  title: string;
  description: string;
  exercises: SessionExercise[];
  published: boolean;
  /** Andel tävlingslik bana 0–100 % (bara för tränare; saknas = ej angivet) */
  competitionPct?: number;
}

export type SessionInput = Omit<Session, 'id'>;

export interface Template {
  id: string;
  title: string;
  focus: string;
  description: string;
  exercises: SessionExercise[];
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  if (!res.ok) {
    let message = `Fel ${res.status}`;
    try {
      message = (await res.json()).error ?? message;
    } catch {
      /* inget JSON-svar */
    }
    throw new ApiError(res.status, message);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  sessions: (group?: Group) => request<Session[]>('GET', `/api/sessions${group ? `?group=${group}` : ''}`),
  session: (id: string) => request<Session>('GET', `/api/sessions/${encodeURIComponent(id)}`),
  createSession: (s: SessionInput) => request<Session>('POST', '/api/sessions', s),
  updateSession: (id: string, s: SessionInput) => request<Session>('PUT', `/api/sessions/${encodeURIComponent(id)}`, s),
  deleteSession: (id: string) => request<void>('DELETE', `/api/sessions/${encodeURIComponent(id)}`),
  exercises: () => request<Exercise[]>('GET', '/api/exercises'),
  createExercise: (e: ExerciseInput) => request<Exercise>('POST', '/api/exercises', e),
  updateExercise: (id: string, e: ExerciseInput) => request<Exercise>('PUT', `/api/exercises/${encodeURIComponent(id)}`, e),
  deleteExercise: (id: string) => request<void>('DELETE', `/api/exercises/${encodeURIComponent(id)}`),
  categories: () => request<Category[]>('GET', '/api/categories'),
  createCategory: (label: string) => request<Category>('POST', '/api/categories', { label }),
  updateCategory: (id: string, c: { label?: string; color?: string }) => request<Category>('PUT', `/api/categories/${encodeURIComponent(id)}`, c),
  orderCategories: (ids: string[]) => request<Category[]>('PUT', '/api/categories', { ids }),
  deleteCategory: (id: string) => request<void>('DELETE', `/api/categories/${encodeURIComponent(id)}`),
  templates: () => request<Template[]>('GET', '/api/templates'),
  createTemplate: (t: Omit<Template, 'id'>) => request<Template>('POST', '/api/templates', t),
  updateTemplate: (id: string, t: Omit<Template, 'id'>) => request<Template>('PUT', `/api/templates/${encodeURIComponent(id)}`, t),
  deleteTemplate: (id: string) => request<void>('DELETE', `/api/templates/${encodeURIComponent(id)}`),
  riders: () => request<Rider[]>('GET', '/api/riders'),
  createRider: (r: { name: string; group: Group }) => request<Rider>('POST', '/api/riders', r),
  updateRider: (id: string, r: { name: string; group: Group }) => request<Rider>('PUT', `/api/riders/${encodeURIComponent(id)}`, r),
  newRiderLink: (id: string) => request<Rider>('POST', `/api/riders/${encodeURIComponent(id)}/new-link`),
  deleteRider: (id: string) => request<void>('DELETE', `/api/riders/${encodeURIComponent(id)}`),
  videos: (sessionId?: string) => request<Video[]>('GET', `/api/videos${sessionId ? `?session=${encodeURIComponent(sessionId)}` : ''}`),
  createVideo: (v: VideoInput) => request<Video>('POST', '/api/videos', v),
  updateVideo: (id: string, v: VideoInput) => request<Video>('PUT', `/api/videos/${encodeURIComponent(id)}`, v),
  deleteVideo: (id: string) => request<void>('DELETE', `/api/videos/${encodeURIComponent(id)}`),
  myVideos: () => request<MyVideo[]>('GET', '/api/rider/videos'),
  analyses: () => request<Analysis[]>('GET', '/api/analyses'),
  createAnalysis: (a: AnalysisInput & { image?: string; height?: number }) => request<Analysis>('POST', '/api/analyses', a),
  updateAnalysis: (id: string, a: AnalysisInput & { image?: string; height?: number }) => request<Analysis>('PUT', `/api/analyses/${encodeURIComponent(id)}`, a),
  deleteAnalysis: (id: string) => request<void>('DELETE', `/api/analyses/${encodeURIComponent(id)}`),
  myAnalyses: () => request<MyAnalysis[]>('GET', '/api/rider/analyses'),
  users: () => request<UserInfo[]>('GET', '/api/users'),
  createUser: (u: { username: string; password: string; role: Role; groups: Group[] }) => request<UserInfo>('POST', '/api/users', u),
  updateUser: (username: string, u: { password?: string; role?: Role; groups?: Group[] }) =>
    request<UserInfo>('PUT', `/api/users/${encodeURIComponent(username)}`, u),
  deleteUser: (username: string) => request<void>('DELETE', `/api/users/${encodeURIComponent(username)}`),
};

export interface ExerciseInput {
  name: string;
  kind: 'video' | 'bana';
  /** YouTube- eller Instagram-länk */
  video: string;
  categories: string[];
  description: string;
  course?: Course;
}

/** Åkare (tränarens vy, inklusive den hemliga nyckeln i den personliga länken). */
export interface Rider {
  id: string;
  name: string;
  group: Group;
  key: string;
  createdAt: string;
}

export type RiderInfo = Pick<Rider, 'id' | 'name' | 'group'>;

export const riderLink = (r: Pick<Rider, 'key'>) => `${location.origin}/a/${r.key}`;

/** Film (tränarens vy). */
export interface Video {
  id: string;
  youtubeId: string;
  title: string;
  date: string;
  sessionId?: string;
  riderIds: string[];
  groups: Group[];
  createdBy: string;
  createdAt: string;
}

export interface VideoInput {
  youtube: string;
  title: string;
  date: string;
  sessionId?: string;
  riderIds: string[];
  groups: Group[];
}

/** Film som en inloggad åkare ser. */
export interface MyVideo {
  id: string;
  youtubeId: string;
  title: string;
  date: string;
  sessionId?: string;
  sessionTitle?: string;
  for: string[];
}

/** Stillbild med markeringar och kommentar (tränarens vy). */
export interface AnalysisInput {
  title: string;
  note: string;
  date: string;
  sessionId?: string;
  /** Filmen analysen hör till, om någon */
  videoId?: string;
  riderIds: string[];
  shapes: Shape[];
}

export interface Analysis extends AnalysisInput {
  id: string;
  /** Bildens höjd när bredden är 1000. Saknas när analysen bara är text. */
  height?: number;
  createdBy: string;
  createdAt: string;
}

/** Åkaranalys som en inloggad åkare ser. */
export interface MyAnalysis extends Omit<AnalysisInput, 'riderIds'> {
  id: string;
  height?: number;
  sessionTitle?: string;
  for: string[];
}

export const analysisImageUrl = (id: string) => `/api/analyses/${encodeURIComponent(id)}/image`;

export type Role = 'admin' | 'gruppadmin' | 'tranare';

export interface UserInfo {
  username: string;
  role: Role;
  groups: Group[];
  createdAt: string;
}
