import React, { useState, useEffect, useMemo } from 'react';
import {
  MessageSquare,
  MessagesSquare,
  Users,
  Search,
  RefreshCw,
  Download,
  Image as ImageIcon,
  FileText,
  Mic,
  Trash2,
  Shield,
  Clock,
  CheckCheck,
  Check,
  ChevronLeft,
  ArrowRight,
  Forward,
  Edit3,
  AlertTriangle,
  ExternalLink,
  X,
  Paperclip
} from 'lucide-react';
import api from '../../utils/api';
import { cn } from '../../utils/cn';

const formatBytes = (bytes) => {
  const num = Number(bytes || 0);
  if (!num) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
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

const AdminChats = () => {
  const [threads, setThreads] = useState([]);
  const [stats, setStats] = useState({
    totalThreads: 0,
    directThreads: 0,
    groupThreads: 0,
    totalMessages: 0,
    mediaMessages: 0,
    activeTodayMessages: 0
  });
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [threadTypeFilter, setThreadTypeFilter] = useState('all'); // 'all' | 'direct' | 'group'
  const [threadSearch, setThreadSearch] = useState('');

  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [activeThreadMeta, setActiveThreadMeta] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageSearch, setMessageSearch] = useState('');
  const [deletingMessageId, setDeletingMessageId] = useState(null);
  const [previewImageUrl, setPreviewImageUrl] = useState(null);
  const [error, setError] = useState('');

  const fetchThreads = async ({ preserveSelection = true } = {}) => {
    setLoadingThreads(true);
    setError('');
    try {
      const params = new URLSearchParams({
        type: threadTypeFilter,
        search: threadSearch.trim()
      });
      const res = await api.get(`/admin/chats?${params}`);
      const list = res.data?.threads || [];
      setThreads(list);
      if (res.data?.stats) {
        setStats(res.data.stats);
      }

      if (list.length > 0 && (!preserveSelection || !selectedThreadId)) {
        if (window.innerWidth >= 1024) {
          setSelectedThreadId(list[0].threadId);
        }
      } else if (preserveSelection && selectedThreadId && !list.some((t) => t.threadId === selectedThreadId)) {
        setSelectedThreadId(list.length > 0 && window.innerWidth >= 1024 ? list[0].threadId : null);
      }
    } catch (err) {
      console.error('Failed to fetch admin chat threads:', err);
      setError(err.response?.data?.message || 'Failed to load chat conversations.');
    } finally {
      setLoadingThreads(false);
    }
  };

  const fetchThreadMessages = async (threadId, { silent = false } = {}) => {
    if (!threadId) return;
    if (!silent) setLoadingMessages(true);
    try {
      const res = await api.get(`/admin/chats/${encodeURIComponent(threadId)}/messages`);
      setActiveThreadMeta(res.data?.thread || null);
      setMessages(res.data?.messages || []);
    } catch (err) {
      console.error('Failed to fetch thread messages:', err);
      setError(err.response?.data?.message || 'Failed to load messages for this conversation.');
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchThreads({ preserveSelection: true });
    }, 200);
    return () => clearTimeout(timer);
  }, [threadTypeFilter, threadSearch]);

  useEffect(() => {
    if (selectedThreadId) {
      setMessageSearch('');
      fetchThreadMessages(selectedThreadId);
    } else {
      setActiveThreadMeta(null);
      setMessages([]);
    }
  }, [selectedThreadId]);

  const filteredMessages = useMemo(() => {
    const q = messageSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        (m.message || '').toLowerCase().includes(q) ||
        (m.sender?.name || m.senderName || '').toLowerCase().includes(q) ||
        (m.recipient?.name || '').toLowerCase().includes(q) ||
        (m.fileName || '').toLowerCase().includes(q)
    );
  }, [messages, messageSearch]);

  const handleDeleteMessage = async (msgId) => {
    if (!window.confirm('Permanently remove this chat message from the database? This action is logged in Admin Activity Logs.')) {
      return;
    }
    setDeletingMessageId(msgId);
    try {
      await api.delete(`/admin/chats/messages/${msgId}`);
      setMessages((prev) => prev.filter((m) => m._id !== msgId));
      fetchThreads({ preserveSelection: true });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete message.');
    } finally {
      setDeletingMessageId(null);
    }
  };

  const handleExportTranscript = () => {
    if (filteredMessages.length === 0) {
      alert('No messages available to export.');
      return;
    }

    const threadLabel =
      activeThreadMeta?.type === 'group'
        ? activeThreadMeta?.group?.name || 'group_chat'
        : (activeThreadMeta?.participants || []).map((p) => p.name).join('_vs_') || 'direct_chat';

    const headers = [
      'Timestamp',
      'Thread Type',
      'Sender Name',
      'Sender Email',
      'Recipient / Group',
      'Message Type',
      'Message',
      'Media URL',
      'Edited',
      'Deleted For Everyone',
      'Read'
    ];

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = [headers.join(',')];
    for (const m of filteredMessages) {
      const targetName =
        activeThreadMeta?.type === 'group'
          ? activeThreadMeta?.group?.name || 'Group'
          : m.recipient?.name || '';
      rows.push(
        [
          escapeCsv(m.timestamp ? new Date(m.timestamp).toISOString() : ''),
          escapeCsv(activeThreadMeta?.type || ''),
          escapeCsv(m.sender?.name || m.senderName || ''),
          escapeCsv(m.sender?.email || ''),
          escapeCsv(targetName),
          escapeCsv(m.messageType || 'text'),
          escapeCsv(m.message || ''),
          escapeCsv(m.mediaUrl || ''),
          escapeCsv(m.isEdited ? 'Yes' : 'No'),
          escapeCsv(m.isDeletedForEveryone ? 'Yes' : 'No'),
          escapeCsv(m.isRead ? 'Yes' : 'No')
        ].join(',')
      );
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SmartSplit_ChatAudit_${threadLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderThreadTitle = (thread) => {
    if (thread.type === 'group') {
      return thread.group?.name || 'Group Chat';
    }
    const [p1, p2] = thread.participants || [];
    return `${p1?.name || 'User'} ↔ ${p2?.name || 'User'}`;
  };

  return (
    <div className="space-y-5 pb-16 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              User Chats &amp; Message Audit
            </h1>
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              <Shield size={10} /> Enterprise Governance
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Monitor all user-to-user direct conversations, group chat threads, media attachments, edit/delete flags, and export audit transcripts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              fetchThreads({ preserveSelection: true });
              if (selectedThreadId) fetchThreadMessages(selectedThreadId, { silent: true });
            }}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <RefreshCw size={14} className={loadingThreads ? 'animate-spin text-blue-600' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Conversations</span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <MessagesSquare size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{stats.totalThreads}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {stats.directThreads} Direct • {stats.groupThreads} Group
          </p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Messages</span>
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <MessageSquare size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{stats.totalMessages}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Stored across platform</p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Media &amp; Files</span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Paperclip size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{stats.mediaMessages}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Images, files &amp; voice</p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Messages Today</span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{stats.activeTodayMessages}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Activity since midnight</p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-4 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Split-Pane Master-Detail Enterprise Chat Viewer */}
      <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/70 shadow-sm overflow-hidden flex flex-col lg:flex-row h-[72vh] min-h-[540px]">
        {/* Left Sidebar: Thread Directory */}
        <div
          className={cn(
            'w-full lg:w-[360px] xl:w-[390px] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 h-full',
            selectedThreadId ? 'hidden lg:flex' : 'flex'
          )}
        >
          {/* Thread Filters & Search */}
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800/80 space-y-2.5 bg-slate-50/60 dark:bg-slate-900/40">
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
              {[
                { key: 'all', label: 'All Chats' },
                { key: 'direct', label: 'Direct (1-on-1)' },
                { key: 'group', label: 'Groups' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setThreadTypeFilter(tab.key)}
                  className={cn(
                    'flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer',
                    threadTypeFilter === tab.key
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
                placeholder="Search user, email, group or message..."
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-8 text-xs bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white outline-none focus:border-blue-500"
              />
              {threadSearch && (
                <button
                  type="button"
                  onClick={() => setThreadSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Thread List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {loadingThreads && threads.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 font-semibold">Loading chat threads...</div>
            ) : threads.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center justify-center text-slate-400">
                <MessageSquare size={32} className="opacity-25 mb-2" />
                <p className="text-xs font-bold uppercase tracking-wider">No Conversations Found</p>
                <p className="text-[11px] mt-1">No matching chat threads exist yet.</p>
              </div>
            ) : (
              threads.map((thread) => {
                const isSelected = selectedThreadId === thread.threadId;
                const [u1, u2] = thread.participants || [];
                return (
                  <button
                    key={thread.threadId}
                    type="button"
                    onClick={() => setSelectedThreadId(thread.threadId)}
                    className={cn(
                      'w-full text-left p-3.5 transition-colors flex items-start gap-3 cursor-pointer',
                      isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-500/10 border-l-4 border-l-blue-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    )}
                  >
                    {/* Avatars */}
                    {thread.type === 'direct' ? (
                      <div className="flex -space-x-2.5 shrink-0 pt-0.5">
                        <img
                          src={u1?.avatar || avatarFallback(u1?.name)}
                          alt={u1?.name}
                          className="w-8 h-8 rounded-full object-cover border-2 border-white dark:border-[#16181d]"
                        />
                        <img
                          src={u2?.avatar || avatarFallback(u2?.name)}
                          alt={u2?.name}
                          className="w-8 h-8 rounded-full object-cover border-2 border-white dark:border-[#16181d]"
                        />
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Users size={18} />
                      </div>
                    )}

                    {/* Thread Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {renderThreadTitle(thread)}
                        </p>
                        <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                          {formatShortTime(thread.lastTimestamp)}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {thread.lastSenderName?.split(' ')[0]}:
                        </span>{' '}
                        {thread.lastIsDeletedForEveryone ? (
                          <span className="italic text-rose-500">[Deleted] {thread.lastMessage}</span>
                        ) : (
                          thread.lastMessage
                        )}
                      </p>

                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <span
                          className={cn(
                            'text-[9px] font-black uppercase px-1.5 py-0.5 rounded',
                            thread.type === 'direct'
                              ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                          )}
                        >
                          {thread.type === 'direct' ? 'Direct' : 'Group'}
                        </span>
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {thread.messageCount} msgs
                        </span>
                        {thread.mediaCount > 0 && (
                          <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 px-1.5 py-0.5 rounded">
                            {thread.mediaCount} media
                          </span>
                        )}
                        {thread.deletedCount > 0 && (
                          <span className="text-[9px] font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300 px-1.5 py-0.5 rounded">
                            {thread.deletedCount} deleted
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

        {/* Right Panel: Conversation Transcript Inspector */}
        <div
          className={cn(
            'flex-1 flex flex-col min-w-0 h-full bg-slate-50/40 dark:bg-[#0f1116]',
            selectedThreadId ? 'flex' : 'hidden lg:flex'
          )}
        >
          {!selectedThreadId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-3 shadow-xs">
                <MessageSquare size={28} className="text-blue-600" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-white">
                Select a Conversation to Audit
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                Choose any user-to-user direct chat or group chat from the left directory to inspect all messages, media, edit history flags, and export CSV logs.
              </p>
            </div>
          ) : (
            <>
              {/* Inspector Header */}
              <div className="p-3.5 sm:px-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#16181d] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedThreadId(null)}
                    className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    title="Back to Conversations"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  {activeThreadMeta?.type === 'direct' ? (
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {activeThreadMeta.participants?.[0]?.name || 'User'}
                        </span>
                        <ArrowRight size={13} className="text-slate-400 shrink-0" />
                        <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {activeThreadMeta.participants?.[1]?.name || 'User'}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                          {filteredMessages.length} msgs
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {activeThreadMeta.participants?.map((p) => p.email || p.name).join(' • ')}
                      </p>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {activeThreadMeta?.group?.name || 'Group Chat'}
                        </h3>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                          Group • {filteredMessages.length} msgs
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {activeThreadMeta?.group?.members?.length || 0} members • {activeThreadMeta?.group?.category || 'General'}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-52">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Filter messages..."
                      value={messageSearch}
                      onChange={(e) => setMessageSearch(e.target.value)}
                      className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportTranscript}
                    className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
                    title="Export conversation transcript as CSV"
                  >
                    <Download size={13} />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              {/* Message Audit Stream */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3">
                {loadingMessages ? (
                  <div className="py-16 text-center text-xs text-slate-400 font-semibold">
                    Loading conversation transcript...
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-400 font-semibold">
                    No messages found in this conversation.
                  </div>
                ) : (
                  filteredMessages.map((msg) => {
                    const senderName = msg.sender?.name || msg.senderName || 'User';
                    const senderEmail = msg.sender?.email || '';
                    const recipientName = msg.recipient?.name || '';
                    const isFirstParticipant =
                      activeThreadMeta?.type === 'direct' &&
                      (msg.senderId?.toString() || '') === (activeThreadMeta.participants?.[0]?._id?.toString() || '');

                    return (
                      <div
                        key={msg._id}
                        className={cn(
                          'rounded-2xl border p-3 sm:p-3.5 bg-white dark:bg-[#16181d] shadow-2xs transition-all',
                          msg.isDeletedForEveryone
                            ? 'border-rose-200/80 dark:border-rose-900/50 bg-rose-50/30 dark:bg-rose-950/10'
                            : isFirstParticipant
                            ? 'border-blue-200/70 dark:border-blue-900/40'
                            : 'border-slate-200/90 dark:border-slate-800/80'
                        )}
                      >
                        {/* Sender Meta Row */}
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={msg.sender?.avatar || avatarFallback(senderName)}
                              alt={senderName}
                              className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                  {senderName}
                                </span>
                                {recipientName && (
                                  <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                                    <ArrowRight size={10} /> {recipientName}
                                  </span>
                                )}
                                {msg.isForwarded && (
                                  <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    <Forward size={9} /> Forwarded
                                  </span>
                                )}
                                {msg.isEdited && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                                    title={msg.editedAt ? `Edited on ${formatDateTime(msg.editedAt)}` : 'Edited'}
                                  >
                                    <Edit3 size={9} /> Edited
                                  </span>
                                )}
                                {msg.isDeletedForEveryone && (
                                  <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                                    <AlertTriangle size={9} /> Deleted by User
                                  </span>
                                )}
                              </div>
                              {senderEmail && (
                                <p className="text-[10px] text-slate-400 truncate">{senderEmail}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
                              {formatDateTime(msg.timestamp)}
                            </span>
                            {activeThreadMeta?.type === 'direct' && (
                              <span title={msg.isRead ? 'Read' : 'Delivered / Unread'}>
                                {msg.isRead ? (
                                  <CheckCheck size={13} className="text-blue-500" />
                                ) : (
                                  <Check size={13} className="text-slate-400" />
                                )}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={deletingMessageId === msg._id}
                              onClick={() => handleDeleteMessage(msg._id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
                              title="Permanently delete message (Admin moderation)"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {/* Message Body */}
                        <div className="pl-9 space-y-2">
                          {msg.message && (
                            <p className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                              {msg.message}
                            </p>
                          )}

                          {/* Media Attachments */}
                          {msg.mediaUrl && (
                            <div className="mt-1.5">
                              {msg.messageType === 'image' ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewImageUrl(msg.mediaUrl)}
                                  className="group relative inline-block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                                >
                                  <img
                                    src={msg.mediaUrl}
                                    alt={msg.fileName || 'Chat attachment'}
                                    className="max-h-48 w-auto object-cover"
                                  />
                                  <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold flex items-center gap-1">
                                    <ImageIcon size={10} /> View
                                  </span>
                                </button>
                              ) : msg.messageType === 'voice' ? (
                                <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 p-2 rounded-xl border border-slate-200 dark:border-slate-800 max-w-xs">
                                  <Mic size={14} className="text-blue-600 shrink-0" />
                                  <audio controls src={msg.mediaUrl} className="h-8 w-full" />
                                </div>
                              ) : (
                                <a
                                  href={msg.mediaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                                >
                                  <FileText size={14} className="text-blue-600 shrink-0" />
                                  <span className="truncate max-w-[200px]">{msg.fileName || 'Attachment'}</span>
                                  {msg.fileSize ? (
                                    <span className="text-[10px] text-slate-400">{formatBytes(msg.fileSize)}</span>
                                  ) : null}
                                  <ExternalLink size={12} className="text-slate-400 shrink-0" />
                                </a>
                              )}
                            </div>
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

      {/* Image Lightbox */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute -top-3 -right-3 p-2 rounded-full bg-white text-slate-900 shadow-lg cursor-pointer hover:bg-slate-100"
            >
              <X size={18} />
            </button>
            <img
              src={previewImageUrl}
              alt="Chat attachment preview"
              className="max-h-[85vh] w-auto rounded-2xl shadow-2xl border border-white/10"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminChats;
