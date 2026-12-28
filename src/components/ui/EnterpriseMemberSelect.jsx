import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '../../utils/cn';

const AVATAR_BG = [
  'bg-blue-600 text-white',
  'bg-emerald-600 text-white',
  'bg-indigo-600 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white',
  'bg-cyan-600 text-white'
];

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

const EnterpriseMemberSelect = ({
  options = [],
  value,
  onChange,
  placeholder = 'Select member',
  currentUserId = '',
  balancesMap = {}
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const selectedOption = options.find((opt) => opt.id === value) || null;

  const renderBalanceChip = (memberId) => {
    const bal = balancesMap[memberId];
    if (bal === undefined || bal === null) return null;
    if (bal > 0.01) {
      return (
        <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0 whitespace-nowrap">
          +₹{bal.toFixed(0)}
        </span>
      );
    }
    if (bal < -0.01) {
      return (
        <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0 whitespace-nowrap">
          -₹{Math.abs(bal).toFixed(0)}
        </span>
      );
    }
    return (
      <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0 whitespace-nowrap">
        Settled
      </span>
    );
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all bg-slate-50 dark:bg-[#0f1115] min-h-[44px]',
          isOpen
            ? 'border-primary-500 ring-2 ring-primary-500/15'
            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
        )}
      >
        {selectedOption ? (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {selectedOption.avatar ? (
              <img
                src={selectedOption.avatar}
                alt={selectedOption.name}
                className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <span className="w-6 h-6 rounded-full bg-primary-600 text-white text-[9.5px] font-black flex items-center justify-center shrink-0">
                {getInitials(selectedOption.name)}
              </span>
            )}
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {selectedOption.name}
            </span>
            {currentUserId && selectedOption.id === currentUserId && (
              <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 shrink-0">
                You
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs sm:text-sm text-slate-400 truncate">{placeholder}</span>
        )}

        <ChevronDown
          size={16}
          className={cn(
            'text-slate-400 shrink-0 transition-transform duration-150',
            isOpen && 'rotate-180 text-primary-500'
          )}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.12 }}
            className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-[#1a1d24] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-1.5 max-h-56 overflow-y-auto thin-scrollbar"
          >
            {options.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-slate-400 text-center">No members available</div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange(opt.id);
                      setIsOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors min-w-0',
                      isSelected
                        ? 'bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {opt.avatar ? (
                        <img
                          src={opt.avatar}
                          alt={opt.name}
                          className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <span
                          className={cn(
                            'w-6 h-6 rounded-full text-[9.5px] font-black flex items-center justify-center shrink-0',
                            AVATAR_BG[idx % AVATAR_BG.length]
                          )}
                        >
                          {getInitials(opt.name)}
                        </span>
                      )}
                      <span className="text-xs font-bold truncate">{opt.name}</span>
                      {currentUserId && opt.id === currentUserId && (
                        <span className="text-[8.5px] font-black uppercase px-1 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                          You
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {renderBalanceChip(opt.id)}
                      {isSelected && <Check size={14} className="text-primary-600 dark:text-primary-400 shrink-0" strokeWidth={3} />}
                    </div>
                  </button>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default EnterpriseMemberSelect;
