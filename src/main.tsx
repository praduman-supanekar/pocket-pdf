import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration may be unavailable in restricted preview frames.
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
