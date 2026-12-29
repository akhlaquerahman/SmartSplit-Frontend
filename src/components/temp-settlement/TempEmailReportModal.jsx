import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail,
  X,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
  FileText,
  Lock,
  Plus,
  Check,
  RotateCcw
} from 'lucide-react';
import api from '../../utils/api';
import {
  buildTempSettlementPdfDoc,
  getTempTripReportId
} from '../../utils/tempSettlementEngine';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const normalizeEmail = (val = '') => String(val || '').trim().toLowerCase();

const TempEmailReportModal = ({
  isOpen,
  onClose,
  trip,
  summary = {},
  ownerName,
  publicReportId = null
}) => {
  const tripId = trip?._id || trip?.id;
  const tripName = trip?.name || 'Temporary Trip';
  const resolvedReportId = publicReportId || getTempTripReportId(trip);
  const shareableReportUrl = `https://smartsplitakhlaque.vercel.app/report/${encodeURIComponent(resolvedReportId)}`;
  const senderName = ownerName || (publicReportId ? 'SmartSplit Shared Viewer' : 'SmartSplit User');
  const safeFileName = `SmartSplit_${tripName.replace(/[^a-zA-Z0-9_-]+/g, '_')}_Statement.pdf`;

  const totalSpent = Number(summary?.totalSpent || 0);
  const totalSettled = Number(summary?.totalSettled || 0);
  const totalToSettle = Number(summary?.totalToSettle || 0);
  const memberBalances = Array.isArray(summary?.memberBalances) ? summary.memberBalances : [];
  const settlementTransfers = Array.isArray(summary?.settlements) ? summary.settlements : [];
  const lockedSubject = `[SmartSplit] Financial Statement — ${tripName} | Report #${resolvedReportId} | Total ₹${totalSpent.toFixed(2)}`;

  const memberEmails = useMemo(
    () =>
      (trip?.members || [])
        .map((m, idx) => {
          const email = String(m.email || '').trim();
          if (!email) return null;
          return {
            id: m.id || `${email}-${idx}`,
            name: m.name || 'Member',
            email,
            key: normalizeEmail(email)
          };
        })
        .filter(Boolean),
    [trip?.members]
  );

  const [emailInput, setEmailInput] = useState('');
  const [selectedRecipients, setSelectedRecipients] = useState([]);
  const [deliveryStatus, setDeliveryStatus] = useState({});
  const [sendProgress, setSendProgress] = useState({ current: 0, total: 0 });
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  useEffect(() => {
    if (isOpen && trip) {
      setEmailInput('');
      setSelectedRecipients([]);
      setDeliveryStatus({});
      setSendProgress({ current: 0, total: 0 });
      setNote('');
      setStatusMessage(null);
    }
  }, [isOpen, tripId, tripName]);

  if (!isOpen || !trip) return null;

  const trimmedInput = emailInput.trim();
  const isInputValid = EMAIL_REGEX.test(trimmedInput);

  const handleToggleMember = (member) => {
    setStatusMessage(null);
    setDeliveryStatus((prev) => {
      const next = { ...prev };
      delete next[member.key];
      return next;
    });
    setSelectedRecipients((prev) => {
      const exists = prev.some((r) => r.key === member.key);
      if (exists) return prev.filter((r) => r.key !== member.key);
      return [
        ...prev,
        {
          id: member.id,
          email: member.email,
          key: member.key,
          name: member.name
        }
      ];
    });
  };

  const handleSelectAllMembers = () => {
    setStatusMessage(null);
    setDeliveryStatus({});
    setSelectedRecipients((prev) => {
      const map = new Map(prev.map((r) => [r.key, r]));
      memberEmails.forEach((m) =>
        map.set(m.key, {
          id: m.id,
          email: m.email,
          key: m.key,
          name: m.name
        })
      );
      return Array.from(map.values());
    });
  };

  const handleClearAllRecipients = () => {
    setSelectedRecipients([]);
    setDeliveryStatus({});
    setSendProgress({ current: 0, total: 0 });
    setStatusMessage(null);
  };

  const handleRemoveRecipient = (key) => {
    setSelectedRecipients((prev) => prev.filter((r) => r.key !== key));
    setDeliveryStatus((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleAddCustomEmail = () => {
    if (!trimmedInput || !isInputValid) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter a valid email address (e.g. name@example.com).'
      });
      return;
    }
    const key = normalizeEmail(trimmedInput);
    if (selectedRecipients.some((r) => r.key === key)) {
      setEmailInput('');
      setStatusMessage({
        type: 'error',
        text: `${trimmedInput} is already added in the recipient queue.`
      });
      return;
    }
    const matchedMember = memberEmails.find((m) => m.key === key);
    setSelectedRecipients((prev) => [
      ...prev,
      {
        id: matchedMember?.id || key,
        email: matchedMember?.email || trimmedInput,
        key,
        name: matchedMember?.name || null
      }
    ]);
    setEmailInput('');
    setStatusMessage(null);
  };

  const dispatchToBatch = async (recipients) => {
    if (!recipients.length) return;
    setIsSending(true);
    setStatusMessage(null);
    setSendProgress({ current: 0, total: recipients.length });

    const initialMap = {};
    recipients.forEach((r) => {
      initialMap[r.key] = { status: 'pending' };
    });
    setDeliveryStatus((prev) => ({ ...prev, ...initialMap }));

    let pdfBase64 = '';
    try {
      const doc = buildTempSettlementPdfDoc(trip, summary, ownerName);
      const rawDataUri = doc.output('datauristring');
      pdfBase64 = rawDataUri.includes('base64,')
        ? rawDataUri.slice(rawDataUri.indexOf('base64,') + 7)
        : rawDataUri;
    } catch (pdfErr) {
      console.error('Failed to generate temp PDF:', pdfErr);
      setIsSending(false);
      setStatusMessage({
        type: 'error',
        text: 'Failed to generate A4 PDF attachment. Please try again.'
      });
      return;
    }

    const endpoint = publicReportId
      ? `/temp-trips/report/${encodeURIComponent(publicReportId)}/send-email`
      : `/temp-trips/${tripId}/send-report-email`;

    let sentCount = 0;
    let failCount = 0;

    for (let idx = 0; idx < recipients.length; idx += 1) {
      const target = recipients[idx];
      setSendProgress({ current: idx + 1, total: recipients.length });
      setDeliveryStatus((prev) => ({
        ...prev,
        [target.key]: { status: 'sending' }
      }));

      try {
        await api.post(endpoint, {
          recipientEmail: target.email,
          note: note.trim(),
          pdfBase64
        });
        sentCount += 1;
        setDeliveryStatus((prev) => ({
          ...prev,
          [target.key]: { status: 'sent' }
        }));
      } catch (err) {
        failCount += 1;
        setDeliveryStatus((prev) => ({
          ...prev,
          [target.key]: {
            status: 'error',
            error: err.response?.data?.message || err.message || 'Failed to send email'
          }
        }));
      }

      if (idx < recipients.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }

    setIsSending(false);
    if (failCount === 0) {
      setStatusMessage({
        type: 'success',
        text:
          sentCount === 1
            ? `Verified PDF report emailed to ${recipients[0].name || recipients[0].email}!`
            : `Verified PDF report emailed to all ${sentCount} recipients!`
      });
      setTimeout(() => {
        onClose();
      }, 2200);
    } else if (sentCount > 0) {
      setStatusMessage({
        type: 'error',
        text: `Sent to ${sentCount} of ${recipients.length} recipients (${failCount} failed). Use Retry Failed below.`
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: `Failed to send to ${failCount === 1 ? recipients[0].email : `all ${failCount} recipients`}. Check the error badge below.`
      });
    }
  };

  const handleSendEmail = async (e) => {
    e.preventDefault();
    if (isSending) return;

    let batch = [...selectedRecipients];
    if (trimmedInput) {
      if (!isInputValid) {
        setStatusMessage({
          type: 'error',
          text: 'Please enter a valid email address (e.g. name@example.com).'
        });
        return;
      }
      const key = normalizeEmail(trimmedInput);
      if (!batch.some((r) => r.key === key)) {
        const matchedMember = memberEmails.find((m) => m.key === key);
        const newRecipient = {
          id: matchedMember?.id || key,
          email: matchedMember?.email || trimmedInput,
          key,
          name: matchedMember?.name || null
        };
        batch = [...batch, newRecipient];
        setSelectedRecipients(batch);
        setEmailInput('');
      }
    }

    if (batch.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Please select at least one trip member or enter a recipient email address.'
      });
      return;
    }

    await dispatchToBatch(batch);
  };

  const failedRecipients = selectedRecipients.filter(
    (r) => deliveryStatus[r.key]?.status === 'error'
  );
  const allMembersSelected =
    memberEmails.length > 0 &&
    memberEmails.every((m) => selectedRecipients.some((r) => r.key === m.key));
  const effectiveRecipientCount =
    selectedRecipients.length +
    (trimmedInput && isInputValid && !selectedRecipients.some((r) => r.key === normalizeEmail(trimmedInput)) ? 1 : 0);

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 14 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 w-full max-w-xl bg-white dark:bg-[#16181d] rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[94dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden"
        >
          {/* Fixed Header */}
          <div className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 bg-indigo-50/60 dark:bg-indigo-950/20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Mail size={18} strokeWidth={2.4} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight truncate">
                    Email Settlement Report
                  </h2>
                  <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                    Multi-Send Ready
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  Verified A4 PDF + enterprise HTML summary
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 sm:p-2 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSendEmail} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto thin-scrollbar px-4 sm:px-5 py-3.5 sm:py-4 space-y-3 sm:space-y-3.5 overscroll-contain">
              {/* Status Feedback */}
              {statusMessage && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2.5 border ${
                    statusMessage.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  )}
                  <span className="min-w-0 break-words">{statusMessage.text}</span>
                </div>
              )}

              {/* Recipient Email Input + Add */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Recipients <span className="text-rose-500">*</span>
                    {selectedRecipients.length > 0 && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-black normal-case">
                        {selectedRecipients.length} selected
                      </span>
                    )}
                  </label>
                  {trimmedInput && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isInputValid
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {isInputValid ? 'Valid email' : 'Invalid email'}
                    </span>
                  )}
                </div>

                <div className="flex items-stretch gap-1.5 sm:gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        setStatusMessage(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && trimmedInput) {
                          e.preventDefault();
                          handleAddCustomEmail();
                        }
                      }}
                      placeholder="Add email (e.g. member@gmail.com)"
                      className="w-full pl-9 pr-3 py-2.5 min-h-[42px] rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-700 text-[13px] sm:text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-indigo-500 transition-all"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCustomEmail}
                    disabled={!trimmedInput || !isInputValid || isSending}
                    className="px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                  >
                    <Plus size={13} strokeWidth={2.75} />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Multi-Select Trip Member Emails */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 inline-flex items-center gap-1.5">
                    <Users size={12} /> Select Trip Members
                  </p>
                  {memberEmails.length > 0 && (
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <button
                        type="button"
                        disabled={isSending || allMembersSelected}
                        onClick={handleSelectAllMembers}
                        className="text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-40 cursor-pointer"
                      >
                        Select All
                      </button>
                      {selectedRecipients.length > 0 && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700">|</span>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={handleClearAllRecipients}
                            className="text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer disabled:opacity-40"
                          >
                            Clear
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {memberEmails.length > 0 ? (
                  <div className="space-y-1.5 max-h-[144px] overflow-y-auto thin-scrollbar pr-0.5">
                    {memberEmails.map((m) => {
                      const isSelected = selectedRecipients.some((r) => r.key === m.key);
                      const dStatus = deliveryStatus[m.key]?.status;
                      const initial = (m.name || 'M').trim().charAt(0).toUpperCase();

                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={isSending}
                          onClick={() => handleToggleMember(m)}
                          className={`w-full px-2.5 py-2 rounded-xl text-left transition-all flex items-center justify-between gap-2.5 cursor-pointer border min-w-0 disabled:opacity-70 ${
                            dStatus === 'sent'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : dStatus === 'error'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                              : isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-slate-50 hover:bg-slate-100 dark:bg-[#0f1115] dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                isSelected || dStatus === 'sent'
                                  ? 'bg-white/20 text-white'
                                  : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                              }`}
                            >
                              {initial}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[11.5px] font-bold leading-tight truncate">{m.name}</p>
                              <p
                                className={`text-[10px] leading-tight truncate mt-0.5 ${
                                  isSelected || dStatus === 'sent' ? 'text-white/80' : 'text-slate-400'
                                }`}
                              >
                                {m.email}
                              </p>
                            </div>
                          </div>
                          {dStatus === 'sending' ? (
                            <Loader2 size={14} className="animate-spin shrink-0" />
                          ) : dStatus === 'sent' ? (
                            <CheckCircle2 size={14} className="text-white shrink-0" />
                          ) : dStatus === 'error' ? (
                            <AlertCircle size={14} className="text-rose-500 shrink-0" />
                          ) : isSelected ? (
                            <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                              <Check size={12} strokeWidth={3} className="text-white" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Tip: Save member emails under <strong>Members</strong> in the blue banner for 1-click multi-select.
                  </p>
                )}
              </div>

              {/* Dispatch Queue & Live Delivery Status */}
              {selectedRecipients.length > 0 && (
                <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Dispatch Queue ({selectedRecipients.length})
                    </span>
                    {failedRecipients.length > 0 && !isSending && (
                      <button
                        type="button"
                        onClick={() => dispatchToBatch(failedRecipients)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        <RotateCcw size={10} /> Retry Failed ({failedRecipients.length})
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-[82px] overflow-y-auto thin-scrollbar">
                    {selectedRecipients.map((r) => {
                      const info = deliveryStatus[r.key];
                      const st = info?.status;
                      return (
                        <span
                          key={r.key}
                          title={info?.error || r.email}
                          className={`inline-flex items-center gap-1 pl-2 pr-1.5 py-1 rounded-full text-[10px] font-bold border max-w-full ${
                            st === 'sent'
                              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : st === 'error'
                              ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                              : st === 'sending'
                              ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {st === 'sending' && <Loader2 size={10} className="animate-spin shrink-0" />}
                          {st === 'sent' && <CheckCircle2 size={10} className="shrink-0" />}
                          {st === 'error' && <AlertCircle size={10} className="shrink-0" />}
                          <span className="max-w-[160px] truncate">{r.name || r.email}</span>
                          {!isSending && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRecipient(r.key)}
                              className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                              aria-label={`Remove ${r.name || r.email}`}
                            >
                              <X size={10} strokeWidth={2.5} />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Server-Locked Verified Email Template Preview */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1115]/90 overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-100/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5 min-w-0">
                    <Lock size={11} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span className="truncate">Verified Email Template (Uneditable)</span>
                  </span>
                  <span className="text-[9px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 rounded-full shrink-0">
                    Server Locked
                  </span>
                </div>

                <div className="p-3.5 text-[11px] space-y-2 text-slate-700 dark:text-slate-300 max-h-[168px] overflow-y-auto thin-scrollbar">
                  <div className="pb-1.5 border-b border-slate-200/80 dark:border-slate-800">
                    <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">
                      Subject
                    </p>
                    <p className="text-[11px] font-bold text-slate-900 dark:text-white leading-snug break-words">
                      {lockedSubject}
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <p className="font-bold text-slate-900 dark:text-white">
                      Sent By: <span className="text-indigo-700 dark:text-indigo-400">{senderName}</span> (Verified)
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Trip: <strong className="text-slate-800 dark:text-slate-200">{tripName}</strong>{' '}
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">(#{resolvedReportId})</span>
                    </p>
                    <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      Total: ₹{totalSpent.toFixed(2)} | Settled: ₹{totalSettled.toFixed(2)} | Pending: ₹{totalToSettle.toFixed(2)}
                    </p>
                  </div>

                  {memberBalances.length > 0 && (
                    <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        Member Net Balances ({memberBalances.length})
                      </p>
                      <div className="space-y-0.5">
                        {memberBalances.map((m, idx) => {
                          const bal = Number(m.netBalance || 0);
                          return (
                            <div key={m.memberId || idx} className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold truncate">{m.name || 'Member'}</span>
                              <span
                                className={`font-mono font-bold shrink-0 ${
                                  bal > 0.005
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : bal < -0.005
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                {bal > 0.005
                                  ? `+₹${bal.toFixed(2)} (To receive)`
                                  : bal < -0.005
                                  ? `-₹${Math.abs(bal).toFixed(2)} (To pay)`
                                  : '₹0.00 (Settled)'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {settlementTransfers.length > 0 && (
                    <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                        Settlement Guide (Who Pays Whom)
                      </p>
                      <div className="space-y-0.5">
                        {settlementTransfers.map((t, idx) => (
                          <p key={idx} className="text-[11px] font-medium">
                            {t.fromName} → {t.toName}:{' '}
                            <strong className="text-slate-900 dark:text-white">
                              ₹{Number(t.amount || 0).toFixed(2)}
                            </strong>
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">
                      Shareable Report Link (No Login Required)
                    </p>
                    <p className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 break-all">
                      {shareableReportUrl}
                    </p>
                  </div>
                </div>
              </div>

              {/* Optional Personal Note */}
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  Optional Note <span className="text-slate-400 font-semibold normal-case">(Shown in email body)</span>
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Please clear pending dues by Friday..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-700 text-[13px] sm:text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-indigo-500 transition-all"
                />
              </div>

              {/* PDF Attachment Pill */}
              <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 text-[10px] font-black">
                    PDF
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-bold text-slate-800 dark:text-slate-100 truncate">{safeFileName}</p>
                    <p className="text-[10px] text-slate-400 inline-flex items-center gap-1 truncate">
                      <FileText size={10} /> Official Verified Statement (A4 PDF)
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 shrink-0">
                  Attached
                </span>
              </div>
            </div>

            {/* Pinned Footer */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-[#111318] flex items-center justify-end gap-2">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSending}
                  className="px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-bold bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSending || effectiveRecipientCount === 0}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-600/25 disabled:opacity-50 cursor-pointer active:scale-95 whitespace-nowrap"
                >
                  {isSending ? (
                    <>
                      <Loader2 size={14} className="animate-spin shrink-0" />
                      <span>
                        Sending {sendProgress.current}/{sendProgress.total}...
                      </span>
                    </>
                  ) : (
                    <>
                      <Send size={14} className="shrink-0" />
                      <span>
                        {effectiveRecipientCount > 1
                          ? `Send to ${effectiveRecipientCount} Recipients`
                          : 'Send PDF'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default TempEmailReportModal;
