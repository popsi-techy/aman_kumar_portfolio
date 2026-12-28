import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { intro, person } from './src/content';

const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export default defineConfig({
  plugins: [
    react(),
    // The page title and description come from src/content.ts, like everything else.
    { name: 'page-details', transformIndexHtml: (html) => html.replaceAll('%NAME%', safe(person.name)).replaceAll('%ABOUT%', safe(intro.about)).replaceAll('%EMAIL%', safe(person.email)) },
  ],
  // three.js is large, but it loads on its own after the page.
  build: { chunkSizeWarningLimit: 800 },
});
