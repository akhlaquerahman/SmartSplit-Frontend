import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mail, 
  X, 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  FileText, 
  ExternalLink,
  Loader2,
  Users
} from 'lucide-react';
import api from '../../utils/api';
import { generateGroupReportPdf } from '../../utils/reportExportUtils';

const EmailReportModal = ({
  isOpen,
  onClose,
  group,
  expenses = [],
  settlements = [],
  summary = {},
  currentUser,
  publicReportId = null
}) => {
  const members = group?.members || [];
  const groupName = group?.name || 'Group';
  const defaultSubject = `[SmartSplit] Financial Report - ${groupName}`;

  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState(defaultSubject);
  const [note, setNote] = useState(`Please find attached the official group financial statement and audit summary for ${groupName}.`);
  const [isSending, setIsSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'success' | 'error', text: '' }

  useEffect(() => {
    if (isOpen && group) {
      setSubject(`[SmartSplit] Financial Report - ${groupName}`);
      setNote(`Please find attached the official group financial statement and audit summary for ${groupName}.`);
      setStatusMessage(null);
    }
  }, [isOpen, group?._id, groupName]);

  if (!isOpen || !group) return null;

  const handleSelectMember = (email) => {
    if (!email) return;
    setRecipientEmail(email);
    setStatusMessage(null);
  };

  const handleSendEmail = async (e) => {
    e.preventDefault();
    if (!recipientEmail || !recipientEmail.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter a valid recipient email address.' });
      return;
    }

    setIsSending(true);
    setStatusMessage(null);

    try {
      // 1. Generate crisp A4 PDF using jsPDF and extract pure Base64 payload
      const doc = generateGroupReportPdf(group, expenses, settlements, summary);
      const rawDataUri = doc.output('datauristring');
      const pdfBase64 = rawDataUri.includes('base64,')
        ? rawDataUri.slice(rawDataUri.indexOf('base64,') + 7)
        : rawDataUri;

      // 2. Send via Backend API (public report endpoint when viewing read-only by report ID)
      const endpoint = publicReportId
        ? `/groups/report/${encodeURIComponent(publicReportId)}/send-email`
        : `/groups/${group._id}/send-report-email`;

      const response = await api.post(endpoint, {
        recipientEmail: recipientEmail.trim(),
        subject: subject.trim(),
        note: note.trim(),
        pdfBase64: pdfBase64,
        summary: {
          totalExpense: summary?.totalExpense || 0,
          settledAmount: (settlements || [])
            .filter(s => s.status === 'completed' || s.status === 'admin_approved')
            .reduce((sum, s) => sum + Number(s.amount || 0), 0),
          pendingDues: summary?.totalOwed || 0,
          totalMembers: members.length
        }
      });

      setStatusMessage({
        type: 'success',
        text: response.data?.message || `Report PDF statement successfully sent to ${recipientEmail}!`
      });

      setTimeout(() => {
        onClose();
      }, 2500);
    } catch (err) {
      console.error('Failed to send email:', err);
      const errorMsg = err.response?.data?.message || err.message || 'Failed to send email. Please try again.';
      setStatusMessage({ type: 'error', text: errorMsg });
    } finally {
      setIsSending(false);
    }
  };

  const handleOpenMailto = () => {
    const totalExp = Number(summary?.totalExpense || 0).toFixed(2);
    const resolvedReportId = publicReportId || group?.reportId || '';
    const reportUrl = resolvedReportId
      ? `https://smartsplitakhlaque.vercel.app/report/${encodeURIComponent(resolvedReportId)}`
      : window.location.href;
    const bodyText = `${note}\n\nGroup: ${groupName}${resolvedReportId ? `\nReport ID: ${resolvedReportId}` : ''}\nTotal Expenses: Rs. ${totalExp}\nMembers: ${members.length}\n\nView Report Online (No Login): ${reportUrl}`;
    const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
    window.open(mailtoUrl, '_blank');
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 10 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#16181d] rounded-2xl sm:rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] flex flex-col overflow-hidden"
        >
          {/* Fixed Header */}
          <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111318] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0 shadow-xs">
                <Mail size={18} strokeWidth={2.5} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight truncate">
                  Email Financial Report
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  Sends verified A4 statement PDF as attachment
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          {/* Scrollable Form Body */}
          <form
            id="email-report-form"
            onSubmit={handleSendEmail}
            className="flex-1 overflow-y-auto thin-scrollbar px-4 sm:px-6 py-4 space-y-3.5"
          >
            {/* Status Feedback */}
            {statusMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle size={16} className="text-rose-600 shrink-0" />
                )}
                <span className="min-w-0 break-words">{statusMessage.text}</span>
              </motion.div>
            )}

            {/* Recipient Email Input */}
            <div>
              <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                Recipient Email<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
              </label>
              <input
                type="email"
                required
                placeholder="e.g. member@gmail.com"
                value={recipientEmail}
                onChange={(e) => {
                  setRecipientEmail(e.target.value);
                  setStatusMessage(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[42px] text-[13px] sm:text-xs font-medium bg-slate-50 dark:bg-[#0f1115] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-[#111318] transition-all"
              />
            </div>

            {/* Member Quick-Fill List (Clean Full-Width Rows — No Clipping on Mobile) */}
            {members.some((m) => m.user?.email) && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Users size={12} className="shrink-0" /> Quick-fill Group Member
                </span>
                <div className="space-y-1.5 max-h-[156px] overflow-y-auto thin-scrollbar pr-0.5">
                  {members.map((m, idx) => {
                    const u = m.user || {};
                    const email = u.email;
                    if (!email) return null;
                    const isSelected = recipientEmail.toLowerCase() === email.toLowerCase();
                    const initial = (u.name || 'M').trim().charAt(0).toUpperCase();

                    return (
                      <button
                        key={u._id || idx}
                        type="button"
                        onClick={() => handleSelectMember(email)}
                        className={`w-full px-2.5 py-2 rounded-xl text-left transition-all flex items-center justify-between gap-2.5 cursor-pointer border min-w-0 ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 dark:bg-[#0f1115] dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {u.avatar ? (
                            <img
                              src={u.avatar}
                              alt=""
                              className="w-6 h-6 rounded-full object-cover shrink-0 border border-white/20"
                            />
                          ) : (
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                              }`}
                            >
                              {initial}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[11.5px] font-bold leading-tight truncate">
                              {u.name || 'Member'}
                            </p>
                            <p
                              className={`text-[10px] leading-tight truncate mt-0.5 ${
                                isSelected ? 'text-indigo-100' : 'text-slate-400'
                              }`}
                            >
                              {email}
                            </p>
                          </div>
                        </div>
                        {isSelected && <CheckCircle2 size={14} className="text-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Subject Input */}
            <div>
              <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[42px] text-[13px] sm:text-xs font-medium bg-slate-50 dark:bg-[#0f1115] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-indigo-500 transition-all"
              />
            </div>

            {/* Note / Message Textarea */}
            <div>
              <label className="block text-[11px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                Message / Note <span className="text-slate-400 font-semibold normal-case">(Optional)</span>
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add an optional message..."
                className="w-full px-3.5 py-2.5 text-[13px] sm:text-xs font-medium bg-slate-50 dark:bg-[#0f1115] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-indigo-500 transition-all resize-none"
              />
            </div>

            {/* Attachment Preview Card */}
            <div className="p-2.5 sm:p-3 bg-slate-50 dark:bg-[#0f1115] rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 font-black text-[10px]">
                  PDF
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-800 dark:text-slate-200 truncate text-[11.5px]">
                    SmartSplit_{groupName.replace(/[^a-zA-Z0-9]/g, '_')}_Statement.pdf
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    Official Verified Financial Statement (A4 PDF)
                  </p>
                </div>
              </div>
              <span className="text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 shrink-0">
                Attached
              </span>
            </div>
          </form>

          {/* Sticky Footer */}
          <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111318] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <button
              type="button"
              onClick={handleOpenMailto}
              className="text-[11px] font-bold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer transition-colors py-1"
              title="Open in your default email client"
            >
              <ExternalLink size={12} /> Open in Email App
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none px-4 py-2.5 min-h-[40px] bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="email-report-form"
                disabled={isSending}
                className="flex-1 sm:flex-none px-5 py-2.5 min-h-[40px] bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/25 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap"
              >
                {isSending ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Send PDF</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default EmailReportModal;
