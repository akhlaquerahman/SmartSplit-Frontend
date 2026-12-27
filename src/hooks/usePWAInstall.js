import { useState, useEffect, useCallback } from 'react';

const checkStandalone = () => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
};

export const usePWAInstall = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__smartSplitInstallPrompt || null : null
  );
  const [isInstalled, setIsInstalled] = useState(checkStandalone);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const syncPrompt = () => {
      setDeferredPrompt(window.__smartSplitInstallPrompt || null);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setShowInstallGuide(false);
    };
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const onMediaChange = (e) => setIsInstalled(e.matches);

    window.addEventListener('smartsplit_pwa_install_ready', syncPrompt);
    window.addEventListener('smartsplit_pwa_installed', onInstalled);
    mediaQuery.addEventListener?.('change', onMediaChange);

    return () => {
      window.removeEventListener('smartsplit_pwa_install_ready', syncPrompt);
      window.removeEventListener('smartsplit_pwa_installed', onInstalled);
      mediaQuery.removeEventListener?.('change', onMediaChange);
    };
  }, []);

  const installDesktopApp = useCallback(async () => {
    const promptEvent = deferredPrompt || window.__smartSplitInstallPrompt;
    if (!promptEvent) {
      setShowInstallGuide(true);
      return { triggered: false };
    }

    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choiceResult = await promptEvent.userChoice;
      window.__smartSplitInstallPrompt = null;
      setDeferredPrompt(null);
      if (choiceResult?.outcome === 'accepted') {
        setIsInstalled(true);
        return { triggered: true, accepted: true };
      }
      return { triggered: true, accepted: false };
    } catch (err) {
      console.warn('PWA install prompt fallback:', err?.message);
      setShowInstallGuide(true);
      return { triggered: false };
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt]);

  return {
    isInstalled,
    canNativeInstall: Boolean(deferredPrompt),
    installing,
    showInstallGuide,
    setShowInstallGuide,
    installDesktopApp
  };
};
