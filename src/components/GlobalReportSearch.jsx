import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  Loader2,
  ArrowRight,
  FileSearch,
  AlertCircle,
  ShieldAlert,
  FileText,
  Mail,
  MessageCircle,
  Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../utils/api';

/**
 * Global Report Search by 4-6 digit Report ID (works for both group members & non-members).
 * - Desktop: compact inline search bar in header with persistent enterprise error popover.
 * - Mobile: search icon button that opens a crisp centered search modal.
 */
const GlobalReportSearch = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null); // { title, message, code }
  const [shakeKey, setShakeKey] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  const desktopContainerRef = useRef(null);
  const desktopInputRef = useRef(null);
  const mobileInputRef = useRef(null);

  const clearError = () => {
    if (errorState) setErrorState(null);
  };

  const triggerError = (title, message, code = '') => {
    setErrorState({ title, message, code });
    setShakeKey((k) => k + 1);
  };

  // Close desktop error popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (desktopContainerRef.current && !desktopContainerRef.current.contains(e.target)) {
        setErrorState(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Keyboard shortcut: Ctrl+K / Cmd+K focuses global report search, Esc dismisses
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setMobileOpen(true);
        } else {
          desktopInputRef.current?.focus();
          desktopInputRef.current?.select();
        }
      }
      if (e.key === 'Escape') {
        if (mobileOpen) setMobileOpen(false);
        setErrorState(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (mobileOpen) {
      setTimeout(() => mobileInputRef.current?.focus(), 60);
    }
  }, [mobileOpen]);

  const cleanCode = (val) => String(val || '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase();

  const handleSearch = async (e) => {
    e?.preventDefault?.();
    if (loading) return;

    const code = cleanCode(query);
    if (!code) {
      triggerError('Report ID Required', 'Please enter a valid 6-digit Report ID to search.');
      return;
    }
    if (code.length < 4) {
      triggerError(
        'Invalid Report ID',
        `Report ID "${code}" is too short. Please enter a 4 to 6 digit Report ID.`,
        code
      );
      return;
    }

    setLoading(true);
    setErrorState(null);
    try {
      const res = await api.get(`/groups/search-report/${encodeURIComponent(code)}`);
      const data = res.data || {};

      if (data.reportType === 'temp') {
        if (!data.trip) {
          triggerError(
            'Report Not Found',
            `No report matches ID "${code}". Please double-check the number and try again.`,
            code
          );
          return;
        }
        if (data.isOwner || data.isMember) {
          navigate(`/temp-settlement?tripId=${encodeURIComponent(data.trip._id || data.trip.id || '')}`);
        } else {
          navigate(`/report/${encodeURIComponent(data.reportId || code)}`);
        }
      } else {
        if (!data.group) {
          triggerError(
            'Report Not Found',
            `No report matches ID "${code}". Please double-check the number and try again.`,
            code
          );
          return;
        }
        if (data.isMember && data.group?._id) {
          navigate(`/group/${data.group._id}`);
        } else {
          navigate(`/report/${encodeURIComponent(data.reportId || code)}`);
        }
      }
      setQuery('');
      setErrorState(null);
      setMobileOpen(false);
      desktopInputRef.current?.blur();
    } catch (err) {
      const status = err.response?.status;
      const serverMsg =
        typeof err.response?.data?.message === 'string' ? err.response.data.message : '';

      if (status === 404) {
        triggerError(
          'Report Not Found',
          serverMsg || `No report matches ID "${code}". Please verify the 6-digit Report ID and try again.`,
          code
        );
      } else if (status === 400) {
        triggerError(
          'Invalid Report ID',
          serverMsg || `"${code}" is not a valid Report ID format.`,
          code
        );
      } else if (status === 429) {
        triggerError(
          'Too Many Attempts',
          'Please wait a moment before searching again.'
        );
      } else if (!err.response) {
        triggerError(
          'Connection Error',
          'Unable to reach the server. Check your internet connection or try again.'
        );
      } else {
        triggerError(
          'Search Failed',
          serverMsg || `Could not look up Report ID "${code}". Please try again.`,
          code
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const hasError = Boolean(errorState);

  return (
    <>
      {/* Desktop Inline Global Search */}
      <div ref={desktopContainerRef} className="hidden md:block relative w-64 lg:w-80">
        <motion.form
          key={`desktop-form-${shakeKey}`}
          onSubmit={handleSearch}
          animate={hasError ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
          transition={{ duration: 0.35 }}
          className="relative flex items-center"
        >
          <Search
            size={15}
            className={`absolute left-3 pointer-events-none transition-colors ${
              hasError ? 'text-rose-500' : 'text-slate-400'
            }`}
          />
          <input
            ref={desktopInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              clearError();
            }}
            placeholder="Search Report ID (e.g. 482910)"
            aria-label="Global search by report ID"
            aria-invalid={hasError}
            className={`w-full h-9 pl-9 pr-16 text-xs font-semibold rounded-xl outline-none transition-all border ${
              hasError
                ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-400 dark:border-rose-500/80 ring-2 ring-rose-500/15 text-rose-900 dark:text-rose-100 placeholder:text-rose-400'
                : 'bg-slate-100/90 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 focus:bg-white dark:focus:bg-[#1a1a1a] border-slate-200 dark:border-white/10 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15 text-slate-800 dark:text-slate-100 placeholder:text-slate-400'
            }`}
          />

          <div className="absolute right-1.5 flex items-center gap-1">
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  clearError();
                  desktopInputRef.current?.focus();
                }}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                title="Clear search"
              >
                <X size={13} />
              </button>
            ) : (
              <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold text-slate-400 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded">
                Ctrl K
              </kbd>
            )}

            <button
              type="submit"
              disabled={loading || !query.trim()}
              className={`h-6 px-2 rounded-lg disabled:opacity-40 text-white text-[10px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                hasError
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-primary-600 hover:bg-primary-700'
              }`}
              title="Find Report"
            >
              {loading ? <Loader2 size={12} className="animate-spin" /> : <ArrowRight size={12} />}
            </button>
          </div>
        </motion.form>

        {/* Persistent Enterprise Error Popover (stays visible until dismissed / edited / outside click) */}
        <AnimatePresence>
          {errorState && (
            <motion.div
              role="alert"
              aria-live="assertive"
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="absolute left-0 right-0 top-full mt-2 z-[70] rounded-2xl bg-white dark:bg-[#1a1a1d] border border-rose-200 dark:border-rose-800/80 shadow-2xl shadow-rose-500/10 overflow-hidden"
            >
              <div className="h-1 w-full bg-gradient-to-r from-rose-500 via-red-500 to-orange-500" />
              <div className="p-3.5 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                  <ShieldAlert size={16} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-black text-rose-700 dark:text-rose-300 leading-tight">
                      {errorState.title}
                    </p>
                    <button
                      type="button"
                      onClick={() => setErrorState(null)}
                      aria-label="Dismiss error"
                      className="p-0.5 -mt-0.5 -mr-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-1 leading-snug break-words">
                    {errorState.message}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-semibold text-slate-400">
                      Tip: Find ID on group report header
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorState(null);
                        desktopInputRef.current?.focus();
                        desktopInputRef.current?.select();
                      }}
                      className="text-[10px] font-black text-primary-600 dark:text-primary-400 hover:underline cursor-pointer shrink-0"
                    >
                      Try again
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile Search Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setErrorState(null);
          setMobileOpen(true);
        }}
        className="md:hidden w-9 h-9 rounded-xl bg-slate-100/90 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-all active:scale-95 cursor-pointer"
        title="Search Report ID"
        aria-label="Search Report ID"
      >
        <Search size={17} strokeWidth={2.25} />
      </button>

      {/* Mobile Global Report Search Modal */}
      <AnimatePresence>
        {mobileOpen && (
          <div
            className="md:hidden fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-md flex items-start justify-center p-3.5 pt-20"
            onClick={() => setMobileOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-[#14161a] rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)] overflow-hidden"
            >
              {/* Top Accent Strip */}
              <div className={`h-1 w-full ${
                hasError
                  ? 'bg-gradient-to-r from-rose-500 via-red-500 to-orange-500'
                  : 'bg-gradient-to-r from-primary-600 via-indigo-600 to-blue-500'
              }`} />

              {/* Header */}
              <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary-600/25">
                    <FileSearch size={19} strokeWidth={2.25} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                      Find Report by ID
                    </h3>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Enter a group&apos;s unique 6-digit code
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="w-8 h-8 -mr-1 -mt-0.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors cursor-pointer shrink-0"
                  aria-label="Close search"
                >
                  <X size={16} />
                </button>
              </div>

              <motion.form
                key={`mobile-form-${shakeKey}`}
                animate={hasError ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
                transition={{ duration: 0.35 }}
                onSubmit={handleSearch}
                className="px-5 pb-5 pt-1 space-y-3.5"
              >
                {/* Enterprise ID Input with # Prefix */}
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                    Report ID
                  </label>
                  <div className="relative flex items-center">
                    <span
                      className={`absolute left-3.5 w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black transition-colors pointer-events-none ${
                        hasError
                          ? 'bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400'
                          : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      #
                    </span>
                    <input
                      ref={mobileInputRef}
                      type="text"
                      inputMode="text"
                      autoComplete="off"
                      value={query}
                      aria-invalid={hasError}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        clearError();
                      }}
                      placeholder="e.g. 482910"
                      className={`w-full h-12 pl-12 pr-10 rounded-2xl outline-none border transition-all ${
                        query
                          ? 'font-mono text-base font-black tracking-[0.14em] tabular-nums'
                          : 'font-sans text-sm font-medium tracking-normal'
                      } ${
                        hasError
                          ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-400 dark:border-rose-500 ring-4 ring-rose-500/10 text-rose-900 dark:text-rose-100 placeholder:text-rose-300'
                          : 'bg-slate-50 dark:bg-[#0d0f12] border-slate-200 dark:border-white/10 focus:bg-white dark:focus:bg-[#111318] focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10 text-slate-900 dark:text-white placeholder:text-slate-400'
                      }`}
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          clearError();
                          mobileInputRef.current?.focus();
                        }}
                        className="absolute right-3 w-6 h-6 rounded-full bg-slate-200/80 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-white/20 transition-colors cursor-pointer"
                        aria-label="Clear Report ID"
                      >
                        <X size={12} strokeWidth={2.5} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Error Alert Card */}
                <AnimatePresence>
                  {errorState && (
                    <motion.div
                      role="alert"
                      aria-live="assertive"
                      initial={{ opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-start gap-2.5"
                    >
                      <div className="w-7 h-7 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                        <AlertCircle size={15} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-rose-700 dark:text-rose-300 leading-tight">
                          {errorState.title}
                        </p>
                        <p className="text-[11px] font-medium text-rose-600/90 dark:text-rose-200/80 mt-0.5 leading-snug break-words">
                          {errorState.message}
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Primary Submit CTA */}
                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  className={`w-full h-11 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                    loading || !query.trim()
                      ? 'bg-slate-100 dark:bg-white/5 text-slate-400 dark:text-slate-500 border border-slate-200/80 dark:border-white/5 cursor-not-allowed'
                      : 'bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-700 hover:to-indigo-700 text-white shadow-lg shadow-primary-600/25'
                  }`}
                >
                  {loading ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Searching...</span>
                    </>
                  ) : (
                    <>
                      <span>Find Report</span>
                      <ArrowRight size={15} strokeWidth={2.5} />
                    </>
                  )}
                </button>

                {/* Subtle Capabilities Strip */}
                <div className="pt-3 border-t border-slate-100 dark:border-white/5 space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="flex items-center justify-center gap-1 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-100 dark:border-white/5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      <FileText size={11} className="text-primary-600 dark:text-primary-400 shrink-0" />
                      <span>PDF</span>
                    </div>
                    <div className="flex items-center justify-center gap-1 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-100 dark:border-white/5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      <MessageCircle size={11} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>WhatsApp</span>
                    </div>
                    <div className="flex items-center justify-center gap-1 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-100 dark:border-white/5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      <Mail size={11} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>Email</span>
                    </div>
                  </div>
                  <p className="flex items-center justify-center gap-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                    <Lock size={10} className="shrink-0" />
                    <span>View-only for guests • Full access for members</span>
                  </p>
                </div>
              </motion.form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default GlobalReportSearch;
