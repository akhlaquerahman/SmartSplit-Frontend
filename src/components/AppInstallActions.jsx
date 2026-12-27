import React from 'react';
import { Smartphone, Monitor, Download, CheckCircle2, X, Globe } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const DesktopInstallGuideModal = ({ isOpen, onClose, isInstalled }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl text-slate-900 dark:text-white"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Monitor size={22} />
            </div>
            <div>
              <h3 className="text-base font-black">Install SmartSplit Desktop App</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Windows, macOS &amp; Linux Standalone App</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {isInstalled ? (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2.5">
            <CheckCircle2 size={18} className="shrink-0" />
            <span>SmartSplit is already installed and running as a standalone Desktop App.</span>
          </div>
        ) : (
          <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
            <p className="leading-relaxed">
              Your browser can install SmartSplit directly onto your Desktop / Start Menu so it launches in its own dedicated app window:
            </p>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-start gap-2">
                <Globe size={15} className="text-blue-600 shrink-0 mt-0.5" />
                <p>
                  <strong>Chrome / Edge (Recommended):</strong> Click the <strong>Install / Open in app</strong> icon on the right side of the browser address bar, or open browser menu (<strong>⋮</strong>) → <strong>Cast, save, and share</strong> → <strong>Install SmartSplit...</strong>
                </p>
              </div>
              <div className="flex items-start gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                <Download size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                <p>
                  Once installed, a <strong>SmartSplit</strong> icon appears directly on your Desktop and opens as a standalone desktop app.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

const AppInstallActions = () => {
  const { isInstalled, canNativeInstall, installing, showInstallGuide, setShowInstallGuide, installDesktopApp } = usePWAInstall();

  return (
    <>
      <div className="flex items-center gap-1 sm:gap-1.5">
        {/* Android APK Direct Download */}
        <a
          href="/SmartSplit.apk"
          download="SmartSplit.apk"
          title="Download SmartSplit Android App (APK)"
          className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] sm:text-xs font-bold transition-all active:scale-95 shrink-0 whitespace-nowrap"
        >
          <Smartphone size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>APK</span>
          <Download size={11} className="hidden md:inline shrink-0 opacity-80" />
        </a>

        {/* Desktop / Laptop App 1-Click Installer (Hidden on Mobile View, Visible on Laptop/Desktop md+) */}
        {!isInstalled ? (
          <button
            type="button"
            onClick={installDesktopApp}
            disabled={installing}
            title={canNativeInstall ? 'Install SmartSplit Desktop App on Windows/Mac' : 'Install SmartSplit as Desktop App'}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 text-xs font-bold transition-all active:scale-95 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Monitor size={14} className="shrink-0 text-blue-600 dark:text-blue-400" />
            <span>{installing ? 'Installing...' : 'Desktop App'}</span>
          </button>
        ) : (
          <span
            title="Running as installed Desktop App"
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-bold shrink-0 whitespace-nowrap"
          >
            <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
            <span>App Ready</span>
          </span>
        )}
      </div>

      <DesktopInstallGuideModal
        isOpen={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
        isInstalled={isInstalled}
      />
    </>
  );
};

export default AppInstallActions;
