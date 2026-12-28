import React from 'react';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';

const WelcomeBanner = ({ user, stats }) => {
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 4 && hour < 12) return 'Good Morning';
    if (hour >= 12 && hour < 17) return 'Good Afternoon';
    if (hour >= 17 && hour < 22) return 'Good Evening';
    return 'Good Night';
  };

  return (
    <div className="flex items-center justify-between gap-3 sm:gap-6 mb-5 sm:mb-7">
      <div className="min-w-0">
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {/* Mobile: crisp two-line greeting so long names never truncate */}
          <div className="sm:hidden leading-tight">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {getGreeting()}
            </p>
            <h1 className="text-[22px] font-black tracking-tight text-slate-900 dark:text-white leading-tight break-words">
              {user?.name?.split(' ')[0] || 'User'} <span className="inline-block">👋</span>
            </h1>
          </div>

          {/* Tablet / Desktop: single-line greeting */}
          <h1 className="hidden sm:block text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
            {getGreeting()}, {user?.name?.split(' ')[0] || 'User'} <span className="inline-block">👋</span>
          </h1>
        </motion.div>
      </div>

      <motion.button
        type="button"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.12 }}
        onClick={stats.onCreateGroup}
        className="shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-2.5 h-10 sm:h-12 px-3.5 sm:px-5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-700 hover:to-indigo-700 text-white shadow-md shadow-primary-600/20 hover:shadow-lg hover:shadow-primary-600/25 active:scale-[0.97] transition-all cursor-pointer group"
      >
        <Plus size={16} strokeWidth={2.75} className="sm:w-[18px] sm:h-[18px] group-hover:rotate-90 transition-transform duration-200" />
        <span className="text-xs sm:text-sm font-extrabold tracking-wide whitespace-nowrap">
          <span className="sm:hidden">New Group</span>
          <span className="hidden sm:inline">Create Group</span>
        </span>
      </motion.button>
    </div>
  );
};

export default WelcomeBanner;
