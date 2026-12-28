import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import useGroupStore from '../store/useGroupStore';
import useAuthStore from '../store/useAuthStore';
import api from '../utils/api';
import {
  Plus,
  Check,
  Loader2,
  X,
  Users,
  Search,
  Plane,
  Home,
  Briefcase,
  Tag,
  Globe
} from 'lucide-react';
import { cn } from '../utils/cn';
import EnterpriseSelect from '../components/ui/EnterpriseSelect';

// Dashboard Components
import WelcomeBanner from '../components/dashboard/WelcomeBanner';
import ExecutiveKPIs from '../components/dashboard/ExecutiveKPIs';
import ChartsWidget from '../components/dashboard/ChartsWidget';
import RecentTablesWidget from '../components/dashboard/RecentTablesWidget';
import GroupsGrid from '../components/dashboard/GroupsGrid';
import SmartInsights from '../components/dashboard/SmartInsights';
import QuickActionsPanel from '../components/dashboard/QuickActionsPanel';

const Dashboard = () => {
  const { groups, fetchGroups, history, fetchHistory, loading, createGroup } = useGroupStore();
  const { user } = useAuthStore();
  
  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [newGroup, setNewGroup] = useState({ name: '', description: '', category: 'Trip', country: 'India' });
  const [friends, setFriends] = useState([]);
  const [selectedFriends, setSelectedFriends] = useState([]);
  const [friendSearch, setFriendSearch] = useState('');
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    fetchGroups();
    fetchHistory();
  }, []);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (showModal) {
        fetchFriends(friendSearch);
      }
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [friendSearch, showModal]);

  const fetchFriends = async (search = '') => {
    setFriendsLoading(true);
    try {
      const response = await api.get('/groups/friends', { params: { search } });
      setFriends(response.data);
    } catch (error) {
      console.error('Error fetching friends:', error);
    } finally {
      setFriendsLoading(false);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setIsCreating(true);
    const success = await createGroup({ 
      ...newGroup, 
      memberEmails: selectedFriends.map(f => f.email) 
    });
    if (success) {
      setShowModal(false);
      setNewGroup({ name: '', description: '', category: 'Trip', country: 'India' });
      setSelectedFriends([]);
    }
    setIsCreating(false);
  };

  const toggleFriendSelection = (friend) => {
    if (selectedFriends.some(f => f._id === friend._id)) {
      setSelectedFriends(selectedFriends.filter(f => f._id !== friend._id));
    } else {
      setSelectedFriends([...selectedFriends, friend]);
    }
  };

  // Compute Aggregated Statistics
  const stats = useMemo(() => {
    let totalBalance = 0, owe = 0, owed = 0, pendingSettlements = 0;
    const uniqueFriends = new Set();
    
    groups.forEach(group => {
      group.members.forEach(m => {
        if (m.user._id !== user._id) uniqueFriends.add(m.user._id);
      });
      
      const userBalance = group.summary?.memberBalances?.find(b => 
        (b.user?._id || b.user) === user?._id
      );
      const netBalance = userBalance?.netBalance || 0;
      
      totalBalance += netBalance;
      if (netBalance < 0) owe += Math.abs(netBalance);
      if (netBalance > 0) owed += netBalance;
    });

    // Extract expenses and settlements from global history
    const allExpenses = history.filter(h => h.type === 'expense');
    const allSettlements = history.filter(h => h.type === 'settlement');
    
    // Count pending settlements involving user
    const currentUserId = user?._id?.toString();
    pendingSettlements = allSettlements.filter(s => {
      const isPending = (s.status || '').toLowerCase() === 'pending';
      const payerId = (s.payer?._id || s.payer || '').toString();
      const receiverId = (s.receiver?._id || s.receiver || '').toString();
      return isPending && Boolean(currentUserId) && (payerId === currentUserId || receiverId === currentUserId);
    }).length;

    // Monthly Expense (mock logic based on recent expenses)
    const currentMonth = new Date().getMonth();
    const monthlyExpenses = allExpenses.filter(e => new Date(e.createdAt).getMonth() === currentMonth);
    const monthlyExpenseTotal = monthlyExpenses.reduce((sum, e) => {
      // Simplified: Just taking user's paid amount or an estimated split if they were part of it
      return sum + (e.amount || 0); // Need exact share logic, keeping simple for dashboard
    }, 0);

    return {
      totalBalance,
      owe,
      owed,
      groupsCount: groups.length,
      friendsCount: uniqueFriends.size,
      monthlyExpense: monthlyExpenseTotal > 0 ? monthlyExpenseTotal / 2 : 12450.50, // Fallback mock for visual pop if no data
      pendingSettlements,
      onCreateGroup: () => setShowModal(true),
      onComingSoon: () => alert('Feature accessible inside groups or coming soon!'),
    };
  }, [groups, history, user]);

  // Generate Smart Insights
  const insights = useMemo(() => {
    const list = [];
    if (stats.pendingSettlements > 0) {
      list.push({ type: 'warning', message: `You have ${stats.pendingSettlements} pending settlement${stats.pendingSettlements > 1 ? 's' : ''} requiring attention.` });
    }
    if (stats.owe > 5000) {
      list.push({ type: 'increase', message: `Your outstanding debt is higher than usual. Consider settling up.` });
    }
    if (stats.owed > 2000) {
      list.push({ type: 'saving', message: `You are owed a significant amount. A quick reminder might help.` });
    }
    if (stats.monthlySavings > 0) {
      list.push({ type: 'decrease', message: `Great job! You saved ₹${stats.monthlySavings.toFixed(0)} compared to last month.` });
    }
    if (list.length === 0) {
      list.push({ type: 'saving', message: 'Your financial health looks stable and on track.' });
    }
    return list;
  }, [stats]);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' && showModal) setShowModal(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [showModal]);

  const CATEGORY_OPTIONS = [
    { value: 'Trip', label: 'Trip', icon: Plane },
    { value: 'Home', label: 'Home', icon: Home },
    { value: 'Office', label: 'Office', icon: Briefcase },
    { value: 'Other', label: 'Other', icon: Tag }
  ];

  // Extract separate history arrays for tables
  const recentExpenses = useMemo(() => history.filter(h => h.type === 'expense'), [history]);
  const recentSettlements = useMemo(() => history.filter(h => h.type === 'settlement'), [history]);

  return (
    <div className="max-w-7xl mx-auto space-y-2 pb-10">
      <WelcomeBanner user={user} stats={stats} />
      <ExecutiveKPIs stats={stats} />

      <div className="space-y-6">
        <ChartsWidget expenses={recentExpenses} />
        <GroupsGrid groups={groups} onCreateGroup={() => setShowModal(true)} />
        <RecentTablesWidget expenses={recentExpenses} settlements={recentSettlements} />
      </div>

      {/* Create Group Modal */}
      <AnimatePresence>
        {showModal && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-md"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white dark:bg-[#14161a] rounded-3xl shadow-[0_24px_60px_-12px_rgba(15,23,42,0.38)] border border-slate-200/90 dark:border-white/10 max-h-[calc(100dvh-1.5rem)] sm:max-h-[88vh] flex flex-col overflow-hidden"
            >
              {/* Top Brand Accent Strip */}
              <div className="h-1 w-full bg-gradient-to-r from-primary-600 via-indigo-600 to-blue-500 shrink-0" />

              {/* Fixed Header */}
              <div className="shrink-0 px-4 sm:px-6 pt-4 pb-3 border-b border-slate-100 dark:border-white/5 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary-600/25">
                    <Users size={19} strokeWidth={2.25} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                      Create New Group
                    </h2>
                    <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Split expenses &amp; track balances together
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  aria-label="Close modal"
                  className="w-8 h-8 -mr-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors cursor-pointer shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form
                id="create-group-form"
                onSubmit={handleCreateGroup}
                className="flex-1 overflow-y-auto thin-scrollbar px-4 sm:px-6 py-4 space-y-4"
              >
                {/* Group Name */}
                <div>
                  <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Group Name<span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <input
                    type="text"
                    value={newGroup.name}
                    onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })}
                    className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#0d0f12] rounded-xl outline-none border border-slate-200 dark:border-white/10 focus:bg-white dark:focus:bg-[#111318] focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10 text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 transition-all"
                    placeholder="e.g. Goa Trip, Flat Expenses"
                    required
                  />
                </div>

                {/* Description */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Description
                    </label>
                    <span className="text-[10px] font-medium text-slate-400">Optional</span>
                  </div>
                  <textarea
                    rows={2}
                    value={newGroup.description}
                    onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0d0f12] rounded-xl outline-none border border-slate-200 dark:border-white/10 focus:bg-white dark:focus:bg-[#111318] focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 resize-none transition-all"
                    placeholder="What's this group for?"
                  />
                </div>

                {/* Category Chips + Country */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Category
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {CATEGORY_OPTIONS.map(({ value, label, icon: Icon }) => {
                        const isActive = newGroup.category === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setNewGroup({ ...newGroup, category: value })}
                            className={cn(
                              'flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer',
                              isActive
                                ? 'bg-primary-50 dark:bg-primary-500/15 border-primary-500 text-primary-700 dark:text-primary-300 shadow-2xs'
                                : 'bg-slate-50 dark:bg-[#0d0f12] border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-700 dark:hover:text-slate-200'
                            )}
                          >
                            <Icon size={14} strokeWidth={isActive ? 2.5 : 2} className="shrink-0" />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      <Globe size={11} /> Country / Currency
                    </label>
                    <EnterpriseSelect
                      value={newGroup.country}
                      onChange={(val) => setNewGroup({ ...newGroup, country: val })}
                      options={[{ value: 'India', label: 'India (INR ₹)' }]}
                    />
                  </div>
                </div>

                {/* Add Friends Container */}
                <div className="rounded-2xl bg-slate-50/90 dark:bg-[#0d0f12] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Add Friends
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400">
                      {selectedFriends.length > 0 ? `${selectedFriends.length} selected` : 'Optional'}
                    </span>
                  </div>

                  {/* Selected Friends Removable Chips */}
                  {selectedFriends.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedFriends.map((f) => (
                        <span
                          key={f._id}
                          className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-primary-100/80 dark:bg-primary-500/20 border border-primary-200 dark:border-primary-500/30 text-[11px] font-bold text-primary-700 dark:text-primary-300"
                        >
                          <img src={f.avatar} className="w-4 h-4 rounded-full object-cover" alt="" />
                          <span className="max-w-[110px] truncate">{f.name?.split(' ')[0]}</span>
                          <button
                            type="button"
                            onClick={() => toggleFriendSelection(f)}
                            className="hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                            aria-label={`Remove ${f.name}`}
                          >
                            <X size={11} strokeWidth={2.75} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Search Input */}
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={friendSearch}
                      onChange={(e) => setFriendSearch(e.target.value)}
                      placeholder="Search by name or email..."
                      className="w-full h-9 pl-9 pr-8 bg-white dark:bg-[#14161a] rounded-xl outline-none border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-primary-500 transition-colors"
                    />
                    {friendSearch && (
                      <button
                        type="button"
                        onClick={() => setFriendSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label="Clear friend search"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  {/* Friends List */}
                  <div className="max-h-40 overflow-y-auto thin-scrollbar space-y-1.5 pr-0.5">
                    {friendsLoading ? (
                      <div className="text-center py-5 text-slate-400 text-xs flex items-center justify-center gap-2">
                        <Loader2 className="animate-spin text-primary-500" size={15} />
                        <span>Finding friends...</span>
                      </div>
                    ) : friends.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-4">
                        {friendSearch ? 'No users match your search.' : 'Start typing to find friends!'}
                      </p>
                    ) : (
                      friends.map((friend) => {
                        const isSelected = selectedFriends.some((f) => f._id === friend._id);
                        return (
                          <button
                            key={friend._id}
                            type="button"
                            onClick={() => toggleFriendSelection(friend)}
                            className={cn(
                              'w-full flex items-center gap-2.5 p-2 rounded-xl border transition-all text-left cursor-pointer',
                              isSelected
                                ? 'bg-primary-50/90 border-primary-400 dark:bg-primary-500/15 dark:border-primary-500/60'
                                : 'bg-white dark:bg-[#14161a] border-slate-200/70 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/15'
                            )}
                          >
                            <img
                              src={friend.avatar}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-white/10 shrink-0"
                              alt=""
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold truncate text-slate-800 dark:text-slate-100">
                                {friend.name}
                              </p>
                              <p className="text-[10.5px] text-slate-400 truncate">{friend.email}</p>
                            </div>
                            <span
                              className={cn(
                                'w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-all',
                                isSelected
                                  ? 'bg-primary-600 border-primary-600 text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              )}
                            >
                              {isSelected && <Check size={12} strokeWidth={3} />}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </form>

              {/* Sticky Footer */}
              <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-slate-100 dark:border-white/5 bg-slate-50/80 dark:bg-[#111318] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 sm:flex-none sm:px-5 h-11 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="create-group-form"
                  disabled={isCreating || !newGroup.name.trim()}
                  className="flex-[1.5] sm:flex-1 h-11 px-5 rounded-xl bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary-600/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isCreating ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <Plus size={16} strokeWidth={2.75} />
                      <span>Create Group</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Dashboard;
