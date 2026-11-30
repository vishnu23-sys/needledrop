// Browser side of the login: redirect to Spotify, swap the code for tokens, keep them fresh.
import { useStore } from '../store.js';
import { buildAuthUrl, challengeFor, needsRefresh, randomString, readCallback, tokensFromResponse } from './pkce.js';

export const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID || '';
export const REDIRECT_URI = location.origin + import.meta.env.BASE_URL;
const KEY = 'needledrop.tokens';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = (t) => localStorage.setItem(KEY, JSON.stringify(t));

export async function login() {
  const verifier = randomString(64);
  const state = randomString(16);
  sessionStorage.setItem('needledrop.verifier', verifier);
  sessionStorage.setItem('needledrop.state', state);
  // After a logout, have Spotify show its account screen so you can switch accounts.
  const showDialog = localStorage.getItem('needledrop.loggedOut') === '1';
  location.assign(buildAuthUrl({ clientId: CLIENT_ID, redirectUri: REDIRECT_URI, challenge: await challengeFor(verifier), state, showDialog }));
}

export function logout() {
  useStore.getState().sdk?.disconnect?.(); // take the "Needledrop" device off your Spotify
  localStorage.removeItem(KEY);
  localStorage.removeItem('needledrop.me');
  localStorage.setItem('needledrop.loggedOut', '1');
  location.assign(REDIRECT_URI);
}

async function tokenRequest(body, prev) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
  });
  if (!res.ok) throw new Error(`Spotify login failed (${res.status})`);
  const t = tokensFromResponse(await res.json(), prev, Date.now());
  save(t);
  return t;
}

/** Call once on load. Finishes a login redirect if there is one. Returns true when logged in. */
export async function initAuth() {
  const cb = readCallback(location.search);
  if (cb) {
    history.replaceState(null, '', REDIRECT_URI);
    const verifier = sessionStorage.getItem('needledrop.verifier');
    const state = sessionStorage.getItem('needledrop.state');
    sessionStorage.removeItem('needledrop.verifier');
    sessionStorage.removeItem('needledrop.state');
    if (cb.error) throw new Error(cb.error === 'access_denied' ? 'You cancelled the Spotify login.' : `Spotify said: ${cb.error}`);
    if (!verifier || cb.state !== state) throw new Error('That login link was stale. Try logging in again.');
    await tokenRequest({ grant_type: 'authorization_code', code: cb.code, redirect_uri: REDIRECT_URI, code_verifier: verifier });
    localStorage.removeItem('needledrop.loggedOut');
    return true;
  }
  return !!load()?.refresh;
}

let refreshing = null;
/** A valid access token, refreshing it if needed (one refresh at a time). */
export async function getAccessToken() {
  const t = load();
  if (!t) throw new Error('Not logged in');
  if (!needsRefresh(t, Date.now())) return t.access;
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh }, t).finally(() => { refreshing = null; });
  return (await refreshing).access;
}
