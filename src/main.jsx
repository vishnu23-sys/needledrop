import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Cursor from './components/Cursor.jsx';
import './styles.css';
import { useStore } from './store.js';
import { demoLibrary } from './demo.js';

if (import.meta.env.DEV) {
  Object.assign(window, { __store: useStore, __demoLibrary: demoLibrary });
  import('./components/MiniPlayer.jsx').then((m) => { window.__mountMini = m.mountIn; }); // test the mini player in a frame
}

createRoot(document.getElementById('root')).render(<StrictMode><App /><Cursor /></StrictMode>);
