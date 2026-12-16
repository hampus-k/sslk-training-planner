import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parseExercise, parseInstagram, parseSession, parseYoutubeId, ValidationError } from '../src/model.js';

const valid = {
  date: '2026-12-12', start: '09:30', end: '11:30', place: 'Södra berget',
  groups: ['U16', 'U14'], title: 'Fram-bak', description: '', published: true,
  exercises: [{ exerciseId: 'swiss-drill', text: 'Syfte' }],
};

test('giltigt pass tolkas och grupper sorteras', () => {
  const s = parseSession(valid, 'abc');
  assert.deepEqual(s.groups, ['U14', 'U16']);
  assert.equal(s.exercises[0].text, 'Syfte');
});

test('ogiltiga pass avvisas', () => {
  for (const bad of [
    { ...valid, date: '2026-02-30' },
    { ...valid, end: '09:00' },
    { ...valid, groups: [] },
    { ...valid, groups: ['U99'] },
    { ...valid, title: '  ' },
    { ...valid, exercises: [{ exerciseId: '../x' }] },
  ]) {
    assert.throws(() => parseSession(bad, 'abc'), ValidationError, JSON.stringify(bad));
  }
});

test('YouTube-id ur olika länkformat', () => {
  const id = 'fyrENHXtIcA';
  for (const url of [
    id,
    `https://www.youtube.com/watch?v=${id}&list=PLx&index=37`,
    `https://youtu.be/${id}?t=3`,
    `https://m.youtube.com/shorts/${id}`,
    `https://www.google.com/url?q=https://www.youtube.com/watch?v%3D${id}%26list%3DPL&sa=D`,
  ]) {
    assert.equal(parseYoutubeId(url), id, url);
  }
  assert.equal(parseYoutubeId('https://evil.example/watch?v=fyrENHXtIcA'), null);
});

test('övning kräver giltig video och kända kategorier', () => {
  const ex = parseExercise({ name: 'Swiss', youtube: 'https://youtu.be/s-AEEhmZBk4', categories: ['fram-bak'] }, 'x');
  assert.equal(ex.youtubeId, 's-AEEhmZBk4');
  assert.throws(() => parseExercise({ name: 'X', youtube: 'nope', categories: [] }, 'x'), ValidationError);
  assert.throws(() => parseExercise({ name: 'X', youtube: 's-AEEhmZBk4', categories: ['fel'] }, 'x'), ValidationError);
});

test('metodisk bana: ingen video, kräver uppställning, bara tillåtna bildkällor', () => {
  const bana = {
    kind: 'bana', name: 'Trekäppsbana', categories: ['sida-sida'],
    course: { setup: 'Tre käppar', task: 'Åk', image: 'https://cms.kunskapsarenan.se/assets/x/bild-9.png', source: 'https://kunskapsarenan.se/x' },
  };
  const e = parseExercise(bana, 'trekappsbana');
  assert.equal(e.kind, 'bana');
  assert.equal(e.youtubeId, '');
  assert.equal(e.course?.setup, 'Tre käppar');
  assert.equal(parseExercise({ ...bana, course: { ...bana.course, image: '/banor/parallelslalom.svg' } }, 'x').course?.image, '/banor/parallelslalom.svg');
  assert.throws(() => parseExercise({ ...bana, course: { ...bana.course, setup: '' } }, 'x'), ValidationError);
  assert.throws(() => parseExercise({ ...bana, course: { ...bana.course, image: 'https://evil.example/x.png' } }, 'x'), ValidationError);
  assert.throws(() => parseExercise({ ...bana, course: { ...bana.course, image: 'javascript:alert(1)' } }, 'x'), ValidationError);
  assert.throws(() => parseExercise({ ...bana, course: { ...bana.course, source: 'javascript:alert(1)' } }, 'x'), ValidationError);
  // Vanliga övningar kräver fortfarande video
  assert.throws(() => parseExercise({ name: 'x', categories: [] }, 'x'), ValidationError);
});

test('alla banor i data/banor.json är giltiga', () => {
  const { exercises } = JSON.parse(readFileSync(new URL('../../../data/banor.json', import.meta.url), 'utf8'));
  assert.equal(exercises.length, 21);
  for (const e of exercises) assert.deepEqual(parseExercise(e, e.id), e, e.id);
});

test('Instagram-länkar: inlägg och Reels', () => {
  assert.equal(parseInstagram('https://www.instagram.com/reel/C5Z8x0yNk1a/?igsh=MWQ1ZGUxMzBkMA=='), 'reel/C5Z8x0yNk1a');
  assert.equal(parseInstagram('https://instagram.com/reels/C5Z8x0yNk1a'), 'reel/C5Z8x0yNk1a');
  assert.equal(parseInstagram('https://www.instagram.com/p/C4abcDEF_-1/'), 'p/C4abcDEF_-1');
  assert.equal(parseInstagram('https://www.instagram.com/skiteamsweden/reel/C5Z8x0yNk1a/'), 'reel/C5Z8x0yNk1a');
  assert.equal(parseInstagram('https://m.instagram.com/tv/B1234567/'), 'tv/B1234567');
  assert.equal(parseInstagram('https://www.instagram.com/skiteamsweden/'), null, 'profil, inte inlägg');
  assert.equal(parseInstagram('https://evil.example/reel/C5Z8x0yNk1a'), null);
  assert.equal(parseInstagram('instagram.com/p/DfMyibmNStB/'), 'p/DfMyibmNStB', 'utan https://');
  assert.equal(parseInstagram('www.instagram.com/reel/DfMyibmNStB'), 'reel/DfMyibmNStB');
  assert.throws(() => parseExercise({ name: 'Gammal flik', youtube: 'https://www.instagram.com/p/DfMyibmNStB/', categories: [] }, 'x'), /Ladda om/);
  assert.equal(parseInstagram('javascript:alert(1)'), null);

  const ig = parseExercise({ name: 'Reel', video: 'https://www.instagram.com/reel/C5Z8x0yNk1a/', categories: [] }, 'x');
  assert.equal(ig.instagram, 'reel/C5Z8x0yNk1a');
  assert.equal(ig.youtubeId, '');
  const yt = parseExercise({ name: 'YT', video: 'https://youtu.be/s-AEEhmZBk4', categories: [] }, 'x');
  assert.equal(yt.youtubeId, 's-AEEhmZBk4');
  assert.ok(!('instagram' in yt));
  assert.equal(parseExercise({ name: 'Gammal klient', youtube: 's-AEEhmZBk4', categories: [] }, 'x').youtubeId, 's-AEEhmZBk4');
  assert.throws(() => parseExercise({ name: 'X', video: 'https://www.instagram.com/skiteamsweden/', categories: [] }, 'x'), /Instagram/);
});
