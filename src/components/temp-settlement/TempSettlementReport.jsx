import React, { useState, useMemo } from 'react';
import {
  FileText,
  Users,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Search,
  Plus,
  Edit2,
  Trash2,
  MapPin,
  Clock,
  Receipt,
  HandCoins,
  Copy,
  Check
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import Barcode from 'react-barcode';
import { cn } from '../../utils/cn';
import {
  formatInr,
  formatShortDate,
  formatExpenseDateTime,
  getTempTripReportId
} from '../../utils/tempSettlementEngine';

const AVATAR_COLORS = [
  'bg-blue-600 text-white',
  'bg-emerald-600 text-white',
  'bg-indigo-600 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white',
  'bg-cyan-600 text-white',
  'bg-purple-600 text-white'
];

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'M';

const getShortExpenseDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const TempSettlementReport = React.forwardRef(({
  trip,
  summary,
  ownerName,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onSettleTransfer,
  onDeleteSettlement,
  readOnly = false
}, ref) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [memberFilter, setMemberFilter] = useState('all');
  const [payerFilter, setPayerFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest');
  const [copiedReportId, setCopiedReportId] = useState(false);

  const reportId = useMemo(() => getTempTripReportId(trip), [trip]);
  const verificationUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://smartsplitakhlaque.vercel.app';
    return `${base}/report/${encodeURIComponent(reportId)}`;
  }, [reportId]);

  const handleCopyReportId = () => {
    if (!reportId) return;
    navigator.clipboard.writeText(String(reportId));
    setCopiedReportId(true);
    setTimeout(() => setCopiedReportId(false), 2000);
  };

  const members = trip?.members || [];
  const expenses = trip?.expenses || [];

  const memberNameById = useMemo(
    () =>
      members.reduce((acc, m) => {
        acc[m.id] = m.name;
        return acc;
      }, {}),
    [members]
  );

  const memberColorById = useMemo(
    () =>
      members.reduce((acc, m, idx) => {
        acc[m.id] = AVATAR_COLORS[idx % AVATAR_COLORS.length];
        return acc;
      }, {}),
    [members]
  );

  const availableCategories = useMemo(() => {
    const set = new Set(expenses.map((e) => e.category || 'General'));
    return Array.from(set);
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...expenses]
      .filter((exp) => {
        if (categoryFilter !== 'all' && (exp.category || 'General') !== categoryFilter) return false;
        if (payerFilter !== 'all' && exp.paidBy !== payerFilter) return false;
        if (memberFilter !== 'all') {
          const inParticipants = (exp.participants || []).includes(memberFilter);
          if (!inParticipants && exp.paidBy !== memberFilter) return false;
        }
        if (!q) return true;
        const payerName = (memberNameById[exp.paidBy] || '').toLowerCase();
        return (
          (exp.description || '').toLowerCase().includes(q) ||
          (exp.location || '').toLowerCase().includes(q) ||
          (exp.category || '').toLowerCase().includes(q) ||
          payerName.includes(q)
        );
      })
      .sort((a, b) => {
        const aTime = new Date(a.dateTime).getTime() || 0;
        const bTime = new Date(b.dateTime).getTime() || 0;
        if (sortOrder === 'oldest') return aTime - bTime;
        if (sortOrder === 'highest') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
        if (sortOrder === 'lowest') return (Number(a.amount) || 0) - (Number(b.amount) || 0);
        return bTime - aTime;
      });
  }, [expenses, searchTerm, categoryFilter, payerFilter, memberFilter, sortOrder, memberNameById]);

  if (!trip || !summary) return null;

  const status = (trip.status || 'active').toUpperCase();
  const isSettled = status === 'SETTLED';
  const isArchived = status === 'ARCHIVED';
  const recordedSettlements = trip.settlements || [];

  return (
    <div
      ref={ref}
      data-report-card="true"
      className="print-container w-full max-w-[1000px] mx-auto bg-white dark:bg-[#16181d] text-slate-700 dark:text-slate-300 rounded-2xl md:rounded-[2rem] shadow-xl shadow-slate-200/50 dark:shadow-black/40 border border-slate-200 dark:border-slate-800 border-t-8 border-t-primary-600 overflow-hidden relative transition-all"
    >
      {/* Subtle Watermark */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 overflow-hidden opacity-[0.02] dark:opacity-[0.015]">
        <h1 className="text-7xl md:text-9xl font-black uppercase text-slate-900 dark:text-white -rotate-45 select-none whitespace-nowrap tracking-tighter">
          SMARTSPLIT
        </h1>
      </div>

      <div className="relative z-10 p-2 sm:p-5 md:p-8 flex flex-col">
        {/* 1. REPORT HEADER - ALWAYS SINGLE HORIZONTAL ROW LIKE DESKTOP */}
        <div className="flex flex-row items-center justify-between gap-1.5 sm:gap-4 pb-3 sm:pb-5 border-b border-slate-200 dark:border-slate-800">
          {/* Left Brand */}
          <div className="flex gap-1.5 sm:gap-3.5 items-center shrink-0">
            <div className="w-7 h-7 sm:w-10 sm:h-10 md:w-12 md:h-12 bg-primary-50 dark:bg-primary-950/40 rounded-lg sm:rounded-2xl border border-primary-200 dark:border-primary-800/60 flex items-center justify-center shrink-0 shadow-xs">
              <FileText size={15} className="text-primary-600 dark:text-primary-400 sm:w-5 sm:h-5 md:w-6 md:h-6" strokeWidth={2.5} />
            </div>
            <div>
              <div className="flex items-center gap-1 sm:gap-2">
                <h1 className="text-xs sm:text-lg md:text-xl font-black tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  SmartSplit
                </h1>
                <span className="text-[7px] sm:text-[9px] md:text-[10px] font-extrabold uppercase px-1 sm:px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300">
                  Enterprise
                </span>
              </div>
              <p className="text-[6.5px] sm:text-[10px] md:text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider whitespace-nowrap">
                Official Financial Statement
              </p>
            </div>
          </div>

          {/* Center Title & Status Badge */}
          <div className="flex flex-col items-center justify-center text-center px-1">
            <h2 className="text-[9.5px] sm:text-base md:text-xl font-black text-slate-900 dark:text-white uppercase tracking-wider leading-tight">
              Temp Settlement Report
            </h2>
            <div className="flex items-center justify-center gap-1 mt-0.5 sm:mt-1">
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 sm:gap-1 text-[7px] sm:text-[10px] md:text-[11px] font-bold border px-1.5 sm:px-2.5 py-0.5 rounded-full uppercase tracking-wider whitespace-nowrap',
                  isSettled
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50'
                    : isArchived
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50'
                )}
              >
                <ShieldCheck size={9} className="sm:w-3 sm:h-3 shrink-0" strokeWidth={2.5} />
                {isSettled ? 'Settled Audit' : isArchived ? 'Archived' : 'Verified Audit'}
              </span>
            </div>
          </div>

          {/* Right: QR Verification */}
          <div className="flex flex-col items-end shrink-0">
            <div className="p-0.5 sm:p-1 md:p-1.5 bg-white rounded-md sm:rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <QRCodeSVG value={verificationUrl} size={30} className="sm:w-[40px] sm:h-[40px] md:w-[48px] md:h-[48px]" level="M" />
            </div>
            <span className="text-[7px] sm:text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-0.5 text-center">
              Verify
            </span>
          </div>
        </div>

        {/* 2. METADATA BAR - ALWAYS SINGLE HORIZONTAL ROW */}
        <div className="flex flex-row justify-between items-center bg-slate-50 dark:bg-slate-900/60 rounded-lg sm:rounded-2xl border border-slate-200/80 dark:border-slate-800 p-2 sm:p-3.5 md:p-4 my-2.5 sm:my-4 md:my-6 text-[8px] sm:text-xs gap-1.5 sm:gap-4 overflow-x-auto no-scrollbar">
          <div className="flex flex-row items-center gap-2 sm:gap-5 shrink-0">
            <p className="truncate max-w-[115px] sm:max-w-none">
              <span className="text-slate-400 font-semibold">Trip:</span>{' '}
              <span className="text-slate-900 dark:text-white font-bold ml-0.5">{trip.name}</span>
            </p>
            <button
              type="button"
              onClick={handleCopyReportId}
              className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-primary-50 dark:bg-primary-950/50 border border-primary-200 dark:border-primary-800/70 text-primary-700 dark:text-primary-300 font-mono font-black text-[8px] sm:text-xs cursor-pointer hover:bg-primary-100 dark:hover:bg-primary-900/50 transition-colors shrink-0"
              title="Click to copy Report ID"
            >
              <span className="text-primary-500 font-sans font-bold uppercase text-[7px] sm:text-[9px]">ID:</span>
              <span>{reportId}</span>
              {copiedReportId ? (
                <Check size={10} className="text-emerald-600 sm:w-3 sm:h-3" />
              ) : (
                <Copy size={10} className="opacity-70 sm:w-3 sm:h-3" />
              )}
            </button>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0 text-[8px] sm:text-xs">
            {trip.createdAt && (
              <p>
                <span className="text-slate-400 font-semibold">Created:</span>{' '}
                <span className="text-slate-800 dark:text-slate-200 font-bold ml-0.5">
                  {formatShortDate(trip.createdAt)}
                </span>
              </p>
            )}
            <p>
              <span className="text-slate-400 font-semibold">Date:</span>{' '}
              <span className="text-slate-800 dark:text-slate-200 font-bold ml-0.5">
                {formatShortDate(new Date().toISOString())}
              </span>
            </p>
            <p className="hidden sm:inline-block">
              <span className="text-slate-400 font-semibold">Currency:</span>{' '}
              <span className="text-slate-800 dark:text-slate-200 font-bold ml-0.5">INR (₹)</span>
            </p>
            <p>
              <span className="text-slate-400 font-semibold">Status:</span>{' '}
              <span
                className={cn(
                  'font-bold uppercase ml-0.5',
                  isSettled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isArchived
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                )}
              >
                {status}
              </span>
            </p>
          </div>
        </div>

        {/* 3. KPI FINANCIAL SUMMARY CARDS - ALWAYS 4 COLUMNS LIKE DESKTOP */}
        <div className="grid grid-cols-4 gap-1 sm:gap-2.5 md:gap-4 mb-2.5 sm:mb-6 avoid-break">
          <div className="p-1.5 sm:p-3 md:p-4 bg-white dark:bg-slate-900 rounded-lg sm:rounded-2xl border border-slate-200 dark:border-slate-800 border-t-2 sm:border-t-4 border-t-primary-600 shadow-xs">
            <p className="text-[7px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5 sm:mb-1 truncate">
              Total Expenses
            </p>
            <p className="text-[10px] sm:text-lg md:text-2xl font-black text-slate-900 dark:text-white truncate font-mono">
              {formatInr(summary.totalSpent)}
            </p>
          </div>

          <div className="p-1.5 sm:p-3 md:p-4 bg-white dark:bg-slate-900 rounded-lg sm:rounded-2xl border border-slate-200 dark:border-slate-800 border-t-2 sm:border-t-4 border-t-indigo-500 shadow-xs">
            <p className="text-[7px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5 sm:mb-1 truncate">
              Total Members
            </p>
            <p className="text-[10px] sm:text-lg md:text-2xl font-black text-slate-900 dark:text-white truncate">
              {summary.memberCount}
            </p>
          </div>

          <div className="p-1.5 sm:p-3 md:p-4 bg-white dark:bg-slate-900 rounded-lg sm:rounded-2xl border border-slate-200 dark:border-slate-800 border-t-2 sm:border-t-4 border-t-emerald-500 shadow-xs">
            <p className="text-[7px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5 sm:mb-1 truncate">
              Settled Amount
            </p>
            <p className="text-[10px] sm:text-lg md:text-2xl font-black text-emerald-600 dark:text-emerald-400 truncate font-mono">
              {formatInr(summary.totalSettled || 0)}
            </p>
          </div>

          <div className="p-1.5 sm:p-3 md:p-4 bg-white dark:bg-slate-900 rounded-lg sm:rounded-2xl border border-slate-200 dark:border-slate-800 border-t-2 sm:border-t-4 border-t-amber-500 shadow-xs">
            <p className="text-[7px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5 sm:mb-1 truncate">
              Pending Dues
            </p>
            <p className="text-[10px] sm:text-lg md:text-2xl font-black text-amber-600 dark:text-amber-400 truncate font-mono">
              {formatInr(summary.totalToSettle || 0)}
            </p>
          </div>
        </div>

        {/* 4. SETTLEMENT STATUS STRIP */}
        <div
          className={cn(
            'mb-3 sm:mb-8 p-2 sm:p-4 rounded-xl sm:rounded-2xl border flex flex-row items-center justify-between gap-2 avoid-break',
            summary.settlements.length === 0
              ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300'
              : 'bg-blue-50/60 border-blue-200 dark:bg-blue-950/20 dark:border-blue-900/50 text-blue-900 dark:text-blue-200'
          )}
        >
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <div
              className={cn(
                'w-6 h-6 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 text-white',
                summary.settlements.length === 0 ? 'bg-emerald-600' : 'bg-blue-600'
              )}
            >
              {summary.settlements.length === 0 ? <CheckCircle2 size={14} /> : '₹'}
            </div>
            <div className="min-w-0">
              <p className="text-[8px] sm:text-xs font-extrabold uppercase tracking-wide">
                Settlement Standing
              </p>
              <p className="text-[9px] sm:text-sm font-semibold truncate">
                {summary.settlements.length === 0
                  ? expenses.length === 0
                    ? 'Add trip expenses to generate your settlement plan.'
                    : 'All members are completely settled up!'
                  : `${summary.settlements.length} optimal ${summary.settlements.length === 1 ? 'transfer' : 'transfers'} (${formatInr(summary.totalToSettle || 0)}) pending.`}
              </p>
            </div>
          </div>

          {!readOnly && summary.settlements.length > 0 && onSettleTransfer && (
            <button
              type="button"
              data-hide-on-export="true"
              onClick={() => onSettleTransfer(summary.settlements[0])}
              className="print:hidden px-2 sm:px-3.5 py-1 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg sm:rounded-xl text-[9px] sm:text-xs font-bold inline-flex items-center gap-1 transition-all shadow-xs active:scale-95 shrink-0 whitespace-nowrap"
            >
              <HandCoins size={11} className="sm:w-3.5 sm:h-3.5" />
              <span>Settle Up</span>
            </button>
          )}
        </div>

        {/* 5. MEMBER FINANCIAL SUMMARY TABLE */}
        <div className="mb-5 sm:mb-8 w-full avoid-break">
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Users size={16} className="text-primary-600 dark:text-primary-400 sm:w-5 sm:h-5" strokeWidth={2.5} />
              <h3 className="text-xs sm:text-base font-extrabold text-slate-900 dark:text-white">
                Member Financial Summary
              </h3>
            </div>
            <span className="text-[9px] sm:text-xs text-slate-400 font-medium">
              {members.length} Total Members
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-full">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 text-[8px] sm:text-[11px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 px-1.5 sm:py-3 sm:px-4 w-7 sm:w-12 text-center">#</th>
                    <th className="py-2 px-1.5 sm:py-3 sm:px-4">Member Name</th>
                    <th className="py-2 px-1.5 sm:py-3 sm:px-4 text-right whitespace-nowrap">
                      <span className="hidden sm:inline">Paid &amp; Settled</span>
                      <span className="sm:hidden">Paid &amp;<br />Settled</span>
                    </th>
                    <th className="py-2 px-1.5 sm:py-3 sm:px-4 text-right whitespace-nowrap">
                      <span className="hidden sm:inline">Share &amp; Recd</span>
                      <span className="sm:hidden">Share &amp;<br />Recd</span>
                    </th>
                    <th className="py-2 px-1.5 sm:py-3 sm:px-4 text-right whitespace-nowrap">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#16181d]">
                  {summary.memberBalances.map((m, idx) => {
                    const isPos = m.netBalance > 0.01;
                    const isNeg = m.netBalance < -0.01;
                    const expensePaid = Number(m.totalPaid || 0);
                    const settledOut = Number(m.settledPaid || 0);
                    const expenseShare = Number(m.totalShare || 0);
                    const settledIn = Number(m.settledReceived || 0);
                    const paidAndSettled = (Math.round(expensePaid * 100) + Math.round(settledOut * 100)) / 100;
                    const shareAndRecd = (Math.round(expenseShare * 100) + Math.round(settledIn * 100)) / 100;
                    const avatarClass = memberColorById[m.memberId] || AVATAR_COLORS[idx % AVATAR_COLORS.length];
                    return (
                      <tr key={m.memberId} className="hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors">
                        <td className="py-2 px-1.5 sm:py-3 sm:px-4 text-center text-[8.5px] sm:text-xs font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-1.5 sm:py-3 sm:px-4">
                          <div className="flex items-center gap-1.5 sm:gap-3">
                            <div
                              className={cn(
                                'w-5 h-5 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[8px] sm:text-xs font-black shrink-0 shadow-xs',
                                avatarClass
                              )}
                            >
                              {getInitials(m.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-[9.5px] sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-[90px] sm:max-w-none">
                                  {m.name}
                                </span>
                                {isPos && (
                                  <span className="hidden sm:inline-block text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                    Gets back
                                  </span>
                                )}
                                {isNeg && (
                                  <span className="hidden sm:inline-block text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300">
                                    Owes
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td
                          className="py-2 px-1.5 sm:py-3 sm:px-4 text-right font-mono text-[9px] sm:text-sm font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums"
                          title={
                            settledOut > 0.005
                              ? `Expense Paid: ${formatInr(expensePaid)} + Settled Paid: ${formatInr(settledOut)} = ${formatInr(paidAndSettled)}`
                              : `Expense Paid: ${formatInr(expensePaid)}`
                          }
                        >
                          {formatInr(paidAndSettled)}
                        </td>
                        <td
                          className="py-2 px-1.5 sm:py-3 sm:px-4 text-right font-mono text-[9px] sm:text-sm font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap tabular-nums"
                          title={
                            settledIn > 0.005
                              ? `Expense Share: ${formatInr(expenseShare)} + Settled Received: ${formatInr(settledIn)} = ${formatInr(shareAndRecd)}`
                              : `Expense Share: ${formatInr(expenseShare)}`
                          }
                        >
                          {formatInr(shareAndRecd)}
                        </td>
                        <td className="py-2 px-1.5 sm:py-3 sm:px-4 text-right whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-block px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[8px] sm:text-xs font-black font-mono',
                              isPos
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                : isNeg
                                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            )}
                          >
                            {isPos
                              ? `+${formatInr(m.netBalance)}`
                              : isNeg
                                ? `-${formatInr(Math.abs(m.netBalance))}`
                                : 'Settled'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 6. SETTLEMENTS & TRANSFERS (WHO PAYS WHOM) - 3-COLUMN CARD GRID */}
        <div className="mb-5 sm:mb-8 w-full avoid-break">
          <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <HandCoins size={16} className="text-emerald-600 dark:text-emerald-400 sm:w-5 sm:h-5" strokeWidth={2.5} />
              <h3 className="text-xs sm:text-base font-extrabold text-slate-900 dark:text-white">
                Settlement Plan (Who Pays Whom)
              </h3>
            </div>
            <span className="text-[10px] sm:text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {summary.settlements.length} {summary.settlements.length === 1 ? 'Transfer' : 'Transfers'}
            </span>
          </div>

          {summary.settlements.length === 0 ? (
            <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-900/40 flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
              <CheckCircle2 size={18} className="shrink-0" />
              <span>
                {expenses.length === 0
                  ? 'No transfers yet — add an expense to calculate optimal settlements.'
                  : 'All members are evenly settled!'}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 sm:gap-2.5 md:gap-3">
              {summary.settlements.map((s, idx) => (
                <div
                  key={`${s.fromId}_${s.toId}_${idx}`}
                  className="p-1.5 sm:p-3 rounded-lg sm:rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 flex flex-col justify-between gap-1 hover:border-emerald-400 transition-colors"
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-0.5 sm:gap-1 text-[8px] sm:text-xs font-bold text-slate-900 dark:text-white min-w-0 truncate">
                      <span className="truncate text-rose-700 dark:text-rose-300">{s.fromName}</span>
                      <ArrowRight size={9} className="text-slate-400 shrink-0 sm:w-3 sm:h-3" />
                      <span className="truncate text-emerald-700 dark:text-emerald-300">{s.toName}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[8.5px] sm:text-sm font-black font-mono text-emerald-700 dark:text-emerald-300">
                      {formatInr(s.amount)}
                    </span>
                    {!readOnly && onSettleTransfer && (
                      <button
                        type="button"
                        data-hide-on-export="true"
                        onClick={() => onSettleTransfer(s)}
                        className="print:hidden px-1.5 sm:px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[7.5px] sm:text-[10px] font-bold transition-colors shrink-0"
                      >
                        Settle
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recorded Settlement Payments History */}
          {recordedSettlements.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[9px] sm:text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Recorded Payments ({recordedSettlements.length})
                </p>
                <span className="text-[9px] sm:text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  Paid: {formatInr(summary.totalSettled || 0)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 sm:gap-2.5">
                {recordedSettlements.map((s) => (
                  <div
                    key={s.id}
                    className="p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[8px] sm:text-xs font-bold text-slate-900 dark:text-white truncate">
                        {memberNameById[s.fromId] || 'M'} → {memberNameById[s.toId] || 'M'}
                      </span>
                      <span className="text-[8.5px] sm:text-xs font-black font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatInr(s.amount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[7px] sm:text-[10px] text-slate-400">
                      <span className="truncate">{s.paymentMethod || 'UPI'} • {formatShortDate(s.dateTime || s.createdAt)}</span>
                      {!readOnly && onDeleteSettlement && (
                        <button
                          type="button"
                          data-hide-on-export="true"
                          onClick={() => onDeleteSettlement(s.id)}
                          title="Undo payment"
                          className="print:hidden p-0.5 text-slate-400 hover:text-rose-600 shrink-0"
                        >
                          <Trash2 size={10} className="sm:w-3 sm:h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 7. EXPENSES BREAKDOWN SECTION - MATCHING 3-COLUMN CARD GRID */}
        <div className="mb-5 sm:mb-8 w-full">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Receipt size={16} className="text-primary-600 dark:text-primary-400 sm:w-5 sm:h-5" strokeWidth={2.5} />
              <h3 className="text-xs sm:text-base font-extrabold text-slate-900 dark:text-white">
                Expenses Breakdown
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 border border-primary-200/70 dark:border-primary-500/20">
                {filteredExpenses.length} of {expenses.length}
              </span>
            </div>

            {!readOnly && onAddExpense && (
              <button
                type="button"
                data-hide-on-export="true"
                onClick={onAddExpense}
                className="print:hidden inline-flex items-center gap-1 text-xs font-extrabold text-primary-600 dark:text-primary-400 hover:underline cursor-pointer"
              >
                <Plus size={14} strokeWidth={2.75} /> Add New Expense
              </button>
            )}
          </div>

          {/* Search & Filters Row - ALWAYS SINGLE HORIZONTAL ROW LIKE GROUP DETAILS */}
          {expenses.length > 0 && (
            <div
              data-hide-on-export="true"
              className="print:hidden flex flex-nowrap items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar mb-2.5 sm:mb-3.5"
            >
              <div className="relative min-w-[115px] flex-1">
                <Search size={11} className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 text-slate-400 sm:w-3.5 sm:h-3.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search description..."
                  className="w-full pl-6 sm:pl-8 pr-2 py-1.5 sm:py-2 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9.5px] sm:text-xs outline-none focus:border-primary-500"
                />
              </div>

              <select
                value={memberFilter}
                onChange={(e) => setMemberFilter(e.target.value)}
                className="px-1.5 sm:px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9px] sm:text-xs font-semibold outline-none focus:border-primary-500 shrink-0"
              >
                <option value="all">All Members</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              <select
                value={payerFilter}
                onChange={(e) => setPayerFilter(e.target.value)}
                className="px-1.5 sm:px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9px] sm:text-xs font-semibold outline-none focus:border-primary-500 shrink-0"
              >
                <option value="all">Paid By: All</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-1.5 sm:px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9px] sm:text-xs font-semibold outline-none focus:border-primary-500 shrink-0"
              >
                <option value="all">All Categories</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="px-1.5 sm:px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[9px] sm:text-xs font-semibold outline-none focus:border-primary-500 shrink-0"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="highest">Highest</option>
                <option value="lowest">Lowest</option>
              </select>
            </div>
          )}

          {/* 3-Column Expense Cards - ALWAYS 3 COLUMNS LIKE GROUP DETAILS */}
          {filteredExpenses.length === 0 ? (
            <div className="text-center py-8 px-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
              <Receipt size={24} className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400">
                {expenses.length === 0 ? 'No expenses recorded yet.' : 'No matching expenses found.'}
              </p>
              {!readOnly && expenses.length === 0 && onAddExpense && (
                <button
                  type="button"
                  onClick={onAddExpense}
                  className="print:hidden mt-1 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-black uppercase tracking-wider shadow-sm"
                >
                  <Plus size={13} strokeWidth={2.75} /> Add First Expense
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 sm:gap-2.5 md:gap-3">
              {filteredExpenses.map((exp) => {
                const payerName = memberNameById[exp.paidBy] || 'Member';
                const participantIds = exp.participants || [];
                const visibleParticipants = participantIds.slice(0, 3);
                const extraCount = participantIds.length - visibleParticipants.length;

                return (
                  <div
                    key={exp.id}
                    className="p-1.5 sm:p-3 rounded-lg sm:rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 hover:border-primary-300 dark:hover:border-primary-500/50 transition-all flex flex-col justify-between gap-1.5 sm:gap-2 shadow-xs avoid-break min-w-0"
                  >
                    {/* Top Row: Category + Title + Amount */}
                    <div className="flex items-start justify-between gap-1">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="px-1 sm:px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[6.5px] sm:text-[9px] font-black uppercase tracking-wider">
                            {exp.category || 'General'}
                          </span>
                          {exp.splitType === 'exact' && (
                            <span className="hidden sm:inline-block px-1 py-0.2 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[8px] font-black uppercase">
                              Exact
                            </span>
                          )}
                        </div>
                        <h4 className="text-[8.5px] sm:text-sm font-black text-slate-900 dark:text-white mt-0.5 line-clamp-1 leading-tight">
                          {exp.description}
                        </h4>
                      </div>
                      <span className="text-[8.5px] sm:text-sm font-black font-mono text-slate-900 dark:text-white shrink-0">
                        {formatInr(exp.amount)}
                      </span>
                    </div>

                    {/* Middle Row: Payer + Overlapping Participant Initials + Date */}
                    <div className="flex items-center justify-between gap-1 text-[7px] sm:text-[10px] text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="truncate">
                          <span className="hidden sm:inline">By </span>
                          <strong className="text-slate-700 dark:text-slate-200">{payerName}</strong>
                        </span>
                        <div className="flex -space-x-1 shrink-0">
                          {visibleParticipants.map((pid) => (
                            <span
                              key={pid}
                              title={memberNameById[pid] || 'Member'}
                              className={cn(
                                'w-3 h-3 sm:w-4 sm:h-4 rounded-full text-[6px] sm:text-[8px] font-black flex items-center justify-center ring-1 ring-white dark:ring-slate-900',
                                memberColorById[pid] || 'bg-slate-500 text-white'
                              )}
                            >
                              {getInitials(memberNameById[pid]).slice(0, 1)}
                            </span>
                          ))}
                          {extraCount > 0 && (
                            <span className="w-3 h-3 sm:w-4 sm:h-4 rounded-full text-[6px] sm:text-[8px] font-black flex items-center justify-center bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 ring-1 ring-white dark:ring-slate-900">
                              +{extraCount}
                            </span>
                          )}
                        </div>
                      </div>

                      <span className="hidden sm:inline-flex items-center gap-0.5 text-[9.5px] whitespace-nowrap shrink-0">
                        <Clock size={9} /> {getShortExpenseDate(exp.dateTime)}
                      </span>
                    </div>

                    {/* Bottom Row: Place / Date + Quick Edit/Delete */}
                    <div className="pt-1 sm:pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-1 text-[7px] sm:text-[10px] text-slate-400">
                      <span className="truncate inline-flex items-center gap-0.5">
                        {exp.location ? (
                          <>
                            <MapPin size={8} className="shrink-0 sm:w-2.5 sm:h-2.5" /> {exp.location}
                          </>
                        ) : (
                          getShortExpenseDate(exp.dateTime)
                        )}
                      </span>

                      {!readOnly && (
                        <div data-hide-on-export="true" className="print:hidden flex items-center gap-0.5 sm:gap-1 shrink-0">
                          {onEditExpense && (
                            <button
                              type="button"
                              onClick={() => onEditExpense(exp)}
                              title="Edit expense"
                              className="p-0.5 sm:p-1 rounded text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-500/10 transition-colors"
                            >
                              <Edit2 size={10} className="sm:w-3 sm:h-3" />
                            </button>
                          )}
                          {onDeleteExpense && (
                            <button
                              type="button"
                              onClick={() => onDeleteExpense(exp.id)}
                              title="Delete expense"
                              className="p-0.5 sm:p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 size={10} className="sm:w-3 sm:h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 8. OFFICIAL DOCUMENT FOOTER - ALWAYS 3-COLUMN HORIZONTAL ROW LIKE GROUP DETAILS */}
        <div className="pt-3 sm:pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-row items-end justify-between gap-2 sm:gap-4 avoid-break">
          {/* Left: Barcode + Prepared By */}
          <div className="flex flex-col items-start gap-0.5 max-w-[36%] overflow-hidden">
            <div className="bg-white px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 max-w-full overflow-hidden">
              <Barcode
                value={reportId}
                height={18}
                width={0.8}
                fontSize={7}
                margin={0}
                background="#ffffff"
                lineColor="#0f172a"
              />
            </div>
            <p className="text-[6.5px] sm:text-[9px] font-black uppercase tracking-widest text-slate-400 mt-0.5">
              Prepared By
            </p>
            <p className="text-[8.5px] sm:text-xs font-extrabold text-slate-800 dark:text-slate-200 truncate">
              SmartSplit Engine
            </p>
          </div>

          {/* Center: Verification Note */}
          <div className="text-center max-w-[34%]">
            <p className="text-[8px] sm:text-xs font-extrabold text-slate-800 dark:text-slate-200 leading-tight">
              Electronically Verified Document
            </p>
            <p className="text-[6.5px] sm:text-[9.5px] text-slate-400 mt-0.5 leading-tight">
              Verified temporary trip expenses &amp; settlement transfers.
            </p>
          </div>

          {/* Right: Signature */}
          <div className="text-right max-w-[30%]">
            <p className="text-[6.5px] sm:text-[9px] font-black uppercase tracking-widest text-slate-400">
              Authorized By
            </p>
            <p className="font-signature text-sm sm:text-2xl text-primary-700 dark:text-primary-400 leading-tight truncate">
              {ownerName || 'Organizer'}
            </p>
            <p className="text-[7.5px] sm:text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
              {ownerName || 'Organizer'}
            </p>
            <p className="text-[6px] sm:text-[9px] text-slate-400 truncate">Trip Organizer</p>
          </div>
        </div>

        <div className="mt-3 pt-2 border-t border-dashed border-slate-200 dark:border-slate-800 text-center text-[7.5px] sm:text-[10px] font-medium text-slate-400">
          Generated by SmartSplit • Verified Temporary Settlement Statement • Page 1 of 1
        </div>
      </div>
    </div>
  );
});

TempSettlementReport.displayName = 'TempSettlementReport';

export default TempSettlementReport;
