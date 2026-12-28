import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  HandCoins,
  ArrowRight,
  IndianRupee,
  Clock,
  CheckCircle2,
  Loader2
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { formatInr, getCurrentDateTimeLocal } from '../../utils/tempSettlementEngine';
import { getAutoSettlementSuggestion } from '../../utils/settlementCalculator';

const PAYMENT_METHODS = ['UPI', 'Cash', 'Bank', 'Other'];

const TempSettleUpModal = ({
  isOpen,
  onClose,
  trip,
  summary,
  prefillTransfer = null,
  onSaveSettlement,
  isSaving = false
}) => {
  const members = trip?.members || [];
  const pendingTransfers = summary?.settlements || [];

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [dateTime, setDateTime] = useState(getCurrentDateTimeLocal);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setNote('');
    setPaymentMethod('UPI');
    setDateTime(getCurrentDateTimeLocal());

    if (prefillTransfer) {
      setFromId(prefillTransfer.fromId);
      setToId(prefillTransfer.toId);
      setAmount(String(prefillTransfer.amount));
    } else if (pendingTransfers.length > 0) {
      setFromId(pendingTransfers[0].fromId);
      setToId(pendingTransfers[0].toId);
      setAmount(String(pendingTransfers[0].amount));
    } else {
      setFromId(members[0]?.id || '');
      setToId(members[1]?.id || '');
      setAmount('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, prefillTransfer]);

  if (!isOpen || !trip) return null;

  const handleSelectSuggestion = (transfer) => {
    setFromId(transfer.fromId);
    setToId(transfer.toId);
    setAmount(String(transfer.amount));
    setError('');
  };

  const applyAutoFillForTempPair = (nextFromId, nextToId) => {
    setFromId(nextFromId);
    setToId(nextToId);
    setError('');

    const suggestion = getAutoSettlementSuggestion({
      memberBalances: summary?.memberBalances || [],
      expenses: (trip.expenses || []).map((exp) => ({ ...exp, splitType: exp.splitType })),
      settlements: (trip.settlements || []).map((s) => ({ ...s, status: 'completed' })),
      payerId: nextFromId,
      receiverId: nextToId
    });
    setAmount(suggestion.suggestedAmount > 0 ? suggestion.suggestedAmount.toFixed(2) : '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!fromId || !toId) {
      setError('Please select both payer and receiver.');
      return;
    }
    if (fromId === toId) {
      setError('Payer and receiver cannot be the same member.');
      return;
    }
    const parsedAmount = Number(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }

    const resultError = await onSaveSettlement({
      fromId,
      toId,
      amount: parsedAmount,
      paymentMethod,
      dateTime: dateTime || getCurrentDateTimeLocal(),
      note: note.trim()
    });

    if (resultError) {
      setError(resultError);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.16 }}
          className="relative z-10 w-full max-w-lg bg-white dark:bg-[#16181d] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-emerald-50/60 dark:bg-emerald-950/20">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-sm">
                <HandCoins size={20} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  Record Settlement Payment
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track who paid whom — balances update automatically.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Suggested Pending Transfers */}
            {pendingTransfers.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Quick Select Pending Transfer
                </p>
                <div className="flex flex-wrap gap-2">
                  {pendingTransfers.map((t, idx) => {
                    const isActive = fromId === t.fromId && toId === t.toId && Number(amount) === Number(t.amount);
                    return (
                      <button
                        key={`${t.fromId}_${t.toId}_${idx}`}
                        type="button"
                        onClick={() => handleSelectSuggestion(t)}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all',
                          isActive
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:border-emerald-500'
                        )}
                      >
                        <span>{t.fromName}</span>
                        <ArrowRight size={12} />
                        <span>{t.toName}</span>
                        <span className="font-mono font-black ml-0.5">{formatInr(t.amount)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {pendingTransfers.length === 0 && (summary?.expenseCount || 0) > 0 && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 size={16} /> All pending dues are already settled! You can still record an extra payment below.
              </div>
            )}

            {/* From & To */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Who Paid (From) *
                </label>
                <select
                  value={fromId}
                  onChange={(e) => {
                    const nextFromId = e.target.value;
                    let nextToId = toId;
                    if (nextToId === nextFromId) {
                      nextToId = members.find((m) => m.id !== nextFromId)?.id || '';
                    }
                    applyAutoFillForTempPair(nextFromId, nextToId);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Paid To (Receiver) *
                </label>
                <select
                  value={toId}
                  onChange={(e) => {
                    const nextToId = e.target.value;
                    let nextFromId = fromId;
                    if (nextFromId === nextToId) {
                      nextFromId = members.find((m) => m.id !== nextToId)?.id || '';
                    }
                    applyAutoFillForTempPair(nextFromId, nextToId);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Amount & Method */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Amount Paid *
                </label>
                <div className="relative">
                  <IndianRupee size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm font-bold font-mono text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Date & Note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Date & Time
                </label>
                <div className="relative">
                  <Clock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="datetime-local"
                    value={dateTime}
                    onChange={(e) => setDateTime(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Sent via GPay"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-400">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-emerald-500/20 disabled:opacity-60"
              >
                {isSaving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={15} />}
                {isSaving ? 'Saving...' : 'Mark as Paid'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default TempSettleUpModal;
