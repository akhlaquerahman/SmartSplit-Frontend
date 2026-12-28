import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail,
  X,
  Send,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Loader2,
  Users,
  FileText
} from 'lucide-react';
import api from '../../utils/api';
import { buildTempSettlementPdfDoc, buildWhatsAppSummaryText } from '../../utils/tempSettlementEngine';

const TempEmailReportModal = ({ isOpen, onClose, trip, summary, ownerName, publicReportId = null }) => {
  const tripId = trip?._id || trip?.id;
  const tripName = trip?.name || 'Temporary Trip';
  const safeFileName = `SmartSplit_${tripName.replace(/[^a-zA-Z0-9_-]+/g, '_')}_Statement.pdf`;

  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState(`[SmartSplit] Temp Settlement Report - ${tripName}`);
  const [note, setNote] = useState(`Please find attached the official temporary settlement report for ${tripName}.`);
  const [isSending, setIsSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const memberEmails = useMemo(
    () => (trip?.members || []).filter((m) => (m.email || '').trim().length > 0),
    [trip?.members]
  );

  useEffect(() => {
    if (isOpen && trip) {
      setSubject(`[SmartSplit] Temp Settlement Report - ${tripName}`);
      setNote(`Please find attached the official temporary settlement report for ${tripName}.`);
      setStatusMessage(null);
    }
  }, [isOpen, tripId, tripName]);

  if (!isOpen || !trip) return null;

  const handleSendEmail = async (e) => {
    e.preventDefault();
    if (!recipientEmail.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter a valid recipient email address.' });
      return;
    }

    setIsSending(true);
    setStatusMessage(null);

    try {
      const doc = buildTempSettlementPdfDoc(trip, summary, ownerName);
      const rawDataUri = doc.output('datauristring');
      const pdfBase64 = rawDataUri.includes('base64,')
        ? rawDataUri.slice(rawDataUri.indexOf('base64,') + 7)
        : rawDataUri;

      const endpoint = publicReportId
        ? `/temp-trips/report/${encodeURIComponent(publicReportId)}/send-email`
        : `/temp-trips/${tripId}/send-report-email`;

      const { data } = await api.post(endpoint, {
        recipientEmail: recipientEmail.trim(),
        subject: subject.trim(),
        note: note.trim(),
        pdfBase64
      });

      setStatusMessage({
        type: 'success',
        text: data?.message || `Report successfully sent to ${recipientEmail.trim()}!`
      });

      setTimeout(() => {
        onClose();
      }, 2200);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to send email. Please try again.'
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleOpenMailto = () => {
    const bodyText = `${note}\n\n${buildWhatsAppSummaryText(trip, summary)}`;
    window.open(
      `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`,
      '_blank'
    );
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto" onClick={onClose}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 w-full max-w-lg bg-white dark:bg-[#16181d] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <Mail size={20} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  Email Settlement Report
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sends official verified statement PDF as attachment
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

          <form onSubmit={handleSendEmail} className="p-6 space-y-4">
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Recipient Email *
              </label>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => {
                  setRecipientEmail(e.target.value);
                  setStatusMessage(null);
                }}
                placeholder="e.g. member@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-indigo-500"
              />
            </div>

            {/* Quick-Fill Member Email Pills */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 inline-flex items-center gap-1.5">
                <Users size={12} /> Quick-Fill Trip Member:
              </p>
              {memberEmails.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {memberEmails.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setRecipientEmail(m.email);
                        setStatusMessage(null);
                      }}
                      className="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 transition-colors max-w-full truncate"
                    >
                      {m.name} <span className="text-slate-400 font-normal">({m.email})</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Tip: Save member emails under <strong>Members</strong> in the blue banner for 1-click quick-fill.
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Message / Note (Optional)
              </label>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
              />
            </div>

            {/* PDF Attachment Pill */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 text-[10px] font-black">
                  PDF
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{safeFileName}</p>
                  <p className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                    <FileText size={10} /> Official Verified Statement (A4 PDF)
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 shrink-0">
                Attached
              </span>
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleOpenMailto}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600"
              >
                <ExternalLink size={13} /> Open in Email App
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSending}
                  className="px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSending}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-500/20 disabled:opacity-60"
                >
                  {isSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  {isSending ? 'Sending...' : 'Send PDF'}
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
