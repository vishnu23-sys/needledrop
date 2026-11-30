// Pure helpers for Spotify's Authorization Code + PKCE flow (no secret needed in the browser).

export const SCOPES = [
  'streaming',                    // play in this browser tab (Web Playback SDK)
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'user-read-recently-played',
  'user-top-read',
  'user-library-read',
  'user-library-modify',
  'playlist-read-private',
  'playlist-read-collaborative',
];

export function base64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const v = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(v, (x) => chars[x % chars.length]).join('');
}

export async function challengeFor(verifier) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(hash));
}

export function buildAuthUrl({ clientId, redirectUri, challenge, state, showDialog = false }) {
  const p = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES.join(' '),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    redirect_uri: redirectUri,
    state,
  });
  if (showDialog) p.set('show_dialog', 'true'); // lets you pick a different account ("Not you?")
  return `https://accounts.spotify.com/authorize?${p}`;
}

/** True when there is no token or it expires within a minute. */
export function needsRefresh(tokens, now) {
  return !tokens || now > tokens.expiresAt - 60_000;
}

/** Reads ?code / ?error / ?state from the redirect, or null if this isn't a redirect. */
export function readCallback(search) {
  const p = new URLSearchParams(search);
  if (!p.has('code') && !p.has('error')) return null;
  return { code: p.get('code'), state: p.get('state'), error: p.get('error') };
}

export function tokensFromResponse(res, prev, now) {
  return {
    access: res.access_token,
    refresh: res.refresh_token ?? prev?.refresh ?? null,
    expiresAt: now + res.expires_in * 1000,
  };
}
