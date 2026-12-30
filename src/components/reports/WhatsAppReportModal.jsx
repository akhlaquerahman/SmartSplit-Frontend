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
  ShieldCheck,
  Lock,
  ExternalLink,
  Plus,
  Check,
  RotateCcw
} from 'lucide-react';
import api from '../../utils/api';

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

const formatE164Preview = (rawPhone, countryCode) => {
  const cleaned = String(rawPhone || '').trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  const ccDigits = String(countryCode || '+91').replace(/\D/g, '') || '91';
  if (digits.length === 10) return `+${ccDigits}${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+${ccDigits}${digits.slice(1)}`;
  return `+${digits}`;
};

const computeSettlementTransfers = (memberBalances = []) => {
  const creditors = [];
  const debtors = [];

  memberBalances.forEach((m) => {
    const name = m.user?.name || 'Member';
    const cents = Math.round((Number(m.netBalance) || 0) * 100);
    if (cents > 0) creditors.push({ name, cents });
    else if (cents < 0) debtors.push({ name, cents: Math.abs(cents) });
  });

  creditors.sort((a, b) => b.cents - a.cents);
  debtors.sort((a, b) => b.cents - a.cents);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amountCents = Math.min(debtors[i].cents, creditors[j].cents);
    if (amountCents > 0) {
      transfers.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount: (amountCents / 100).toFixed(2)
      });
    }
    debtors[i].cents -= amountCents;
    creditors[j].cents -= amountCents;
    if (debtors[i].cents === 0) i += 1;
    if (creditors[j].cents === 0) j += 1;
  }

  return transfers;
};

const WhatsAppReportModal = ({
  modalData,
  onClose,
  group,
  summary = {},
  totalSettledAmount = 0,
  currentUser = null,
  publicReportId = null
}) => {
  const navigate = useNavigate();
  const members = group?.members || [];
  const groupName = group?.name || 'Group';
  const reportId = modalData?.reportId || publicReportId || group?.reportId || 'SSR-REPORT';
  const shareableReportUrl = `https://smartsplitakhlaque.vercel.app/report/${encodeURIComponent(reportId)}`;
  const senderName = currentUser?.name || 'SmartSplit User';
  const isSystemAdmin = currentUser?.role === 'admin';

  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  // Selected recipients: [{ id, e164, rawPhone, countryCode, name }]
  const [selectedRecipients, setSelectedRecipients] = useState([]);
  // Per-recipient dispatch status map: { [e164]: { status: 'pending'|'sending'|'sent'|'error', error?: string, messageId?: string } }
  const [deliveryStatus, setDeliveryStatus] = useState({});
  const [sendProgress, setSendProgress] = useState({ current: 0, total: 0 });
  const [note, setNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [gatewayStatus, setGatewayStatus] = useState({
    loading: true,
    configured: true,
    connected: false,
    status: 'connecting',
    hasSavedSession: false,
    wakingUp: false,
    isRemoteBridge: false,
    provider: null,
    unreachableReason: null
  });

  const memberPhones = useMemo(() => {
    return members
      .map((m) => {
        const u = m.user || {};
        const phone = (u.mobile || u.mobileNumber || u.phone || '').trim();
        if (!phone) return null;
        return {
          id: u._id || m._id || u.name,
          name: u.name || 'Member',
          phone
        };
      })
      .filter(Boolean);
  }, [members]);

  const memberBalances = useMemo(() => {
    return Array.isArray(summary?.memberBalances) ? summary.memberBalances : [];
  }, [summary?.memberBalances]);

  const settlementTransfers = useMemo(() => {
    return computeSettlementTransfers(memberBalances);
  }, [memberBalances]);

  useEffect(() => {
    if (!modalData) return;
    setNote('');
    setStatusMessage(null);
    setSelectedRecipients([]);
    setDeliveryStatus({});
    setSendProgress({ current: 0, total: 0 });
    setPhoneNumber('');

    let active = true;
    let pollTimer = null;

    const checkGateway = async (isInitial = false) => {
      if (isInitial) {
        setGatewayStatus((prev) => ({
          ...prev,
          loading: true,
          unreachableReason: null
        }));
      }

      try {
        const res = await api.get('/groups/whatsapp-status', { timeout: 12000 });
        if (!active) return;
        const data = res.data || {};
        const connected = Boolean(data.connected);
        const rawStatus = data.status || (connected ? 'connected' : 'disconnected');
        const hasSavedSession = Boolean(data.hasSavedSession);
        const wakingUp = Boolean(data.wakingUp);
        const isRemoteBridge = Boolean(data.isRemoteBridge);

        setGatewayStatus({
          loading: false,
          configured: Boolean(data.configured),
          connected,
          status: rawStatus,
          hasSavedSession,
          wakingUp,
          isRemoteBridge,
          provider: data.provider || null,
          unreachableReason: null
        });

        // Auto-poll every 2s until connected so saved sessions & sleeping Render instances flip online automatically
        const shouldPoll =
          !connected &&
          (rawStatus === 'connecting' || hasSavedSession || wakingUp || !data.configured);
        if (shouldPoll) {
          pollTimer = setTimeout(() => checkGateway(false), wakingUp ? 2500 : 2000);
        }
      } catch (err) {
        if (!active) return;
        const statusCode = err?.response?.status;
        const isTimeoutOrNetwork = !statusCode || [502, 503, 504].includes(statusCode);
        setGatewayStatus({
          loading: false,
          configured: isTimeoutOrNetwork,
          connected: false,
          status: isTimeoutOrNetwork ? 'connecting' : 'error',
          hasSavedSession: isTimeoutOrNetwork,
          wakingUp: isTimeoutOrNetwork,
          isRemoteBridge: false,
          provider: null,
          unreachableReason:
            statusCode === 404
              ? 'Backend WhatsApp API route returned 404. Please restart the Backend server.'
              : null
        });

        if (statusCode !== 404) {
          pollTimer = setTimeout(() => checkGateway(false), 2500);
        }
      }
    };

    checkGateway(true);

    return () => {
      active = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [modalData]);

  if (!modalData || !group) return null;

  const formattedTarget = formatE164Preview(phoneNumber, countryCode);
  const isTargetValid = /^\+[1-9]\d{7,14}$/.test(formattedTarget);

  const handleDownloadImageFile = () => {
    if (!modalData?.imageUrl) return;
    const a = document.createElement('a');
    a.href = modalData.imageUrl;
    a.download = modalData.fileName || 'SmartSplit_Report.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleToggleMember = (member) => {
    const e164 = formatE164Preview(member.phone, countryCode);
    if (!e164 || !/^\+[1-9]\d{7,14}$/.test(e164)) return;
    setStatusMessage(null);
    setDeliveryStatus((prev) => {
      const next = { ...prev };
      delete next[e164];
      return next;
    });
    setSelectedRecipients((prev) => {
      const exists = prev.some((r) => r.e164 === e164);
      if (exists) return prev.filter((r) => r.e164 !== e164);
      return [
        ...prev,
        {
          id: member.id,
          e164,
          rawPhone: member.phone,
          countryCode,
          name: member.name
        }
      ];
    });
  };

  const handleSelectAllMembers = () => {
    setStatusMessage(null);
    setDeliveryStatus({});
    const validMembers = memberPhones
      .map((m) => ({
        id: m.id,
        e164: formatE164Preview(m.phone, countryCode),
        rawPhone: m.phone,
        countryCode,
        name: m.name
      }))
      .filter((r) => /^\+[1-9]\d{7,14}$/.test(r.e164));

    setSelectedRecipients((prev) => {
      const map = new Map(prev.map((r) => [r.e164, r]));
      validMembers.forEach((r) => map.set(r.e164, r));
      return Array.from(map.values());
    });
  };

  const handleClearAllRecipients = () => {
    setSelectedRecipients([]);
    setDeliveryStatus({});
    setSendProgress({ current: 0, total: 0 });
    setStatusMessage(null);
  };

  const handleRemoveRecipient = (e164) => {
    setSelectedRecipients((prev) => prev.filter((r) => r.e164 !== e164));
    setDeliveryStatus((prev) => {
      const next = { ...prev };
      delete next[e164];
      return next;
    });
  };

  const handleAddCustomNumber = () => {
    const trimmed = phoneNumber.trim();
    if (!trimmed || !isTargetValid) {
      setStatusMessage({
        type: 'error',
        text: 'Enter a valid 10-digit WhatsApp number or full international number (e.g. +91 9876543210).'
      });
      return;
    }
    const alreadyAdded = selectedRecipients.some((r) => r.e164 === formattedTarget);
    if (alreadyAdded) {
      setPhoneNumber('');
      setStatusMessage({
        type: 'error',
        text: `${formattedTarget} is already added in the recipient list.`
      });
      return;
    }
    const matchedMember = memberPhones.find(
      (m) => formatE164Preview(m.phone, countryCode) === formattedTarget
    );
    setSelectedRecipients((prev) => [
      ...prev,
      {
        id: matchedMember?.id || formattedTarget,
        e164: formattedTarget,
        rawPhone: trimmed,
        countryCode,
        name: matchedMember?.name || null
      }
    ]);
    setPhoneNumber('');
    setStatusMessage(null);
  };

  const dispatchToBatch = async (recipients) => {
    if (!recipients.length) return;
    setIsSending(true);
    setStatusMessage(null);
    setSendProgress({ current: 0, total: recipients.length });

    const initialMap = {};
    recipients.forEach((r) => {
      initialMap[r.e164] = { status: 'pending' };
    });
    setDeliveryStatus((prev) => ({ ...prev, ...initialMap }));

    const endpoint = publicReportId
      ? `/groups/report/${encodeURIComponent(publicReportId)}/send-whatsapp`
      : `/groups/${group._id}/send-report-whatsapp`;

    let sentCount = 0;
    let failCount = 0;

    for (let idx = 0; idx < recipients.length; idx += 1) {
      const target = recipients[idx];
      setSendProgress({ current: idx + 1, total: recipients.length });
      setDeliveryStatus((prev) => ({
        ...prev,
        [target.e164]: { status: 'sending' }
      }));

      try {
        const response = await api.post(endpoint, {
          phoneNumber: target.rawPhone || target.e164,
          countryCode: target.countryCode || countryCode,
          note: note.trim(),
          imageBase64: modalData.imageUrl,
          reportId
        });
        sentCount += 1;
        setDeliveryStatus((prev) => ({
          ...prev,
          [target.e164]: {
            status: 'sent',
            messageId: response.data?.messageId || null
          }
        }));
      } catch (err) {
        failCount += 1;
        const errData = err.response?.data || {};
        setDeliveryStatus((prev) => ({
          ...prev,
          [target.e164]: {
            status: 'error',
            error: errData.message || err.message || 'Failed to deliver'
          }
        }));
      }

      // Brief polite spacing between rapid multi-recipient Baileys sends
      if (idx < recipients.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }

    setIsSending(false);
    if (failCount === 0) {
      setStatusMessage({
        type: 'success',
        text:
          sentCount === 1
            ? `Report image delivered to ${recipients[0].name || recipients[0].e164} on WhatsApp!`
            : `Report image delivered to all ${sentCount} recipients on WhatsApp!`
      });
    } else if (sentCount > 0) {
      setStatusMessage({
        type: 'error',
        text: `Delivered to ${sentCount} of ${recipients.length} recipients (${failCount} failed). Use Retry Failed below.`
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: `Failed to deliver to ${failCount === 1 ? recipients[0].e164 : `all ${failCount} recipients`}. Check the error badge below.`
      });
    }
  };

  const handleSendWhatsApp = async (e) => {
    e.preventDefault();
    if (isSending) return;

    // Build effective batch (include typed valid number if user forgot to click "+ Add")
    let batch = [...selectedRecipients];
    if (phoneNumber.trim()) {
      if (!isTargetValid) {
        setStatusMessage({
          type: 'error',
          text: 'Please enter a valid 10-digit WhatsApp number or full international number (e.g. +91 9876543210).'
        });
        return;
      }
      if (!batch.some((r) => r.e164 === formattedTarget)) {
        const matchedMember = memberPhones.find(
          (m) => formatE164Preview(m.phone, countryCode) === formattedTarget
        );
        const newRecipient = {
          id: matchedMember?.id || formattedTarget,
          e164: formattedTarget,
          rawPhone: phoneNumber.trim(),
          countryCode,
          name: matchedMember?.name || null
        };
        batch = [...batch, newRecipient];
        setSelectedRecipients(batch);
        setPhoneNumber('');
      }
    }

    if (batch.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'Please select at least one group member or enter a WhatsApp number.'
      });
      return;
    }

    await dispatchToBatch(batch);
  };

  const failedRecipients = selectedRecipients.filter(
    (r) => deliveryStatus[r.e164]?.status === 'error'
  );
  const allMembersSelected =
    memberPhones.length > 0 &&
    memberPhones.every((m) =>
      selectedRecipients.some((r) => r.e164 === formatE164Preview(m.phone, countryCode))
    );
  const effectiveRecipientCount =
    selectedRecipients.length +
    (phoneNumber.trim() && isTargetValid && !selectedRecipients.some((r) => r.e164 === formattedTarget) ? 1 : 0);

  const isGatewayReady = gatewayStatus.configured && gatewayStatus.connected;
  const isGatewayReconnecting =
    !isGatewayReady &&
    !gatewayStatus.unreachableReason &&
    (gatewayStatus.loading ||
      gatewayStatus.status === 'connecting' ||
      gatewayStatus.hasSavedSession ||
      gatewayStatus.wakingUp);

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0, y: 14 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 14 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl w-full max-w-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]"
        >
          {/* Header */}
          <div className="p-3.5 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <WhatsAppBrandIcon className="w-5 h-5 sm:w-6 sm:h-6 fill-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight">
                    Send Report on WhatsApp
                  </h3>
                  {!gatewayStatus.loading && (
                    <span
                      className={`text-[8px] sm:text-[9px] font-black uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-1 ${
                        isGatewayReady
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : isGatewayReconnecting
                          ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {isGatewayReconnecting && <Loader2 size={9} className="animate-spin" />}
                      {isGatewayReady
                        ? 'Auto-Dispatch Ready'
                        : isGatewayReconnecting
                        ? 'Connecting...'
                        : gatewayStatus.unreachableReason
                        ? 'Restart Needed'
                        : 'Gateway Offline'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  Direct server delivery • No WhatsApp redirect
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer shrink-0"
            >
              <X size={18} className="sm:w-5 sm:h-5" />
            </button>
          </div>

          {/* Form with Scrollable Middle Body & Pinned Footer */}
          <form onSubmit={handleSendWhatsApp} className="flex flex-col flex-1 min-h-0">
            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3 sm:space-y-4 flex-1 min-h-0 overscroll-contain">
            {/* Status Banner */}
            {statusMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs font-semibold ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p>{statusMessage.text}</p>
                  {statusMessage.meta && (
                    <p className="text-[10px] font-mono opacity-80 mt-0.5 break-all">{statusMessage.meta}</p>
                  )}
                </div>
              </motion.div>
            )}

            {/* Reconnecting / Render Wake-Up Notice (Auto-restoring linked session) */}
            {!gatewayStatus.loading && isGatewayReconnecting && (
              <div className="p-3 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2.5">
                <Loader2 size={16} className="text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
                <div>
                  <p className="font-extrabold">
                    {gatewayStatus.wakingUp
                      ? 'Waking Up WhatsApp Server...'
                      : 'Auto-Connecting Linked WhatsApp...'}
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    {gatewayStatus.wakingUp
                      ? 'Render WhatsApp service is starting up (usually 15–30s). Send will unlock automatically — no refresh needed.'
                      : 'Restoring your saved WhatsApp session automatically. Send will unlock in a moment.'}
                  </p>
                </div>
              </div>
            )}

            {/* Offline Notice (No QR/Unlink controls exposed to users) */}
            {!gatewayStatus.loading && !isGatewayReady && !isGatewayReconnecting && (
              <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold">
                      {gatewayStatus.unreachableReason ? 'Backend Restart Required' : 'WhatsApp Gateway Offline'}
                    </p>
                    <p className="text-[11px] opacity-90 mt-0.5">
                      {gatewayStatus.unreachableReason ||
                        'The WhatsApp dispatch gateway is not linked right now. Please contact a SmartSplit Administrator to connect it from the Admin Panel.'}
                    </p>
                  </div>
                </div>
                {isSystemAdmin && !gatewayStatus.unreachableReason && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate('/admin/whatsapp');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>Admin Setup</span>
                    <ExternalLink size={11} />
                  </button>
                )}
              </div>
            )}

            {/* Recipient WhatsApp Numbers (Multi-Select + Custom Add) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Recipients <span className="text-rose-500">*</span>
                  {selectedRecipients.length > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-black normal-case">
                      {selectedRecipients.length} selected
                    </span>
                  )}
                </label>
                {formattedTarget && (
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                      isTargetValid
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {isTargetValid ? `Valid: ${formattedTarget}` : 'Invalid format'}
                  </span>
                )}
              </div>

              <div className="flex items-stretch gap-1.5 sm:gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  aria-label="Country code"
                  className="w-[88px] sm:w-auto px-2 sm:px-2.5 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white outline-none focus:border-emerald-500 shrink-0 cursor-pointer"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>

                <div className="relative flex-1 min-w-0">
                  <Phone size={14} className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="tel"
                    placeholder="Add WhatsApp no. (e.g. 9876543210)"
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      setStatusMessage(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && phoneNumber.trim()) {
                        e.preventDefault();
                        handleAddCustomNumber();
                      }
                    }}
                    className="w-full pl-8 sm:pl-9 pr-3 py-2 sm:py-2.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-800 transition-all shadow-2xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddCustomNumber}
                  disabled={!phoneNumber.trim() || !isTargetValid || isSending}
                  className="px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                  title="Add number to recipient queue"
                >
                  <Plus size={13} strokeWidth={2.75} />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {/* Member Multi-Select Chips */}
            {memberPhones.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Users size={12} /> Select Group Members:
                  </span>
                  <div className="flex items-center gap-2 text-[10px] font-bold">
                    <button
                      type="button"
                      disabled={isSending || allMembersSelected}
                      onClick={handleSelectAllMembers}
                      className="text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-40 cursor-pointer"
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
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-[82px] overflow-y-auto">
                  {memberPhones.map((m) => {
                    const e164 = formatE164Preview(m.phone, countryCode);
                    const isSelected = selectedRecipients.some((r) => r.e164 === e164);
                    const dStatus = deliveryStatus[e164]?.status;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isSending}
                        onClick={() => handleToggleMember(m)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer border disabled:opacity-70 ${
                          dStatus === 'sent'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : dStatus === 'error'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                            : isSelected
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                        }`}
                      >
                        {dStatus === 'sending' ? (
                          <Loader2 size={10} className="animate-spin shrink-0" />
                        ) : isSelected ? (
                          <Check size={10} strokeWidth={3} className="shrink-0" />
                        ) : null}
                        <span className="truncate max-w-[96px]">{m.name}</span>
                        <span className="text-[9px] opacity-75 font-mono">({m.phone})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Selected Recipients Queue & Live Delivery Status */}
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
                <div className="flex flex-wrap gap-1.5 max-h-[84px] overflow-y-auto">
                  {selectedRecipients.map((r) => {
                    const info = deliveryStatus[r.e164];
                    const st = info?.status;
                    return (
                      <span
                        key={r.e164}
                        title={info?.error || r.e164}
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
                        {st === 'sending' && <Loader2 size={10} className="animate-spin shrink-0" />}
                        {st === 'sent' && <CheckCircle2 size={10} className="shrink-0" />}
                        {st === 'error' && <AlertCircle size={10} className="shrink-0" />}
                        <span className="max-w-[115px] truncate">{r.name || r.e164}</span>
                        {r.name && <span className="font-mono text-[9px] opacity-70">{r.e164}</span>}
                        {!isSending && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRecipient(r.e164)}
                            className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            aria-label={`Remove ${r.name || r.e164}`}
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

            {/* Locked Server-Verified Message Summary (Uneditable Sender & Member Net Balances) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-100/80 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Lock size={11} className="text-emerald-600" />
                  Verified Message Header &amp; Balances (Uneditable)
                </span>
                <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded-full">
                  Server Locked
                </span>
              </div>

              <div className="p-3.5 text-[11px] space-y-2 text-slate-700 dark:text-slate-300 max-h-[170px] overflow-y-auto">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900 dark:text-white">
                    Sent By: <span className="text-emerald-700 dark:text-emerald-400">{senderName}</span> (Verified SmartSplit User)
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Group: <strong className="text-slate-800 dark:text-slate-200">{groupName}</strong> ({reportId})
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    Total: ₹{Number(summary?.totalExpense || 0).toFixed(2)} | Settled: ₹{Number(totalSettledAmount || 0).toFixed(2)} | Pending: ₹{Number(summary?.totalOwed || 0).toFixed(2)}
                  </p>
                </div>

                {memberBalances.length > 0 && (
                  <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                      Member Net Balances
                    </p>
                    <div className="space-y-0.5">
                      {memberBalances.map((m, idx) => {
                        const bal = Number(m.netBalance || 0);
                        return (
                          <div key={m.user?._id || idx} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold truncate">{m.user?.name || 'Member'}</span>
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
                      Who Pays Whom
                    </p>
                    <div className="space-y-0.5">
                      {settlementTransfers.map((t, idx) => (
                        <p key={idx} className="text-[11px] font-medium">
                          {t.from} → {t.to}: <strong className="text-slate-900 dark:text-white">₹{t.amount}</strong>
                        </p>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">
                    Shareable Report Link (No Login Required)
                  </p>
                  <p className="text-[10px] font-mono text-primary-600 dark:text-primary-400 break-all">
                    {shareableReportUrl}
                  </p>
                </div>
              </div>
            </div>

            {/* Optional Personal Note */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Optional Note (Appended Below Verified Summary)
              </label>
              <input
                type="text"
                maxLength={250}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Please clear pending dues by Friday..."
                className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-emerald-500 transition-all"
              />
            </div>

            {/* Crystal-Clear Image Preview */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950/60">
              <div className="max-h-[120px] sm:max-h-[190px] overflow-y-auto p-1.5 sm:p-2 scrollbar-thin">
                <img
                  src={modalData.imageUrl}
                  alt="WhatsApp Report Preview"
                  className="w-full rounded-lg sm:rounded-xl shadow-xs"
                />
              </div>
              <div className="px-2.5 py-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs gap-2">
                <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 truncate min-w-0">
                  {modalData.fileName}
                </span>
                <span className="text-[9px] sm:text-[10px] font-black uppercase text-emerald-600 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0 whitespace-nowrap">
                  <ShieldCheck size={10} /> HD PNG
                </span>
              </div>
            </div>
            </div>

            {/* Pinned Single-Row Footer Actions */}
            <div className="p-3 sm:p-4 sm:px-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 flex flex-nowrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadImageFile}
                className="px-3 sm:px-3.5 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              >
                <Download size={14} />
                <span className="sm:hidden">Download</span>
                <span className="hidden sm:inline">Download PNG</span>
              </button>

              <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="hidden sm:inline-flex px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSending || !isGatewayReady || effectiveRecipientCount === 0}
                  className="flex-1 sm:flex-initial px-3.5 sm:px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-[11px] sm:text-xs font-black transition-all shadow-md shadow-emerald-600/30 active:scale-95 flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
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
                          : 'Send on WhatsApp'}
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

export default WhatsAppReportModal;
