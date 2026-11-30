import { describe, it, expect } from 'vitest';
import { base64url, buildAuthUrl, needsRefresh, readCallback, tokensFromResponse, SCOPES } from '../src/spotify/pkce.js';

describe('pkce helpers', () => {
  it('base64url has no padding or unsafe characters', () => {
    const s = base64url(new Uint8Array([251, 255, 191, 0, 1]));
    expect(s).toBe('-_-_AAE');
  });

  it('builds the authorize link with PKCE and the redirect', () => {
    const url = new URL(buildAuthUrl({ clientId: 'abc', redirectUri: 'http://127.0.0.1:5173/', challenge: 'xyz', state: 's1' }));
    expect(url.origin + url.pathname).toBe('https://accounts.spotify.com/authorize');
    const p = url.searchParams;
    expect(p.get('response_type')).toBe('code');
    expect(p.get('client_id')).toBe('abc');
    expect(p.get('code_challenge_method')).toBe('S256');
    expect(p.get('code_challenge')).toBe('xyz');
    expect(p.get('redirect_uri')).toBe('http://127.0.0.1:5173/');
    expect(p.get('state')).toBe('s1');
    expect(p.get('scope').split(' ')).toEqual(SCOPES);
  });

  it('asks Spotify to show the "Not you?" account screen after a logout', () => {
    const base = { clientId: 'abc', redirectUri: 'http://127.0.0.1:5173/', challenge: 'xyz', state: 's1' };
    expect(new URL(buildAuthUrl(base)).searchParams.has('show_dialog')).toBe(false);
    expect(new URL(buildAuthUrl({ ...base, showDialog: true })).searchParams.get('show_dialog')).toBe('true');
  });

  it('asks for the scopes the player needs', () => {
    for (const s of ['streaming', 'user-read-private', 'user-modify-playback-state', 'user-library-read', 'user-top-read']) {
      expect(SCOPES).toContain(s);
    }
  });

  it('refreshes a minute before expiry, and when there is no token', () => {
    expect(needsRefresh(null, 0)).toBe(true);
    expect(needsRefresh({ expiresAt: 100_000 }, 30_000)).toBe(false);
    expect(needsRefresh({ expiresAt: 100_000 }, 41_000)).toBe(true);
  });

  it('reads code, state and errors from the redirect', () => {
    expect(readCallback('?code=c1&state=s1')).toEqual({ code: 'c1', state: 's1', error: null });
    expect(readCallback('?error=access_denied&state=s1')).toEqual({ code: null, state: 's1', error: 'access_denied' });
    expect(readCallback('')).toBe(null);
  });

  it('keeps the old refresh token when Spotify does not send a new one', () => {
    const t = tokensFromResponse({ access_token: 'a2', expires_in: 3600 }, { refresh: 'r1' }, 1000);
    expect(t).toEqual({ access: 'a2', refresh: 'r1', expiresAt: 1000 + 3600 * 1000 });
    expect(tokensFromResponse({ access_token: 'a3', refresh_token: 'r2', expires_in: 60 }, { refresh: 'r1' }, 0).refresh).toBe('r2');
  });
});
