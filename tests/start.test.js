import { describe, it, expect } from 'vitest';
import { judgeStart } from '../src/lib/format.js';

const t = (id) => ({ id, name: id, uri: `spotify:track:${id}` });

describe('judgeStart (did Spotify start the song you picked?)', () => {
  it('waits while Spotify still reports the song that was playing before', () => {
    expect(judgeStart(t('A'), t('OLD'), t('OLD'))).toBe('wait');
  });
  it('is happy once your song starts', () => {
    expect(judgeStart(t('A'), t('OLD'), t('A'))).toBe('ok');
  });
  it('speaks up when a different song starts instead', () => {
    expect(judgeStart(t('A'), t('OLD'), t('B'))).toBe('skipped');
  });
  it('is happy when you pick the song that was already playing', () => {
    expect(judgeStart(t('A'), t('A'), t('A'))).toBe('ok');
  });
  it('judges the first report when nothing was playing before', () => {
    expect(judgeStart(t('A'), null, t('B'))).toBe('skipped');
  });
  it('counts a relinked copy of your song as your song', () => {
    expect(judgeStart(t('A'), t('OLD'), { ...t('A2'), linked_from: { uri: 'spotify:track:A' } })).toBe('ok');
  });
});
