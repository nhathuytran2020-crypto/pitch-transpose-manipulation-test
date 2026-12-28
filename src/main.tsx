import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { Buffer } from 'buffer';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

import { PlayerProvider } from './lib/PlayerContext';
import { ThemeProvider } from './lib/ThemeContext';

// Polyfill Buffer for browser
if (typeof window !== 'undefined') {
  (window as any).Buffer = Buffer;
}

// Register Service Worker with vite-plugin-pwa
const updateSW = registerSW({
  onNeedRefresh() {
    console.log('New content available, click on reload button to update.');
  },
  onOfflineReady() {
    console.log('App ready to work offline');
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlayerProvider>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </PlayerProvider>
  </StrictMode>,
);
