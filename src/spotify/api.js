// Thin Web API client: adds the token, retries once on 401 and waits out 429s.
import { getAccessToken } from './auth.js';

const BASE = 'https://api.spotify.com/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function api(path, { method = 'GET', body, query } = {}, attempt = 0) {
  const url = new URL(path.startsWith('http') ? path : BASE + path);
  if (query) for (const [k, v] of Object.entries(query)) if (v != null) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${await getAccessToken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 429) {
    const info = await res.clone().json().catch(() => null);
    if (info?.error?.reason === 'QUOTA_EXCEEDED') {
      const err = new Error('Spotify is limiting this app right now (quota used up). Try again later.');
      err.status = 429; err.quota = true;
      throw err;
    }
  }
  if (res.status === 429 && attempt < 3) {
    await sleep((Number(res.headers.get('Retry-After')) || 1) * 1000);
    return api(path, { method, body, query }, attempt + 1);
  }
  if (res.status === 204 || res.status === 202) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Spotify ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Follows `next` links and returns every item (capped so a huge library can't stall the app). */
export async function all(path, query = {}, cap = 2000) {
  const out = [];
  let page = await api(path, { query: { limit: 50, ...query } });
  while (page) {
    out.push(...(page.items ?? []));
    if (!page.next || out.length >= cap) break;
    page = await api(page.next);
  }
  return out;
}

export const spotify = {
  me: () => api('/me'),
  playlists: () => all('/me/playlists'),
  /** Track count for a playlist object, across the old and new field names. */
  countOf: (pl) => pl?.items?.total ?? pl?.tracks?.total ?? 0,
  // Since Feb 2026 (Development Mode): items only for playlists you own or collaborate on,
  // and each entry holds `item` (older responses used `track`).
  playlistTracks: async (id) => (await all(`/playlists/${id}/items`, { additional_types: 'track', market: 'from_token' }))
    .map((e) => e.item ?? e.track).filter((t) => t && t.type === 'track'),
  liked: async (cap) => (await all('/me/tracks', { market: 'from_token' }, cap)).map((e) => e.track ?? e.item).filter(Boolean),
  // Library endpoints take URIs now (max 40 per call).
  isSaved: (uris) => api('/me/library/contains', { query: { uris: uris.join(',') } }),
  save: (uris) => api('/me/library', { method: 'PUT', body: { uris } }),
  unsave: (uris) => api('/me/library', { method: 'DELETE', body: { uris } }),
  search: (q, offset = 0) => api('/search', { query: { q, type: 'track,album,artist,playlist', limit: 10, offset } }),
  top: (type, range) => api(`/me/top/${type}`, { query: { time_range: range, limit: 20 } }),
  recent: () => api('/me/player/recently-played', { query: { limit: 30 } }),
  devices: () => api('/me/player/devices'),
  state: () => api('/me/player'),
  queue: () => api('/me/player/queue'),
  transfer: (deviceId, play = false) => api('/me/player', { method: 'PUT', body: { device_ids: [deviceId], play } }),
  play: (body, deviceId) => api('/me/player/play', { method: 'PUT', body, query: { device_id: deviceId } }),
  addToQueue: (uri, deviceId) => api('/me/player/queue', { method: 'POST', query: { uri, device_id: deviceId } }),
  // Remote control of another device (used when this browser can't play).
  pause: (deviceId) => api('/me/player/pause', { method: 'PUT', query: { device_id: deviceId } }),
  resume: (deviceId) => api('/me/player/play', { method: 'PUT', query: { device_id: deviceId } }),
  next: (deviceId) => api('/me/player/next', { method: 'POST', query: { device_id: deviceId } }),
  previous: (deviceId) => api('/me/player/previous', { method: 'POST', query: { device_id: deviceId } }),
  seek: (ms, deviceId) => api('/me/player/seek', { method: 'PUT', query: { position_ms: ms, device_id: deviceId } }),
  volume: (pct, deviceId) => api('/me/player/volume', { method: 'PUT', query: { volume_percent: pct, device_id: deviceId } }),
  shuffle: (on, deviceId) => api('/me/player/shuffle', { method: 'PUT', query: { state: on, device_id: deviceId } }),
  repeat: (mode, deviceId) => api('/me/player/repeat', { method: 'PUT', query: { state: mode, device_id: deviceId } }),
};
