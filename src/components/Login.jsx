import { useStore } from '../store.js';
import { login } from '../spotify/auth.js';

export default function Login() {
  const error = useStore((s) => s.authError);
  return (
    <main className="login">
      <div className="login-record" aria-hidden="true"><span /></div>
      <p className="eyebrow">A record room for your Spotify</p>
      <h1 className="glow">Needledrop</h1>
      <p className="lede">Your playlists become crates. Your songs become records. Drop the needle.</p>
      <button className="cta" onClick={login}>Log in with Spotify</button>
      {error && <p className="error">{error}</p>}
      <p className="fine">Needs Spotify Premium. Only accounts added to this app can log in.</p>
    </main>
  );
}
