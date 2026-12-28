import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { PreferencesProvider } from './lib/preferences.tsx';
import App from './App.tsx';
import './index.css';

if (import.meta.env.PROD) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <PreferencesProvider>
    <App />
  </PreferencesProvider>,
);
