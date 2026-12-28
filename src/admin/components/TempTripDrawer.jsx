import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  FileSpreadsheet,
  Eye,
  Copy,
  Check,
  Trash2,
  Save,
  Plus,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Clock,
  Tag,
  Search,
  User as UserIcon,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import api from '../../utils/api';
import { cn } from '../../utils/cn';
import {
  calculateTempTripSummary,
  formatInr,
  formatExpenseDateTime,
  getTempTripReportId,
  buildWhatsAppSummaryText,
  downloadTempSettlementPdf,
  exportTempTripToExcel
} from '../../utils/tempSettlementEngine';
import TempEnterpriseStatement from '../../components/temp-settlement/TempEnterpriseStatement';

const TempTripDrawer = ({ isOpen, onClose, trip, onTripUpdated, onTripDeleted }) => {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'expenses' | 'manage'
  const [copied, setCopied] = useState(false);
  const [showStatement, setShowStatement] = useState(false);
  const [expenseSearch, setExpenseSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingExpId, setDeletingExpId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Edit form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('active');
  const [members, setMembers] = useState([]);

  useEffect(() => {
    if (trip) {
      setName(trip.name || '');
      setDescription(trip.description || '');
      setStatus(trip.status || 'active');
      setMembers((trip.members || []).map((m) => ({ ...m })));
      setFeedback({ type: '', text: '' });
      setExpenseSearch('');
    }
  }, [trip]);

  if (!isOpen || !trip) return null;

  const tripId = trip._id || trip.id;
  const reportId = getTempTripReportId(trip);
  const summary = trip.summary || calculateTempTripSummary(trip);
  const memberNameById = (trip.members || []).reduce((acc, m) => {
    acc[m.id] = m.name;
    return acc;
  }, {});

  const filteredExpenses = [...(trip.expenses || [])]
    .filter((exp) => {
      const q = expenseSearch.trim().toLowerCase();
      if (!q) return true;
      const payer = (memberNameById[exp.paidBy] || '').toLowerCase();
      return (
        (exp.description || '').toLowerCase().includes(q) ||
        (exp.location || '').toLowerCase().includes(q) ||
        (exp.category || '').toLowerCase().includes(q) ||
        payer.includes(q)
      );
    })
    .sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime));

  const handleCopy = () => {
    navigator.clipboard.writeText(buildWhatsAppSummaryText(trip, summary));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveManage = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    setSaving(true);
    try {
      const { data } = await api.put(`/admin/temp-trips/${tripId}`, {
        name: name.trim(),
        description: description.trim(),
        status,
        members: members.map((m) => ({ id: m.id, name: m.name.trim() })).filter((m) => m.name)
      });
      if (data?.trip) {
        onTripUpdated(data.trip);
        setFeedback({ type: 'success', text: 'Trip updated and logged in admin audit trail.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to update trip.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Delete this expense from the temporary settlement?')) return;
    setDeletingExpId(expenseId);
    setFeedback({ type: '', text: '' });
    try {
      const { data } = await api.delete(`/admin/temp-trips/${tripId}/expenses/${expenseId}`);
      if (data?.trip) {
        onTripUpdated(data.trip);
        setFeedback({ type: 'success', text: 'Expense removed successfully.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to remove expense.' });
    } finally {
      setDeletingExpId(null);
    }
  };

  const handleDeleteTrip = async () => {
    if (!window.confirm(`Permanently delete "${trip.name}" (${reportId})? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/temp-trips/${tripId}`);
      onTripDeleted(tripId);
      onClose();
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Failed to delete trip.' });
    }
  };

  const statusMeta =
    trip.status === 'settled'
      ? { label: 'Settled', cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' }
      : trip.status === 'archived'
        ? { label: 'Archived', cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700' }
        : { label: 'Active', cls: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' };

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end">
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />

        <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-[#111111] border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col h-full">
          {/* Header */}
          <div className="shrink-0 p-5 border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#16181d]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-black text-slate-900 dark:text-white truncate">
                    {trip.name}
                  </h2>
                  <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border', statusMeta.cls)}>
                    {statusMeta.label}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                  {reportId} • Updated {formatExpenseDateTime(trip.updatedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 mt-4">
              <button
                type="button"
                onClick={() => setShowStatement(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-black uppercase tracking-wider hover:opacity-90 transition-opacity"
              >
                <Eye size={13} /> Statement
              </button>
              <button
                type="button"
                onClick={() => downloadTempSettlementPdf(trip, summary)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black uppercase tracking-wider transition-colors"
              >
                <Download size={13} /> PDF
              </button>
              <button
                type="button"
                onClick={() => exportTempTripToExcel(trip, summary)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider transition-colors"
              >
                <FileSpreadsheet size={13} /> Excel
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy Text'}
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 mt-4 bg-white dark:bg-[#0a0a0a] p-1 rounded-xl border border-slate-200 dark:border-white/10 w-fit">
              {[
                { id: 'overview', label: 'Overview & Report' },
                { id: 'expenses', label: `Expenses (${(trip.expenses || []).length})` },
                { id: 'manage', label: 'Manage & Audit' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all',
                    activeTab === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Feedback Banner */}
          {feedback.text && (
            <div
              className={cn(
                'mx-5 mt-4 p-3 rounded-xl text-xs font-bold border',
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300'
              )}
            >
              {feedback.text}
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-5">
            {activeTab === 'overview' && (
              <>
                {/* Owner Card */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {trip.owner?.avatar ? (
                      <img
                        src={trip.owner.avatar}
                        alt={trip.owner.name}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                        <UserIcon size={18} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Trip Owner</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{trip.owner?.name || 'Unknown User'}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{trip.owner?.email || 'No email'}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                      <ShieldCheck size={13} /> DB Synced
                    </span>
                    <div className="mt-0.5">{formatExpenseDateTime(trip.createdAt)}</div>
                  </div>
                </div>

                {/* KPI Mini Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Spend', value: formatInr(summary.totalSpent) },
                    { label: 'Members', value: summary.memberCount },
                    { label: 'Expenses', value: summary.expenseCount },
                    { label: 'Avg / Member', value: formatInr(summary.perPersonAvg) }
                  ].map((kpi) => (
                    <div key={kpi.label} className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{kpi.label}</p>
                      <p className="text-base font-black text-slate-900 dark:text-white font-mono mt-1">{kpi.value}</p>
                    </div>
                  ))}
                </div>

                {/* Settlement Plan */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#16181d] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-white">
                      Optimized Settlement Plan
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      {summary.settlements.length} transfers
                    </span>
                  </div>
                  {summary.settlements.length === 0 ? (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 size={16} /> All members are evenly settled.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {summary.settlements.map((s, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold truncate">{s.fromName}</span>
                            <ArrowRight size={13} className="text-slate-400 shrink-0" />
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold truncate">{s.toName}</span>
                          </div>
                          <span className="font-mono font-black text-slate-900 dark:text-white">{formatInr(s.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Member Standing */}
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#16181d] overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10">
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-white">
                      Member Financial Standing
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-white/5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 px-4">Member</th>
                          <th className="py-2.5 px-3 text-right">Paid</th>
                          <th className="py-2.5 px-3 text-right">Share</th>
                          <th className="py-2.5 px-4 text-right">Net Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {summary.memberBalances.map((m) => {
                          const isPos = m.netBalance > 0.01;
                          const isNeg = m.netBalance < -0.01;
                          return (
                            <tr key={m.memberId}>
                              <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-white">{m.name}</td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-300">{formatInr(m.totalPaid)}</td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-300">{formatInr(m.totalShare)}</td>
                              <td className={cn(
                                'py-2.5 px-4 text-right font-mono font-black',
                                isPos ? 'text-emerald-600 dark:text-emerald-400' : isNeg ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                              )}>
                                {isPos ? `+${formatInr(m.netBalance)}` : isNeg ? `-${formatInr(Math.abs(m.netBalance))}` : 'Settled'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'expenses' && (
              <div className="space-y-4">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={expenseSearch}
                    onChange={(e) => setExpenseSearch(e.target.value)}
                    placeholder="Search expenses by description, place, payer, category..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10 text-xs outline-none focus:border-blue-500"
                  />
                </div>

                {filteredExpenses.length === 0 ? (
                  <div className="text-center py-12 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-slate-400 text-xs font-bold">
                    No expenses found.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredExpenses.map((exp) => (
                      <div key={exp.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">{exp.description}</span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 text-[10px] font-black uppercase">
                              <Tag size={9} /> {exp.category || 'General'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Paid by <strong className="text-slate-700 dark:text-slate-200">{memberNameById[exp.paidBy] || 'Unknown'}</strong></span>
                            {exp.location && <span className="inline-flex items-center gap-1"><MapPin size={11} /> {exp.location}</span>}
                            <span className="inline-flex items-center gap-1"><Clock size={11} /> {formatExpenseDateTime(exp.dateTime)}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Split ({exp.splitType === 'exact' ? 'Exact' : 'Equal'}): {(exp.participants || []).map((id) => memberNameById[id] || 'Unknown').join(', ')}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-black text-sm text-slate-900 dark:text-white">
                            {formatInr(exp.amount)}
                          </span>
                          <button
                            type="button"
                            disabled={deletingExpId === exp.id}
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors disabled:opacity-50"
                            title="Delete expense (Admin)"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'manage' && (
              <div className="space-y-6">
                <form onSubmit={handleSaveManage} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                      Trip Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10 text-sm font-semibold outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                      Admin Note / Description
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Optional description or audit note..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10 text-sm outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                      Settlement Lifecycle Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10 text-sm font-semibold outline-none focus:border-blue-500"
                    >
                      <option value="active">Active</option>
                      <option value="settled">Settled</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Members ({members.length})
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setMembers((prev) => [
                            ...prev,
                            { id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: '' }
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus size={13} /> Add Member
                      </button>
                    </div>
                    <div className="space-y-2">
                      {members.map((m, idx) => (
                        <div key={m.id} className="flex items-center gap-2">
                          <span className="w-6 text-center text-[11px] font-mono text-slate-400">{idx + 1}.</span>
                          <input
                            type="text"
                            value={m.name}
                            onChange={(e) =>
                              setMembers((prev) =>
                                prev.map((row) => (row.id === m.id ? { ...row, name: e.target.value } : row))
                              )
                            }
                            className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#16181d] border border-slate-200 dark:border-white/10 text-xs font-semibold outline-none focus:border-blue-500"
                          />
                          {members.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setMembers((prev) => prev.filter((row) => row.id !== m.id))}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider shadow-sm disabled:opacity-50"
                  >
                    <Save size={15} /> {saving ? 'Saving Changes...' : 'Save Changes'}
                  </button>
                </form>

                {/* Danger Zone */}
                <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 space-y-3">
                  <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-xs uppercase tracking-wider">
                    <AlertTriangle size={15} /> Danger Zone
                  </div>
                  <p className="text-xs text-rose-600/90 dark:text-rose-300/80">
                    Permanently deletes this temporary settlement and all its embedded expenses. This action is logged in the Admin Activity Audit Log.
                  </p>
                  <button
                    type="button"
                    onClick={handleDeleteTrip}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider transition-colors"
                  >
                    <Trash2 size={14} /> Delete Temporary Trip
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <TempEnterpriseStatement
        isOpen={showStatement}
        onClose={() => setShowStatement(false)}
        trip={trip}
        summary={summary}
        ownerName={trip.owner?.name}
      />
    </>
  );
};

export default TempTripDrawer;
