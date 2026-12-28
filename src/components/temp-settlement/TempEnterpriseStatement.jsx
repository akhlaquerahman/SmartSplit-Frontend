import React, { useState, useRef } from 'react';
import {
  X,
  Download,
  FileSpreadsheet,
  Printer,
  Copy,
  Check,
  MessageCircle,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Clock
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import Barcode from 'react-barcode';
import { useReactToPrint } from 'react-to-print';
import { cn } from '../../utils/cn';
import {
  formatInr,
  formatExpenseDateTime,
  formatShortDate,
  getTempTripReportId,
  buildWhatsAppSummaryText,
  downloadTempSettlementPdf,
  exportTempTripToExcel
} from '../../utils/tempSettlementEngine';

const TempEnterpriseStatement = ({ isOpen, onClose, trip, summary, ownerName }) => {
  const [copied, setCopied] = useState(false);
  const printRef = useRef(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `${(trip?.name || 'Temp_Trip').replace(/[^a-zA-Z0-9_-]+/g, '_')}_Settlement_Statement`
  });

  if (!isOpen || !trip || !summary) return null;

  const reportId = getTempTripReportId(trip);
  const status = trip.status || 'active';
  const verificationUrl = `https://smartsplitakhlaque.vercel.app/report/${encodeURIComponent(reportId)}`;
  const memberNameById = (trip.members || []).reduce((acc, m) => {
    acc[m.id] = m.name;
    return acc;
  }, {});
  const sortedExpenses = [...(trip.expenses || [])].sort(
    (a, b) => new Date(a.dateTime) - new Date(b.dateTime)
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(buildWhatsAppSummaryText(trip, summary));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsApp = () => {
    const text = buildWhatsAppSummaryText(trip, summary);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const statusBadge =
    status === 'settled'
      ? { label: 'SETTLED & VERIFIED', cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' }
      : status === 'archived'
        ? { label: 'ARCHIVED RECORD', cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700' }
        : { label: 'ACTIVE AUDIT', cls: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30' };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-slate-900/70 backdrop-blur-sm">
      {/* Action Toolbar */}
      <div className="shrink-0 bg-white dark:bg-[#111111] border-b border-slate-200 dark:border-white/10 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-blue-600 text-white shrink-0">
            <ShieldCheck size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-slate-900 dark:text-white truncate">
              Enterprise Statement Preview — {trip.name}
            </h2>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {reportId}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
          >
            <Printer size={14} /> Print
          </button>
          <button
            type="button"
            onClick={() => downloadTempSettlementPdf(trip, summary)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-colors"
          >
            <Download size={14} /> PDF
          </button>
          <button
            type="button"
            onClick={() => exportTempTripToExcel(trip, summary)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-colors"
          >
            <FileSpreadsheet size={14} /> Excel
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
          >
            {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold transition-colors"
          >
            <MessageCircle size={14} /> WhatsApp
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            title="Close statement"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Scrollable A4 Statement Canvas */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center">
        <div
          ref={printRef}
          className="print-container w-full max-w-[820px] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden h-fit"
        >
          {/* Top Accent Bar */}
          <div className="h-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500" />

          <div className="p-6 sm:p-10 space-y-7">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
              <div className="flex items-start gap-3.5">
                <img src="/logo.png" alt="SmartSplit" className="w-11 h-11 object-contain rounded-xl border border-slate-100 p-1 bg-slate-50" />
                <div>
                  <h1 className="text-2xl font-black tracking-tight text-slate-900">
                    SmartSplit Enterprise
                  </h1>
                  <p className="text-[11px] font-black uppercase tracking-[0.18em] text-slate-500 mt-0.5">
                    Official Temporary Settlement Statement
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5">
                    Prepared for <strong className="text-slate-800">{trip.name}</strong>
                    {ownerName ? ` • Managed by ${ownerName}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-2">
                <span className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border', statusBadge.cls)}>
                  <ShieldCheck size={12} /> {statusBadge.label}
                </span>
                <div className="text-left sm:text-right text-[11px] text-slate-500 space-y-0.5">
                  <div>Report ID: <strong className="font-mono text-slate-800">{reportId}</strong></div>
                  <div>Generated: <strong className="text-slate-800">{formatExpenseDateTime(new Date().toISOString())}</strong></div>
                  <div>Created On: <strong className="text-slate-800">{formatShortDate(trip.createdAt)}</strong></div>
                </div>
              </div>
            </div>

            {/* Executive KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 avoid-break">
              {[
                { label: 'Total Trip Spend', value: formatInr(summary.totalSpent), accent: 'bg-blue-600' },
                { label: 'Trip Members', value: summary.memberCount, accent: 'bg-emerald-600' },
                { label: 'Expenses Logged', value: summary.expenseCount, accent: 'bg-indigo-600' },
                { label: 'Avg. Per Member', value: formatInr(summary.perPersonAvg), accent: 'bg-amber-500' }
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl bg-slate-50 border border-slate-200 overflow-hidden">
                  <div className={cn('h-1', kpi.accent)} />
                  <div className="p-3.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      {kpi.label}
                    </p>
                    <p className="text-lg font-black text-slate-900 mt-1">{kpi.value}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Section 1: Optimized Settlement Plan */}
            <div className="space-y-3 avoid-break">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-800">
                  1. Optimized Settlement Plan (Who Pays Whom)
                </h2>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {summary.settlements.length} {summary.settlements.length === 1 ? 'Transfer' : 'Transfers'}
                </span>
              </div>

              {summary.settlements.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-emerald-800 text-xs font-bold">
                  <CheckCircle2 size={18} /> All members are evenly settled. No transfers required.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-emerald-600 text-white text-[10px] uppercase tracking-wider">
                        <th className="py-2.5 px-3 text-center w-10">#</th>
                        <th className="py-2.5 px-3">Payer (From)</th>
                        <th className="py-2.5 px-2 text-center w-10"></th>
                        <th className="py-2.5 px-3">Receiver (To)</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {summary.settlements.map((s, idx) => (
                        <tr key={`${s.fromId}_${s.toId}_${idx}`} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-bold text-rose-700">{s.fromName}</td>
                          <td className="py-2.5 px-2 text-center text-slate-400">
                            <ArrowRight size={14} className="inline" />
                          </td>
                          <td className="py-2.5 px-3 font-bold text-emerald-700">{s.toName}</td>
                          <td className="py-2.5 px-3 text-right font-black text-slate-900 font-mono">
                            {formatInr(s.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Section 2: Member Financial Standing */}
            <div className="space-y-3 avoid-break">
              <h2 className="text-xs font-black uppercase tracking-widest text-slate-800 border-b border-slate-200 pb-2">
                2. Member Financial Standing
              </h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-blue-600 text-white text-[10px] uppercase tracking-wider">
                      <th className="py-2.5 px-3 text-center w-10">#</th>
                      <th className="py-2.5 px-3">Member Name</th>
                      <th className="py-2.5 px-3 text-right">Total Paid</th>
                      <th className="py-2.5 px-3 text-right">Fair Share</th>
                      <th className="py-2.5 px-3 text-right">Net Standing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {summary.memberBalances.map((m, idx) => {
                      const isPos = m.netBalance > 0.01;
                      const isNeg = m.netBalance < -0.01;
                      return (
                        <tr key={m.memberId} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{m.name}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700">{formatInr(m.totalPaid)}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700">{formatInr(m.totalShare)}</td>
                          <td className={cn(
                            'py-2.5 px-3 text-right font-black font-mono',
                            isPos ? 'text-emerald-700' : isNeg ? 'text-rose-700' : 'text-slate-500'
                          )}>
                            {isPos
                              ? `Gets back ${formatInr(m.netBalance)}`
                              : isNeg
                                ? `Needs to pay ${formatInr(Math.abs(m.netBalance))}`
                                : 'Settled'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 3: Itemized Expense Ledger */}
            <div className="space-y-3">
              <h2 className="text-xs font-black uppercase tracking-widest text-slate-800 border-b border-slate-200 pb-2">
                3. Itemized Expense Ledger ({sortedExpenses.length} Records)
              </h2>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                      <th className="py-2.5 px-2.5 text-center w-8">#</th>
                      <th className="py-2.5 px-2.5">Date & Time</th>
                      <th className="py-2.5 px-2.5">Expense & Place</th>
                      <th className="py-2.5 px-2.5">Category</th>
                      <th className="py-2.5 px-2.5">Paid By</th>
                      <th className="py-2.5 px-2.5">Included</th>
                      <th className="py-2.5 px-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sortedExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-400">
                          No expenses recorded for this trip.
                        </td>
                      </tr>
                    ) : (
                      sortedExpenses.map((exp, idx) => (
                        <tr key={exp.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                          <td className="py-2.5 px-2.5 text-center font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-600 text-[11px]">
                            <span className="inline-flex items-center gap-1">
                              <Clock size={10} className="text-slate-400" />
                              {formatExpenseDateTime(exp.dateTime)}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5">
                            <div className="font-bold text-slate-900">{exp.description}</div>
                            {exp.location && (
                              <div className="text-[10px] text-slate-500 inline-flex items-center gap-0.5 mt-0.5">
                                <MapPin size={10} /> {exp.location}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5">
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                              {exp.category || 'General'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 font-semibold text-slate-800 whitespace-nowrap">
                            {memberNameById[exp.paidBy] || 'Unknown'}
                          </td>
                          <td className="py-2.5 px-2.5 text-[11px] text-slate-600">
                            {(exp.participants || []).map((id) => memberNameById[id] || 'Unknown').join(', ')}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-black font-mono text-slate-900 whitespace-nowrap">
                            {formatInr(exp.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {sortedExpenses.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-300 font-black">
                        <td colSpan={6} className="py-2.5 px-3 text-right uppercase text-[11px] tracking-wider text-slate-700">
                          Total Trip Expenditure
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono text-sm text-slate-900">
                          {formatInr(summary.totalSpent)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Verification Footer Strip */}
            <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 avoid-break">
              <div className="flex items-center gap-4">
                <div className="p-2 bg-white border border-slate-200 rounded-xl shadow-xs shrink-0">
                  <QRCodeSVG value={verificationUrl} size={60} level="M" />
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Digital Audit Reference
                  </p>
                  <Barcode
                    value={reportId}
                    height={26}
                    width={1.15}
                    fontSize={9}
                    margin={0}
                    background="transparent"
                    lineColor="#0f172a"
                  />
                </div>
              </div>

              <div className="text-center sm:text-right text-[11px] text-slate-500 space-y-1">
                <p className="font-bold text-slate-800">Electronically Generated Statement</p>
                <p>No physical signature required.</p>
                <p className="text-[10px] text-slate-400">SmartSplit Enterprise • Temporary Settlement Engine</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TempEnterpriseStatement;
