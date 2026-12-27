import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import './index.css'
import App from './App.jsx'

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const savedTheme = localStorage.getItem('theme') || 'light';
if (savedTheme === 'dark') {
  document.documentElement.classList.add('dark');
  document.body.classList.add('dark');
} else {
  document.documentElement.classList.remove('dark');
  document.body.classList.remove('dark');
}

if (!clientId) {
  throw new Error('Missing VITE_GOOGLE_CLIENT_ID. Set this in your Netlify/Vercel environment variables.');
}

// Capture PWA install prompt early before React mounts
window.__smartSplitInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__smartSplitInstallPrompt = e;
  window.dispatchEvent(new CustomEvent('smartsplit_pwa_install_ready'));
});

window.addEventListener('appinstalled', () => {
  window.__smartSplitInstallPrompt = null;
  window.dispatchEvent(new CustomEvent('smartsplit_pwa_installed'));
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Service worker registration skipped:', err?.message);
    });
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={clientId}>
      <App />
    </GoogleOAuthProvider>
  </StrictMode>,
)
