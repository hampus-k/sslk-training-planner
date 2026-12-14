export const GROUPS = ['U10', 'U12', 'U14', 'U16'] as const;
export type Group = (typeof GROUPS)[number];

export const CATEGORIES = [
  { id: 'fram-bak', label: 'Fram–bak' },
  { id: 'sida-sida', label: 'Sida–sida' },
  { id: 'upp-ned', label: 'Upp–ned' },
  { id: 'rotation', label: 'Rotation' },
  { id: 'inspiration', label: 'Inspiration' },
] as const;
export type Category = (typeof CATEGORIES)[number]['id'];

export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;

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
  categories: Category[];
  description: string;
  course?: Course;
  needsName?: boolean;
}

export const isCourse = (e: Exercise) => e.kind === 'bana';

export type ExerciseFilter = Category | 'alla' | 'banor';

/** Metodiska banor visas bara under filtret "Metodiska banor"; övriga filter visar videoövningar. */
export function matchesFilter(e: Exercise, f: ExerciseFilter): boolean {
  if (f === 'banor') return isCourse(e);
  if (isCourse(e)) return false;
  return f === 'alla' || e.categories.includes(f);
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
  templates: () => request<Template[]>('GET', '/api/templates'),
  createTemplate: (t: Omit<Template, 'id'>) => request<Template>('POST', '/api/templates', t),
  updateTemplate: (id: string, t: Omit<Template, 'id'>) => request<Template>('PUT', `/api/templates/${encodeURIComponent(id)}`, t),
  deleteTemplate: (id: string) => request<void>('DELETE', `/api/templates/${encodeURIComponent(id)}`),
  users: () => request<UserInfo[]>('GET', '/api/users'),
  createUser: (u: { username: string; password: string; role: Role; groups: Group[] }) => request<UserInfo>('POST', '/api/users', u),
  updateUser: (username: string, u: { password?: string; role?: Role; groups?: Group[] }) =>
    request<UserInfo>('PUT', `/api/users/${encodeURIComponent(username)}`, u),
  deleteUser: (username: string) => request<void>('DELETE', `/api/users/${encodeURIComponent(username)}`),
};

export interface ExerciseInput {
  name: string;
  kind: 'video' | 'bana';
  youtube: string;
  categories: Category[];
  description: string;
  course?: Course;
}

export type Role = 'admin' | 'tranare';

export interface UserInfo {
  username: string;
  role: Role;
  groups: Group[];
  createdAt: string;
}
