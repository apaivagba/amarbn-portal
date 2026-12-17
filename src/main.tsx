import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AuthProvider } from './lib/auth';
import { registrarVisita } from './lib/visitas';
import './index.css';

// Tracking anônimo de visitas (sem dados pessoais), uma vez por
// carregamento e fora do React para o StrictMode não duplicar.
registrarVisita();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* PWA opcional: o app funciona mesmo sem o service worker. */
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>,
);
