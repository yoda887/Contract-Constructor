import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AuthProvider} from './contexts/AuthContext';
import {ErrorBoundary} from './components/common/ErrorBoundary';
import './index.css';

// After a new deploy, an open tab may request code chunks that no longer exist on the server
// (lazily loaded modals, DOCX export). Reload once to pick up the new version.
const CHUNK_RELOAD_KEY = 'contract-constructor:chunkReloadAt';
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - last < 60_000) return; // already reloaded recently — let the error surface
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // sessionStorage unavailable — still try a single reload
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
