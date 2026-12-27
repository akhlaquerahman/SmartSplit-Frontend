import React, { useState, useEffect, useMemo } from 'react';
import {
  Bot,
  MessageSquare,
  MessagesSquare,
  Search,
  RefreshCw,
  Download,
  Trash2,
  Shield,
  Clock,
  ChevronLeft,
  Cpu,
  Sparkles,
  User as UserIcon,
  X,
  Activity
} from 'lucide-react';
import api from '../../../utils/api';
import { cn } from '../../../utils/cn';
import MarkdownRenderer from '../../../components/ai/MarkdownRenderer';

const stripMarkdownPreview = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/<[^>]+>/g, '')
    .replace(/[#*_`>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};

const formatDateTime = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const formatShortTime = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isSameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isSameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const avatarFallback = (name) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=2563eb&color=fff`;

const Conversations = () => {
  const [conversations, setConversations] = useState([]);
  const [stats, setStats] = useState({
    totalConversations: 0,
    activeConversations: 0,
    todayConversations: 0,
    totalMessages: 0,
    todayMessages: 0,
    totalTokens: 0,
    avgLatency: 0,
    resolvedRate: 0
  });
  const [loadingList, setLoadingList] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'Active' | 'Closed' | 'Handoff'
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [activeDetails, setActiveDetails] = useState(null); // { overview, messages }
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [messageSearch, setMessageSearch] = useState('');
  const [activeTab, setActiveTab] = useState('transcript'); // 'transcript' | 'telemetry'
  const [deletingSession, setDeletingSession] = useState(false);
  const [error, setError] = useState('');

  const fetchStats = async () => {
    try {
      const res = await api.get('/admin/ai/conversations/dashboard');
      if (res.data) setStats((prev) => ({ ...prev, ...res.data }));
    } catch (err) {
      console.error('Failed to fetch AI conversation stats:', err);
    }
  };

  const fetchConversations = async ({ preserveSelection = true } = {}) => {
    setLoadingList(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: 1,
        limit: 100,
        sortField: 'lastMessageAt',
        sortOrder: 'desc'
      });
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (searchTerm.trim()) params.append('search', searchTerm.trim());

      const res = await api.get(`/admin/ai/conversations?${params.toString()}`);
      const items = res.data?.items || [];
      setConversations(items);

      if (items.length > 0 && (!preserveSelection || !selectedId)) {
        if (window.innerWidth >= 1024) {
          setSelectedId(items[0]._id);
        }
      } else if (preserveSelection && selectedId && !items.some((c) => c._id === selectedId)) {
        setSelectedId(items.length > 0 && window.innerWidth >= 1024 ? items[0]._id : null);
      }
    } catch (err) {
      console.error('Failed to load AI conversations:', err);
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to load AI conversations.');
    } finally {
      setLoadingList(false);
    }
  };

  const fetchConversationDetails = async (convId, { silent = false } = {}) => {
    if (!convId) return;
    if (!silent) setLoadingDetails(true);
    try {
      const res = await api.get(`/admin/ai/conversations/${convId}`);
      setActiveDetails(res.data || null);
    } catch (err) {
      console.error('Failed to load AI conversation transcript:', err);
      setError(err.response?.data?.error || 'Failed to load conversation messages.');
    } finally {
      if (!silent) setLoadingDetails(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchConversations({ preserveSelection: true });
    }, 200);
    return () => clearTimeout(timer);
  }, [statusFilter, searchTerm]);

  useEffect(() => {
    if (selectedId) {
      setMessageSearch('');
      setActiveTab('transcript');
      fetchConversationDetails(selectedId);
    } else {
      setActiveDetails(null);
    }
  }, [selectedId]);

  const filteredMessages = useMemo(() => {
    const msgs = activeDetails?.messages || [];
    const q = messageSearch.trim().toLowerCase();
    if (!q) return msgs;
    return msgs.filter(
      (m) =>
        (m.content || '').toLowerCase().includes(q) ||
        (m.role || '').toLowerCase().includes(q)
    );
  }, [activeDetails, messageSearch]);

  const handleDeleteConversation = async () => {
    if (!selectedId) return;
    if (!window.confirm('Archive/delete this AI conversation session?')) return;
    setDeletingSession(true);
    try {
      await api.delete(`/admin/ai/conversations/${selectedId}`);
      setSelectedId(null);
      fetchStats();
      fetchConversations({ preserveSelection: false });
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete conversation.');
    } finally {
      setDeletingSession(false);
    }
  };

  const handleExportTranscript = () => {
    if (filteredMessages.length === 0) {
      alert('No AI messages available to export.');
      return;
    }

    const overview = activeDetails?.overview || {};
    const userName = overview.name || overview.username || 'User';
    const headers = ['Timestamp', 'Session ID', 'User', 'Email', 'Role', 'Tokens', 'Content'];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = [headers.join(',')];
    for (const m of filteredMessages) {
      rows.push(
        [
          escapeCsv(m.createdAt ? new Date(m.createdAt).toISOString() : ''),
          escapeCsv(selectedId),
          escapeCsv(userName),
          escapeCsv(overview.email || ''),
          escapeCsv(m.role || ''),
          escapeCsv(m.tokenCount || 0),
          escapeCsv(m.content || '')
        ].join(',')
      );
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SmartSplit_AIChat_${String(userName).replace(/[^a-zA-Z0-9_-]/g, '_')}_${String(selectedId).slice(-6)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const overview = activeDetails?.overview;

  return (
    <div className="space-y-5 pb-16 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              AI Chats &amp; Telemetry Audit
            </h1>
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              <Shield size={10} /> Enterprise AI Governance
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Inspect every user-to-AI assistant conversation, prompts, responses, token usage, latency, and export full audit transcripts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchStats();
            fetchConversations({ preserveSelection: true });
            if (selectedId) fetchConversationDetails(selectedId, { silent: true });
          }}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
        >
          <RefreshCw size={14} className={loadingList ? 'animate-spin text-blue-600' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">AI Sessions</span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <MessagesSquare size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{stats.totalConversations || conversations.length}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {stats.activeConversations || 0} Active • {stats.todayConversations || 0} Today
          </p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total AI Messages</span>
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <MessageSquare size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{stats.totalMessages || 0}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {stats.todayMessages || 0} messages today
          </p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tokens Processed</span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Cpu size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {(stats.totalTokens || 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Cumulative LLM token volume</p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Avg Latency</span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {Math.round(stats.avgLatency || 0)}ms
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {(stats.resolvedRate || 0).toFixed(1)}% closed/resolved
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-4 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Split-Pane Master-Detail Enterprise AI Chat Viewer */}
      <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 shadow-sm overflow-hidden flex flex-col lg:flex-row h-[72vh] min-h-[540px]">
        {/* Left Sidebar: AI Sessions Directory */}
        <div
          className={cn(
            'w-full lg:w-[360px] xl:w-[390px] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 h-full',
            selectedId ? 'hidden lg:flex' : 'flex'
          )}
        >
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800/80 space-y-2.5 bg-slate-50/60 dark:bg-slate-900/40">
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
              {[
                { key: 'all', label: 'All' },
                { key: 'Active', label: 'Active' },
                { key: 'Closed', label: 'Closed' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={cn(
                    'flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer',
                    statusFilter === tab.key
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search user, email, title or AI message..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-9 pl-9 pr-8 text-xs bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white outline-none focus:border-blue-500"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {loadingList && conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 font-semibold">Loading AI conversations...</div>
            ) : conversations.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center justify-center text-slate-400">
                <Bot size={32} className="opacity-25 mb-2" />
                <p className="text-xs font-bold uppercase tracking-wider">No AI Sessions Found</p>
                <p className="text-[11px] mt-1">No matching AI assistant chats exist yet.</p>
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = selectedId === conv._id;
                const displayName = conv.name || conv.username || 'User';
                return (
                  <button
                    key={conv._id}
                    type="button"
                    onClick={() => setSelectedId(conv._id)}
                    className={cn(
                      'w-full text-left p-3.5 transition-colors flex items-start gap-3 cursor-pointer',
                      isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-500/10 border-l-4 border-l-blue-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    )}
                  >
                    <div className="relative shrink-0">
                      <img
                        src={conv.avatar || avatarFallback(displayName)}
                        alt={displayName}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center border-2 border-white dark:border-[#16181d]">
                        <Bot size={9} />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {displayName}
                        </p>
                        <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                          {formatShortTime(conv.lastMessageAt || conv.createdAt)}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {conv.lastMessage ? (
                          <>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {conv.lastRole === 'assistant' ? 'AI:' : 'User:'}
                            </span>{' '}
                            {stripMarkdownPreview(conv.lastMessage)}
                          </>
                        ) : (
                          conv.title || 'New Conversation'
                        )}
                      </p>

                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <span
                          className={cn(
                            'text-[9px] font-black uppercase px-1.5 py-0.5 rounded',
                            conv.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          )}
                        >
                          {conv.status || 'Active'}
                        </span>
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {conv.messageCount || 0} msgs
                        </span>
                        {conv.totalTokens > 0 && (
                          <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300 px-1.5 py-0.5 rounded">
                            {conv.totalTokens} tok
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Panel: AI Chat Transcript & Telemetry */}
        <div
          className={cn(
            'flex-1 flex flex-col min-w-0 h-full bg-slate-50/40 dark:bg-[#0f1116]',
            selectedId ? 'flex' : 'hidden lg:flex'
          )}
        >
          {!selectedId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-3 shadow-xs">
                <Bot size={28} className="text-indigo-600" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-white">
                Select an AI Conversation to Inspect
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                Choose any user session from the left directory to view prompts, SmartSplit AI responses, token metrics, and export transcripts.
              </p>
            </div>
          ) : (
            <>
              {/* Inspector Header */}
              <div className="p-3.5 sm:px-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#16181d] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    title="Back to AI Conversations"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  <img
                    src={overview?.avatar || avatarFallback(overview?.name || overview?.username)}
                    alt={overview?.name || 'User'}
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {overview?.name || overview?.username || 'User'}
                      </span>
                      <span className="text-xs font-bold text-slate-400">↔ SmartSplit AI</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                        {filteredMessages.length} msgs
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {overview?.email || 'No email'} • Session #{String(selectedId).slice(-6).toUpperCase()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
                  <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setActiveTab('transcript')}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors',
                        activeTab === 'transcript'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500'
                      )}
                    >
                      Chats
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('telemetry')}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors',
                        activeTab === 'telemetry'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500'
                      )}
                    >
                      Telemetry
                    </button>
                  </div>

                  {activeTab === 'transcript' && (
                    <div className="relative flex-1 sm:w-44">
                      <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Filter messages..."
                        value={messageSearch}
                        onChange={(e) => setMessageSearch(e.target.value)}
                        className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white outline-none focus:border-blue-500"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleExportTranscript}
                    className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs"
                    title="Export AI conversation transcript as CSV"
                  >
                    <Download size={13} />
                    <span>CSV</span>
                  </button>

                  <button
                    type="button"
                    disabled={deletingSession}
                    onClick={handleDeleteConversation}
                    className="h-8 px-2.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                    title="Delete AI conversation session"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3">
                {loadingDetails ? (
                  <div className="py-16 text-center text-xs text-slate-400 font-semibold">
                    Loading AI conversation history...
                  </div>
                ) : activeTab === 'telemetry' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">User Identity</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                        {overview?.name || overview?.username || 'Unknown'}
                      </p>
                      <p className="text-xs text-slate-500">{overview?.email || 'No email'}</p>
                      {overview?.mobile && <p className="text-xs text-slate-500 mt-0.5">{overview.mobile}</p>}
                    </div>
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Session Metadata</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                        Status: <span className="text-emerald-600">{overview?.status || 'Active'}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Topic: {overview?.metadata?.topic || 'General'} • Source: {overview?.metadata?.source || 'AI'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Intent: <span className="font-mono">{overview?.metadata?.intent || 'GENERAL'}</span>
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Performance</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                        <Activity size={14} className="text-blue-600" />
                        Latency: {overview?.metadata?.latency ? `${Math.round(overview.metadata.latency)}ms` : 'N/A'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Confidence: {overview?.metadata?.confidence ? `${Math.round(overview.metadata.confidence * 100)}%` : 'N/A'}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Timestamps</p>
                      <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                        Created: {formatDateTime(overview?.createdAt)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Updated: {formatDateTime(overview?.updatedAt)}
                      </p>
                    </div>
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-400 font-semibold">
                    No messages recorded in this AI conversation yet.
                  </div>
                ) : (
                  filteredMessages.map((msg, idx) => {
                    const isUser = msg.role === 'user';
                    const isAssistant = msg.role === 'assistant';
                    return (
                      <div
                        key={msg._id || idx}
                        className={cn(
                          'rounded-2xl border p-3 sm:p-3.5 bg-white dark:bg-[#16181d] shadow-2xs',
                          isUser
                            ? 'border-blue-200/70 dark:border-blue-900/40'
                            : isAssistant
                            ? 'border-indigo-200/70 dark:border-indigo-900/40 bg-indigo-50/20 dark:bg-indigo-950/10'
                            : 'border-slate-200 dark:border-slate-800'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isUser ? (
                              <img
                                src={overview?.avatar || avatarFallback(overview?.name || overview?.username)}
                                alt={overview?.name || 'User'}
                                className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                {isAssistant ? <Sparkles size={13} /> : <UserIcon size={13} />}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                  {isUser ? (overview?.name || overview?.username || 'User') : isAssistant ? 'SmartSplit AI' : msg.role}
                                </span>
                                <span
                                  className={cn(
                                    'text-[9px] font-black uppercase px-1.5 py-0.5 rounded',
                                    isUser
                                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                      : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                                  )}
                                >
                                  {msg.role}
                                </span>
                                {msg.tokenCount > 0 && (
                                  <span className="text-[9px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                    {msg.tokenCount} tokens
                                  </span>
                                )}
                              </div>
                              {isUser && overview?.email && (
                                <p className="text-[10px] text-slate-400 truncate">{overview.email}</p>
                              )}
                            </div>
                          </div>

                          <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                            {formatDateTime(msg.createdAt)}
                          </span>
                        </div>

                        <div className="pl-9 min-w-0 overflow-hidden">
                          {isAssistant ? (
                            <MarkdownRenderer content={msg.content} />
                          ) : (
                            <p className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                              {msg.content}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Conversations;
