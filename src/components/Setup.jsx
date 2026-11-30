import { REDIRECT_URI } from '../spotify/auth.js';

export default function Setup() {
  return (
    <main className="setup">
      <h1>One step before the music</h1>
      <p>Needledrop needs your Spotify app’s Client ID.</p>
      <ol>
        <li>Create an app at <a href="https://developer.spotify.com/dashboard">developer.spotify.com/dashboard</a>.</li>
        <li>Add <code>{REDIRECT_URI}</code> as a Redirect URI and tick Web API and Web Playback SDK.</li>
        <li>Put <code>VITE_SPOTIFY_CLIENT_ID=your-client-id</code> in <code>.env.local</code> and restart the dev server.</li>
      </ol>
    </main>
  );
}
