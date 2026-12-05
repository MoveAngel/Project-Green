import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Self-hosted fonts (§3.2, §16-Q4): Newsreader variable (opsz + wght) and IBM Plex Sans 400/500/600.
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import plex400 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url';
import plex500 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2?url';

import './styles/tokens.css';
import './styles/globals.css';
import { App } from './App';

// Preload the two Plex files every screen needs (§3.2). Same hashed URLs as the @font-face rules.
for (const href of [plex400, plex500]) {
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'font';
  link.type = 'font/woff2';
  link.crossOrigin = 'anonymous';
  link.href = href;
  document.head.appendChild(link);
}

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
