import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {FpsReadout} from './components/FpsReadout';
import './index.css';
import {initializeInstallPromptCapture} from './pwa/install';

initializeInstallPromptCapture();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.error('[Borderline] Service worker registration failed:', error);
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <FpsReadout />
  </>
);
