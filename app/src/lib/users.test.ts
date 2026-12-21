import { describe, expect, it } from 'vitest';
import { matchesUser, type UserFilter } from './users';
import type { UserInfo } from './api';

const anna: UserInfo = { username: 'Annam', role: 'tranare', groups: ['U10'], createdAt: '' };
const erik: UserInfo = { username: 'erikl', role: 'tranare', groups: ['U8', 'U10'], createdAt: '' };
const ga: UserInfo = { username: 'fredrik', role: 'gruppadmin', groups: ['U14', 'U16'], createdAt: '' };
const admin: UserInfo = { username: 'admin', role: 'admin', groups: [], createdAt: '' };
const all = [anna, erik, ga, admin];
const pick = (f: Partial<UserFilter>) => all.filter((u) => matchesUser(u, { query: '', role: null, groups: [], ...f })).map((u) => u.username);

describe('matchesUser', () => {
  it('utan filter visas alla', () => expect(pick({})).toEqual(['Annam', 'erikl', 'fredrik', 'admin']));
  it('söker på namn utan hänsyn till skiftläge', () => expect(pick({ query: ' ANN ' })).toEqual(['Annam']));
  it('filtrerar på roll', () => expect(pick({ role: 'gruppadmin' })).toEqual(['fredrik']));
  it('gruppfilter med flerval visar den som har någon av grupperna', () => {
    expect(pick({ groups: ['U8'] })).toEqual(['erikl']);
    expect(pick({ groups: ['U8', 'U16'] })).toEqual(['erikl', 'fredrik']);
  });
  it('admin utan grupper döljs när ett gruppfilter är valt', () => expect(pick({ groups: ['U10'] })).not.toContain('admin'));
  it('filtren kombineras', () => expect(pick({ groups: ['U10', 'U14'], role: 'tranare', query: 'erik' })).toEqual(['erikl']));
});
