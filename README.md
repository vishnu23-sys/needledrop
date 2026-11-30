# Needledrop

**Live:** https://vishnu23-sys.github.io/needledrop/ (try the demo: [`?demo`](https://vishnu23-sys.github.io/needledrop/?demo))

A record room for your Spotify. Your playlists become crates you walk past in 3D, your songs become
records you flick through, and the music plays right in the browser.

- **Record room**: walk an aisle of crates (scroll or arrow keys); hover a crate to peek at what's inside.
- **All crates**: every playlist in one list, with its songs shown as you rest on it.
- **Crate digging**: flip through records by moving the mouse or scrolling; Enter plays from there, Q queues.
- **Now playing**: a turntable with the sleeve, Side A and B, and a glow in the cover's colours.
  Tap **T** along with the beat and the glow pulses in time (Spotify doesn't share beat data, so you tap it in).
- **Queue**, **Search** and **Your listening** (top artists and songs, when you listen, decades).

Try it without Spotify: run it and open `http://127.0.0.1:5173/?demo`.

## Run it with your own Spotify

You need Node 20+ and a Spotify Premium account (Spotify only lets Premium accounts play in the browser).

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) and **Create app**.
   - Redirect URI: `http://127.0.0.1:5173/` (exactly, with the slash; add your hosted URL too if you deploy it).
   - APIs: tick **Web API** and **Web Playback SDK**.
2. Copy the app's **Client ID** (not the secret; Needledrop doesn't need it).
3. In this folder:
   ```sh
   cp .env.example .env.local      # then put your Client ID after VITE_SPOTIFY_CLIENT_ID=
   npm install
   npm run dev
   ```
4. Open **http://127.0.0.1:5173/** in Chrome or Edge (use `127.0.0.1`, not `localhost`) and log in.

## Letting friends use your copy

Spotify apps start in Development Mode, which allows **up to 5 people** besides the owner. To let a friend in,
open your app on the Spotify dashboard → **User Management** → add their name and the email of their Spotify
account. They also need Premium to play in the browser. Anyone else can run their own copy with their own Client ID
(steps above).

## Things Spotify doesn't allow (since February 2026)

- Songs inside playlists you **follow** but don't own can't be listed, so those crates are sealed (you can still play them).
- Artist genres aren't shared, so "Your listening" shows which artists fill your top songs instead.
- The queue can be added to, but not reordered or cleared.
- If a browser can't play Spotify (no DRM), Needledrop remote-controls the Spotify app on your phone or computer instead.

## Development

```sh
npm test         # unit tests (vitest)
npm run build    # production build into dist/ (served from /needledrop/)
```

Built with React, Vite, three.js / react-three-fiber, GSAP, anime.js, ECharts and zustand.
Song data, cover art and playback come from Spotify.
