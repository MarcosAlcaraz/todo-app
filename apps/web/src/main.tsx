// Global styles first, so feature CSS (imported by components) wins ties: @ds/ui, then the current
// identity (@todo/shared + styles.css), then the bridge that maps one onto the other.
import '@ds/ui/styles.css';
import '@todo/shared/styles.css';
import './styles.css';
import './ds-bridge.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { registerSW } from 'virtual:pwa-register';
import './i18n';
import '@fontsource-variable/inter';
import { initAppearance } from './AppearanceSelector';

// Production build only: the Service Worker does not exist under `vite dev`.
if (import.meta.env.PROD) registerSW({ immediate: true });

initAppearance();

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing #root element');
}

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
