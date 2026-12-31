import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Send,
  CheckCircle2,
  AlertCircle,
  Download,
  Loader2,
  Users,
  Phone,
  Lock,
  ExternalLink,
  Plus,
  Check,
  RotateCcw
} from 'lucide-react';
import api from '../../utils/api';
import { generateWhatsAppStatementImage } from '../../utils/whatsappReportImage';
import {
  formatInr,
  getTempTripReportId,
  buildWhatsAppSummaryText
} from '../../utils/tempSettlementEngine';

const WhatsAppBrandIcon = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
);

const COUNTRY_CODES = [
  { code: '+91', label: 'IN (+91)' },
  { code: '+1', label: 'US/CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+61', label: 'AU (+61)' },
  { code: '+65', label: 'SG (+65)' },
  { code: '+49', label: 'DE (+49)' }
];

const formatDigitsForWaMe = (rawPhone, countryCode) => {
  const cleaned = String(rawPhone || '').trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned.slice(1).replace(/\D/g, '');
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  const ccDigits = String(countryCode || '+91').replace(/\D/g, '') || '91';
  if (digits.length === 10) return `${ccDigits}${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `${ccDigits}${digits.slice(1)}`;
  return digits;
};

const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const TempWhatsAppReportModal = ({
  isOpen,
  onClose,
  trip,
  summary,
  currentUser,
  publicReportId = null
}) => {
  const navigate = useNavigate();
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [selectedRecipients, setSelectedRecipients] = useState([]);
  const [deliveryStatus, setDeliveryStatus] = useState({});
  const [sendProgress, setSendProgress] = useState({ current: 0, total: 0 });
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [gatewayStatus, setGatewayStatus] = useState({
    loading: true,
    connected: false,
    configured: false,
    status: 'connecting',
    hasSavedSession: false,
    wakingUp: false
  });

  const tripId = trip?._id || trip?.id;
  const reportId = trip ? getTempTripReportId(trip) : '';
  const senderName = currentUser?.name || 'SmartSplit User';
  const isSystemAdmin = currentUser?.role === 'admin';

  const memberPhones = useMemo(
    () =>
      (trip?.members || []).filter((m) => (m.phone || '').trim().length > 0),
    [trip?.members]
  );

  useEffect(() => {
    if (!isOpen) return;
    setStatusMessage(null);
    setNote('');
    setSelectedRecipients([]);
    setDeliveryStatus({});
    setSendProgress({ current: 0, total: 0 });
    setPhoneNumber('');
    let active = true;
    let pollTimer = null;

    const checkStatus = async (isInitial = false) => {
      if (isInitial) {
        setGatewayStatus((prev) => ({ ...prev, loading: true }));
      }
      try {
        const { data } = await api.get('/groups/whatsapp-status', { timeout: 12000 });
        if (!active) return;
        const connected = Boolean(data?.connected);
        const rawStatus = data?.status || (connected ? 'connected' : 'disconnected');
        const hasSavedSession = Boolean(data?.hasSavedSession);
        const wakingUp = Boolean(data?.wakingUp);

        setGatewayStatus({
          loading: false,
          connected,
          configured: Boolean(data?.configured),
          status: rawStatus,
          hasSavedSession,
          wakingUp
        });

        if (!connected && (rawStatus === 'connecting' || hasSavedSession || wakingUp || !data?.configured)) {
          pollTimer = setTimeout(() => checkStatus(false), wakingUp ? 2500 : 2000);
        }
      } catch (err) {
        if (!active) return;
        const statusCode = err?.response?.status;
        const isTimeoutOrNetwork = !statusCode || [502, 503, 504].includes(statusCode);
        setGatewayStatus({
          loading: false,
          connected: false,
          configured: isTimeoutOrNetwork,
          status: isTimeoutOrNetwork ? 'connecting' : 'error',
          hasSavedSession: isTimeoutOrNetwork,
          wakingUp: isTimeoutOrNetwork
        });
        if (statusCode !== 404) {
          pollTimer = setTimeout(() => checkStatus(false), 2500);
        }
      }
    };

    checkStatus(true);
    return () => {
      active = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [isOpen]);

  if (!isOpen || !trip || !summary) return null;

  const buildImageBlob = async () => {
    const memberMap = (trip.members || []).reduce((acc, m) => {
      acc[m.id] = { _id: m.id, name: m.name, phone: m.phone || '', email: m.email || '' };
      return acc;
    }, {});

    const adaptedGroup = {
      _id: tripId,
      name: trip.name,
      members: (trip.members || []).map((m) => ({ user: memberMap[m.id], role: 'member' })),
      createdAt: trip.createdAt
    };

    const adaptedSummary = {
      totalExpense: summary.totalSpent,
      totalOwed: summary.totalToSettle,
      memberBalances: (summary.memberBalances || []).map((m) => ({
        user: memberMap[m.memberId] || { _id: m.memberId, name: m.name },
        totalPaid: m.totalPaid,
        totalShare: m.totalShare,
        settlementPaid: m.settledPaid || 0,
        settlementReceived: m.settledReceived || 0,
        netBalance: m.netBalance
      }))
    };

    const adaptedExpenses = (trip.expenses || []).map((e) => ({
      _id: e.id,
      description: e.location ? `${e.description} (${e.location})` : e.description,
      amount: e.amount,
      category: e.category || 'General',
      paidBy: memberMap[e.paidBy] || { name: 'Member' },
      date: e.dateTime,
      createdAt: e.createdAt || e.dateTime,
      participants: (e.participants || []).map((id) => memberMap[id]).filter(Boolean)
    }));

    const adaptedSettlements = (trip.settlements || []).map((s) => ({
      _id: s.id,
      payerId: memberMap[s.fromId] || { name: 'Member' },
      receiverId: memberMap[s.toId] || { name: 'Member' },
      amount: s.amount,
      paymentType: s.paymentMethod || 'UPI',
      status: 'completed',
      createdAt: s.dateTime || s.createdAt
    }));

    return generateWhatsAppStatementImage({
      group: adaptedGroup,
      expenses: adaptedExpenses,
      settlements: adaptedSettlements,
      summary: adaptedSummary,
      currentBalance: 0,
      hasCurrentMember: false,
      reportId,
      totalSettledAmount: summary.totalSettled || 0
    });
  };

  const handleDownloadPng = async () => {
    setIsDownloadingPng(true);
    setStatusMessage(null);
    try {
      const { imageUrl } = await buildImageBlob();
      const link = document.createElement('a');
      link.href = imageUrl;
      link.download = `SmartSplit_${(trip.name || 'Temp_Trip').replace(/[^a-zA-Z0-9_-]+/g, '_')}_Report.png`;
      link.click();
    } catch (err) {
      setStatusMessage({ type: 'error', text: err?.message || 'Could not generate report PNG.' });
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleOpenWhatsAppWeb = () => {
    const baseText = buildWhatsAppSummaryText(trip, summary);
    const fullText = note.trim() ? `${baseText}\n\nNote: ${note.trim()}` : baseText;
    const digits = formatDigitsForWaMe(phoneNumber, countryCode);
    const url = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(fullText)}`
      : `https://wa.me/?text=${encodeURIComponent(fullText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const normalizeDigitsToE164 = (raw, cc) => {
    const d = formatDigitsForWaMe(raw, cc);
    return d ? `+${d}` : '';
  };

  const handleToggleTempMember = (member) => {
    const e164 = normalizeDigitsToE164(member.phone, countryCode);
    if (!e164 || !/^\+[1-9]\d{7,14}$/.test(e164)) return;
    setStatusMessage(null);
    setDeliveryStatus((prev) => {
      const next = { ...prev };
      delete next[e164];
      return next;
    });
    setSelectedRecipients((prev) => {
      if (prev.some((r) => r.e164 === e164)) return prev.filter((r) => r.e164 !== e164);
      return [...prev, { id: member.id, e164, rawPhone: member.phone, countryCode, name: member.name }];
    });
  };

  const handleSelectAllTempMembers = () => {
    setStatusMessage(null);
    setDeliveryStatus({});
    const valid = memberPhones
      .map((m) => ({
        id: m.id,
        e164: normalizeDigitsToE164(m.phone, countryCode),
        rawPhone: m.phone,
        countryCode,
        name: m.name
      }))
      .filter((r) => /^\+[1-9]\d{7,14}$/.test(r.e164));
    setSelectedRecipients((prev) => {
      const map = new Map(prev.map((r) => [r.e164, r]));
      valid.forEach((r) => map.set(r.e164, r));
      return Array.from(map.values());
    });
  };

  const handleAddTempCustomNumber = () => {
    const e164 = normalizeDigitsToE164(phoneNumber, countryCode);
    if (!phoneNumber.trim() || !/^\+[1-9]\d{7,14}$/.test(e164)) {
      setStatusMessage({ type: 'error', text: 'Enter a valid WhatsApp number (e.g. 9876543210).' });
      return;
    }
    if (selectedRecipients.some((r) => r.e164 === e164)) {
      setPhoneNumber('');
      setStatusMessage({ type: 'error', text: `${e164} is already in the queue.` });
      return;
    }
    const matched = memberPhones.find((m) => normalizeDigitsToE164(m.phone, countryCode) === e164);
    setSelectedRecipients((prev) => [
      ...prev,
      { id: matched?.id || e164, e164, rawPhone: phoneNumber.trim(), countryCode, name: matched?.name || null }
    ]);
    setPhoneNumber('');
    setStatusMessage(null);
  };

  const dispatchTempBatch = async (recipients) => {
    if (!recipients.length) return;
    setIsSending(true);
    setStatusMessage(null);
    setSendProgress({ current: 0, total: recipients.length });

    let imageBase64 = '';
    try {
      const { blob } = await buildImageBlob();
      imageBase64 = await blobToBase64(blob);
    } catch (err) {
      setIsSending(false);
      setStatusMessage({ type: 'error', text: err?.message || 'Could not generate report image.' });
      return;
    }

    const endpoint = publicReportId
      ? `/temp-trips/report/${encodeURIComponent(publicReportId)}/send-whatsapp`
      : `/temp-trips/${tripId}/send-report-whatsapp`;

    let sentCount = 0;
    let failCount = 0;

    for (let idx = 0; idx < recipients.length; idx += 1) {
      const target = recipients[idx];
      setSendProgress({ current: idx + 1, total: recipients.length });
      setDeliveryStatus((prev) => ({ ...prev, [target.e164]: { status: 'sending' } }));

      try {
        await api.post(endpoint, {
          phoneNumber: target.rawPhone || target.e164,
          countryCode: target.countryCode || countryCode,
          note: note.trim(),
          imageBase64
        });
        sentCount += 1;
        setDeliveryStatus((prev) => ({ ...prev, [target.e164]: { status: 'sent' } }));
      } catch (err) {
        failCount += 1;
        setDeliveryStatus((prev) => ({
          ...prev,
          [target.e164]: { status: 'error', error: err.response?.data?.message || err.message || 'Failed' }
        }));
      }

      if (idx < recipients.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }

    setIsSending(false);
    if (failCount === 0) {
      setStatusMessage({
        type: 'success',
        text: sentCount === 1
          ? `Report delivered to ${recipients[0].name || recipients[0].e164} on WhatsApp!`
          : `Report delivered to all ${sentCount} recipients on WhatsApp!`
      });
    } else if (sentCount > 0) {
      setStatusMessage({
        type: 'error',
        text: `Delivered to ${sentCount} of ${recipients.length} (${failCount} failed). Use Retry Failed below.`
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: `Failed to deliver to ${failCount === 1 ? recipients[0].e164 : `all ${failCount} recipients`}.`
      });
    }
  };

  const handleSendDirect = async (e) => {
    e.preventDefault();
    if (isSending) return;

    let batch = [...selectedRecipients];
    if (phoneNumber.trim()) {
      const e164 = normalizeDigitsToE164(phoneNumber, countryCode);
      if (!/^\+[1-9]\d{7,14}$/.test(e164)) {
        setStatusMessage({ type: 'error', text: 'Please enter a valid WhatsApp number.' });
        return;
      }
      if (!batch.some((r) => r.e164 === e164)) {
        const matched = memberPhones.find((m) => normalizeDigitsToE164(m.phone, countryCode) === e164);
        batch.push({ id: matched?.id || e164, e164, rawPhone: phoneNumber.trim(), countryCode, name: matched?.name || null });
        setSelectedRecipients(batch);
        setPhoneNumber('');
      }
    }

    if (batch.length === 0) {
      setStatusMessage({ type: 'error', text: 'Select at least one member or enter a WhatsApp number.' });
      return;
    }

    await dispatchTempBatch(batch);
  };

  const failedTempRecipients = selectedRecipients.filter((r) => deliveryStatus[r.e164]?.status === 'error');
  const typedE164 = normalizeDigitsToE164(phoneNumber, countryCode);
  const typedValid = /^\+[1-9]\d{7,14}$/.test(typedE164);
  const effectiveTempCount =
    selectedRecipients.length +
    (phoneNumber.trim() && typedValid && !selectedRecipients.some((r) => r.e164 === typedE164) ? 1 : 0);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto" onClick={onClose}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl bg-white dark:bg-[#16181d] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <WhatsAppBrandIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    Send Report on WhatsApp
                  </h2>
                  {!gatewayStatus.loading && (() => {
                    const isReconnecting =
                      !gatewayStatus.connected &&
                      (gatewayStatus.status === 'connecting' ||
                        gatewayStatus.hasSavedSession ||
                        gatewayStatus.wakingUp);
                    return (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border inline-flex items-center gap-1 ${
                          gatewayStatus.connected
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                            : isReconnecting
                            ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30'
                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                        }`}
                      >
                        {isReconnecting && <Loader2 size={9} className="animate-spin" />}
                        {gatewayStatus.connected
                          ? 'Gateway Online'
                          : isReconnecting
                          ? 'Connecting...'
                          : 'Gateway Offline'}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enter any member&apos;s WhatsApp number to send the settlement report.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>

          {/* Scrollable Body */}
          <form onSubmit={handleSendDirect} className="p-6 space-y-4 overflow-y-auto thin-scrollbar">
            {/* Auto-Connecting / Render Wake-Up Notice */}
            {!gatewayStatus.loading &&
              !gatewayStatus.connected &&
              (gatewayStatus.status === 'connecting' ||
                gatewayStatus.hasSavedSession ||
                gatewayStatus.wakingUp) && (
              <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center gap-2.5">
                <Loader2 size={16} className="text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
                <div>
                  <p className="text-xs font-black text-blue-800 dark:text-blue-200">
                    {gatewayStatus.wakingUp
                      ? 'Waking Up WhatsApp Server...'
                      : 'Auto-Connecting Linked WhatsApp...'}
                  </p>
                  <p className="text-[11px] text-blue-700/90 dark:text-blue-300/80">
                    {gatewayStatus.wakingUp
                      ? 'Render WhatsApp service is starting up (15–30s). It will unlock automatically — no refresh needed.'
                      : 'Restoring your saved session automatically. This takes a couple seconds.'}
                  </p>
                </div>
              </div>
            )}

            {/* Offline Notice */}
            {!gatewayStatus.loading && !gatewayStatus.connected && !(gatewayStatus.status === 'connecting' || gatewayStatus.hasSavedSession) && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-black text-amber-800 dark:text-amber-200">
                      WhatsApp Gateway Offline
                    </p>
                    <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80">
                      You can still click <strong>Open WhatsApp</strong> below to send directly to the entered number.
                    </p>
                  </div>
                </div>
                {isSystemAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate('/admin/whatsapp');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black inline-flex items-center gap-1 shrink-0"
                  >
                    Admin Setup <ExternalLink size={11} />
                  </button>
                )}
              </div>
            )}

            {/* Country Code + Number Input (+ Add to Queue) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Recipients *
                  {selectedRecipients.length > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[9.5px] normal-case">
                      {selectedRecipients.length} selected
                    </span>
                  )}
                </label>
              </div>
              <div className="flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-28 sm:w-32 px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
                <div className="relative flex-1 min-w-0">
                  <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      setStatusMessage(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && phoneNumber.trim()) {
                        e.preventDefault();
                        handleAddTempCustomNumber();
                      }
                    }}
                    placeholder="Add WhatsApp no. (e.g. 9876543210)"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddTempCustomNumber}
                  disabled={!phoneNumber.trim() || !typedValid || isSending}
                  className="px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus size={13} strokeWidth={2.75} /> Add
                </button>
              </div>
            </div>

            {/* Multi-Select Member Pills */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 inline-flex items-center gap-1.5">
                  <Users size={12} /> Select Trip Members:
                </p>
                {memberPhones.length > 0 && (
                  <div className="flex items-center gap-2 text-[10px] font-bold">
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={handleSelectAllTempMembers}
                      className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    {selectedRecipients.length > 0 && (
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => { setSelectedRecipients([]); setDeliveryStatus({}); setStatusMessage(null); }}
                        className="text-slate-500 hover:text-rose-500 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>
              {memberPhones.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {memberPhones.map((m) => {
                    const e164 = normalizeDigitsToE164(m.phone, countryCode);
                    const isSelected = selectedRecipients.some((r) => r.e164 === e164);
                    const dStatus = deliveryStatus[e164]?.status;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isSending}
                        onClick={() => handleToggleTempMember(m)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1 cursor-pointer ${
                          dStatus === 'error'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                            : isSelected
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {dStatus === 'sending' ? (
                          <Loader2 size={11} className="animate-spin" />
                        ) : isSelected ? (
                          <Check size={11} strokeWidth={3} />
                        ) : null}
                        {m.name} <span className="opacity-75 font-normal font-mono text-[10px]">({m.phone})</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Tip: Save member WhatsApp numbers under <strong>Members</strong> in the blue banner for 1-click multi-select.
                </p>
              )}
            </div>

            {/* Dispatch Queue */}
            {selectedRecipients.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1115] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Dispatch Queue ({selectedRecipients.length})
                  </span>
                  {failedTempRecipients.length > 0 && !isSending && (
                    <button
                      type="button"
                      onClick={() => dispatchTempBatch(failedTempRecipients)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      <RotateCcw size={10} /> Retry Failed ({failedTempRecipients.length})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedRecipients.map((r) => {
                    const st = deliveryStatus[r.e164]?.status;
                    return (
                      <span
                        key={r.e164}
                        title={deliveryStatus[r.e164]?.error || r.e164}
                        className={`inline-flex items-center gap-1 pl-2 pr-1.5 py-1 rounded-full text-[10px] font-bold border ${
                          st === 'sent'
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : st === 'error'
                            ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                            : st === 'sending'
                            ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {st === 'sending' && <Loader2 size={10} className="animate-spin" />}
                        {st === 'sent' && <CheckCircle2 size={10} />}
                        {st === 'error' && <AlertCircle size={10} />}
                        <span>{r.name || r.e164}</span>
                        {!isSending && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRecipients((prev) => prev.filter((item) => item.e164 !== r.e164));
                              setDeliveryStatus((prev) => {
                                const next = { ...prev };
                                delete next[r.e164];
                                return next;
                              });
                            }}
                            className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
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

            {/* Verified Message Preview */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1115] overflow-hidden">
              <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                  <Lock size={11} /> Verified Message Header &amp; Balances
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                  Auto-Verified
                </span>
              </div>
              <div className="p-3.5 text-xs space-y-1.5 text-slate-700 dark:text-slate-300 max-h-40 overflow-y-auto thin-scrollbar">
                <p><strong>Sent By:</strong> {senderName}</p>
                <p><strong>Trip:</strong> {trip.name} <span className="font-mono text-slate-400">({reportId})</span></p>
                <p className="text-slate-500 dark:text-slate-400">
                  Total: {formatInr(summary.totalSpent)} | Settled: {formatInr(summary.totalSettled || 0)} | Pending: {formatInr(summary.totalToSettle || 0)}
                </p>
                <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Member Net Balances</p>
                  {summary.memberBalances.map((m) => (
                    <div key={m.memberId} className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold">{m.name}</span>
                      <span className={`font-mono font-bold ${m.netBalance > 0.01 ? 'text-emerald-600 dark:text-emerald-400' : m.netBalance < -0.01 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                        {m.netBalance > 0.01 ? `+${formatInr(m.netBalance)} (To receive)` : m.netBalance < -0.01 ? `-${formatInr(Math.abs(m.netBalance))} (To pay)` : 'Settled'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Note */}
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Optional Note
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Please clear pending dues by Sunday."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-500"
              />
            </div>

            {statusMessage && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                {statusMessage.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                {statusMessage.text}
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={isDownloadingPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold disabled:opacity-50"
              >
                {isDownloadingPng ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                Download PNG
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenWhatsAppWeb}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-black"
                >
                  <ExternalLink size={13} /> Open WhatsApp
                </button>

                <button
                  type="submit"
                  disabled={isSending || !gatewayStatus.connected || effectiveTempCount === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  {isSending
                    ? `Sending ${sendProgress.current}/${sendProgress.total}...`
                    : effectiveTempCount > 1
                    ? `Send to ${effectiveTempCount} Recipients`
                    : 'Send on WhatsApp'}
                </button>
              </div>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default TempWhatsAppReportModal;
