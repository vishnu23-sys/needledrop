import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from /needledrop/; local dev runs at the root.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/needledrop/' : '/',
  plugins: [react()],
  test: { environment: 'node' },
}));
