import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { useStore } from './store.js';
import { demoLibrary } from './demo.js';

if (import.meta.env.DEV) Object.assign(window, { __store: useStore, __demoLibrary: demoLibrary });

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
