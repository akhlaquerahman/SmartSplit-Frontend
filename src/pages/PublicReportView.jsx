import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import {
  ChevronLeft,
  Download,
  Mail,
  Eye,
  Lock,
  Loader2,
  AlertCircle,
  Calendar,
  LogIn,
  Moon,
  Sun
} from 'lucide-react';
import api from '../utils/api';
import { prewarmWhatsAppGateway } from '../utils/whatsappPrewarm';
import useAuthStore from '../store/useAuthStore';
import { useTheme } from '../context/ThemeContext';
import MainLayout from '../layouts/MainLayout';
import GlobalReportSearch from '../components/GlobalReportSearch';
import GroupAvatarCluster from '../components/groups/GroupAvatarCluster';
import EnterpriseGroupReport, { WhatsAppIcon } from '../components/reports/EnterpriseGroupReport';
import PrintableReport from '../components/reports/PrintableReport';
import EmailReportModal from '../components/reports/EmailReportModal';
import ProofViewer from '../components/ProofViewer';
import TempSettlementReport from '../components/temp-settlement/TempSettlementReport';
import TempEmailReportModal from '../components/temp-settlement/TempEmailReportModal';
import TempWhatsAppReportModal from '../components/temp-settlement/TempWhatsAppReportModal';
import { formatShortDate } from '../utils/tempSettlementEngine';

const TEMP_AVATAR_COLORS = [
  'bg-blue-800 text-white',
  'bg-emerald-600 text-white',
  'bg-indigo-600 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white'
];

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'M';

const PublicReportContent = () => {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const { user: currentUser, isAuthenticated } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportType, setReportType] = useState('group'); // 'group' | 'temp'
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [tempTrip, setTempTrip] = useState(null);
  const [tempSummary, setTempSummary] = useState(null);
  const [resolvedReportId, setResolvedReportId] = useState(reportId || '');
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showTempWhatsAppModal, setShowTempWhatsAppModal] = useState(false);
  const [viewReceiptUrl, setViewReceiptUrl] = useState(null);

  const printReportRef = useRef(null);
  const tempReportRef = useRef(null);
  const enterpriseReportRef = useRef(null);

  const handlePrintGroup = useReactToPrint({
    contentRef: printReportRef,
    content: () => printReportRef.current,
    documentTitle: `SmartSplit_Report_${resolvedReportId || group?.name || 'Document'}`
  });

  const handlePrintTemp = useReactToPrint({
    contentRef: tempReportRef,
    content: () => tempReportRef.current,
    documentTitle: `SmartSplit_Temp_Report_${resolvedReportId || tempTrip?.name || 'Document'}`
  });

  useEffect(() => {
    prewarmWhatsAppGateway();
  }, []);

  useEffect(() => {
    let active = true;
    const loadReport = async () => {
      if (!reportId) {
        setError('Invalid Report ID.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/groups/search-report/${encodeURIComponent(reportId.trim())}`);
        if (!active) return;

        const data = res.data || {};

        if (data.reportType === 'temp') {
          if (data.isOwner || data.isMember) {
            navigate(`/temp-settlement?tripId=${encodeURIComponent(data.trip?._id || data.trip?.id || '')}`, {
              replace: true
            });
            return;
          }
          setReportType('temp');
          setTempTrip(data.trip || null);
          setTempSummary(data.summary || data.trip?.summary || null);
          setGroup(null);
          setResolvedReportId(data.reportId || data.trip?.reportId || reportId);
          return;
        }

        // Group report: members get full access automatically
        if (data.isMember && data.group?._id) {
          navigate(`/group/${data.group._id}`, { replace: true });
          return;
        }

        setReportType('group');
        setGroup(data.group || null);
        setExpenses(data.expenses || []);
        setSettlements(data.settlements || []);
        setTempTrip(null);
        setTempSummary(null);
        setResolvedReportId(data.reportId || data.group?.reportId || reportId);
      } catch (err) {
        if (!active) return;
        setGroup(null);
        setTempTrip(null);
        setError(err.response?.data?.message || `No report found with ID "${reportId}".`);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadReport();
    return () => {
      active = false;
    };
  }, [reportId, navigate, isAuthenticated]);

  if (loading) {
    return (
      <div className="w-full max-w-[1000px] mx-auto py-24 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
        <Loader2 size={28} className="animate-spin text-primary-600" />
        <p className="text-sm font-bold">Loading report #{reportId}...</p>
      </div>
    );
  }

  const isTemp = reportType === 'temp';
  const hasRecord = isTemp ? Boolean(tempTrip) : Boolean(group);

  if (error || !hasRecord) {
    return (
      <div className="w-full max-w-lg mx-auto py-16 px-4">
        <div className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center shadow-lg space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <AlertCircle size={26} />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white">Report Not Found</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {error || 'Please double-check the Report ID and try again.'}
            </p>
          </div>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate(isAuthenticated ? '/dashboard' : '/login')}
              className="px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {isAuthenticated ? 'Back to Dashboard' : 'Go to Login'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TEMP SETTLEMENT READ-ONLY SHARED VIEW
  // =========================================================================
  if (isTemp) {
    const ownerName = tempTrip.owner?.name || 'Organizer';

    return (
      <div className="space-y-4 pb-16 md:pb-8">
        <div className="w-full max-w-[1000px] mx-auto flex items-center justify-between gap-3 px-0.5 md:px-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate(isAuthenticated ? '/dashboard' : '/login')}
              className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Go Back"
            >
              <ChevronLeft size={22} />
            </button>
            <h1 className="text-lg sm:text-xl font-bold truncate">Shared Temp Report</h1>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-300 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider shrink-0">
            <Eye size={12} /> View Only
          </span>
        </div>

        <div className="w-full max-w-[1000px] mx-auto px-3.5 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 min-w-0">
            <Lock size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="font-medium">
              Viewing <strong className="text-slate-900 dark:text-white">Temp Report #{resolvedReportId}</strong> in read-only mode. You can download PDF or share via WhatsApp &amp; Email, but only the trip organizer can make changes.
            </p>
          </div>
        </div>

        <div className="w-full max-w-[1000px] mx-auto">
          {/* Hero Banner (No Members / Edit / Delete / Report ID pill) */}
          <div className="relative bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 dark:from-slate-900 dark:to-slate-800 rounded-2xl md:rounded-[2rem] p-4 md:p-7 text-white shadow-sm overflow-hidden">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-blue-100 to-transparent pointer-events-none" />
            <div className="relative flex items-center gap-3 md:gap-5">
              <div className="flex -space-x-2 sm:-space-x-3 shrink-0">
                {(tempTrip.members || []).slice(0, 3).map((m, idx) => (
                  <div
                    key={m.id}
                    title={m.name}
                    className={`w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center text-[10px] sm:text-sm font-black border-2 border-white shadow-md ${TEMP_AVATAR_COLORS[idx % TEMP_AVATAR_COLORS.length]}`}
                  >
                    {getInitials(m.name)}
                  </div>
                ))}
                {(tempTrip.members || []).length > 3 && (
                  <div className="w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center text-[10px] sm:text-xs font-black bg-white/25 backdrop-blur-xs text-white border-2 border-white shadow-md">
                    +{tempTrip.members.length - 3}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg md:text-3xl font-extrabold md:font-black tracking-tight leading-tight truncate">
                  {tempTrip.name}
                </h2>
                <p className="text-blue-100/90 dark:text-slate-300 text-[10px] md:text-sm mt-0.5 md:mt-1 font-medium max-w-xl line-clamp-1">
                  {tempTrip.description || `Temporary settlement with ${(tempTrip.members || []).map((m) => m.name).join(', ')}`}
                </p>
                {tempTrip.createdAt && (
                  <p className="inline-flex items-center gap-1 text-[9.5px] md:text-xs font-semibold text-blue-100/85 dark:text-slate-400 mt-1">
                    <Calendar size={11} className="shrink-0 opacity-85" />
                    <span>Created {formatShortDate(tempTrip.createdAt)}</span>
                    <span className="hidden sm:inline"> • By {ownerName}</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Read-Only Action Bar: ONLY PDF, WhatsApp, Email */}
          <div className="w-full bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-md shadow-slate-200/50 dark:shadow-black/40 mt-3 mb-3">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handlePrintTemp}
                className="h-[40px] md:h-[44px] px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                title="Download or Print Report as PDF"
              >
                <Download size={15} strokeWidth={2.5} />
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTempWhatsAppModal(true)}
                className="h-[40px] md:h-[44px] px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer"
                title="Send Report Image on WhatsApp"
              >
                <WhatsAppIcon className="w-4 h-4 fill-current shrink-0" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => setShowEmailModal(true)}
                className="h-[40px] md:h-[44px] px-3 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                title="Email Verified Statement PDF"
              >
                <Mail size={15} strokeWidth={2.5} className="text-indigo-600 dark:text-indigo-400" />
                <span>Email</span>
              </button>
            </div>
          </div>

          <TempSettlementReport
            ref={tempReportRef}
            trip={{ ...tempTrip, reportId: resolvedReportId }}
            summary={tempSummary}
            ownerName={ownerName}
            readOnly={true}
          />
        </div>

        <TempEmailReportModal
          isOpen={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          trip={{ ...tempTrip, reportId: resolvedReportId }}
          summary={tempSummary}
          ownerName={ownerName}
          publicReportId={resolvedReportId}
        />

        <TempWhatsAppReportModal
          isOpen={showTempWhatsAppModal}
          onClose={() => setShowTempWhatsAppModal(false)}
          trip={{ ...tempTrip, reportId: resolvedReportId }}
          summary={tempSummary}
          currentUser={currentUser}
          publicReportId={resolvedReportId}
        />
      </div>
    );
  }

  // =========================================================================
  // GROUP REPORT READ-ONLY SHARED VIEW
  // =========================================================================
  return (
    <div className="space-y-4 pb-16 md:pb-8">
      {/* Page Header */}
      <div className="w-full max-w-[1000px] mx-auto flex items-center justify-between gap-3 px-0.5 md:px-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate(isAuthenticated ? '/dashboard' : '/login')}
            className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Go Back"
          >
            <ChevronLeft size={22} />
          </button>
          <h1 className="text-lg sm:text-xl font-bold truncate">Shared Report</h1>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-300 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider shrink-0">
          <Eye size={12} /> View Only
        </span>
      </div>

      {/* Read-Only Access Notice */}
      <div className="w-full max-w-[1000px] mx-auto px-3.5 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2 min-w-0">
          <Lock size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
          <p className="font-medium">
            Viewing <strong className="text-slate-900 dark:text-white">Report #{resolvedReportId}</strong> in read-only mode. You can download PDF or share via WhatsApp &amp; Email, but only group members can make changes.
          </p>
        </div>
      </div>

      {/* Group Hero Banner (No Members / Edit / Delete Controls) */}
      <div className="w-full max-w-[1000px] mx-auto">
        <div className="relative bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 dark:from-slate-900 dark:to-slate-800 rounded-2xl md:rounded-[2rem] p-4 md:p-7 text-white shadow-sm overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-blue-100 to-transparent pointer-events-none" />
          <div className="relative flex items-center gap-3 md:gap-5">
            <GroupAvatarCluster members={group.members || []} />
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg md:text-3xl font-extrabold md:font-black tracking-tight leading-tight truncate">
                {group.name}
              </h2>
              {group.description && (
                <p className="text-blue-100/90 dark:text-slate-300 text-[10px] md:text-sm mt-0.5 md:mt-1 font-medium max-w-xl line-clamp-1 md:line-clamp-2">
                  {group.description}
                </p>
              )}
              {group.createdAt && (
                <p className="inline-flex items-center gap-1 text-[9.5px] md:text-xs font-semibold text-blue-100/85 dark:text-slate-400 mt-1.5">
                  <Calendar size={11} className="shrink-0 opacity-85" />
                  <span>
                    Created{' '}
                    {new Date(group.createdAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Read-Only Action Bar: ONLY PDF, WhatsApp, Email */}
        <div className="w-full bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-md shadow-slate-200/50 dark:shadow-black/40 mt-3 mb-3">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handlePrintGroup}
              className="h-[40px] md:h-[44px] px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              title="Download or Print Report as PDF"
            >
              <Download size={15} strokeWidth={2.5} />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => enterpriseReportRef.current?.shareOnWhatsApp?.()}
              className="h-[40px] md:h-[44px] px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer"
              title="Send Report Image on WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4 fill-current shrink-0" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => setShowEmailModal(true)}
              className="h-[40px] md:h-[44px] px-3 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              title="Email Verified Statement PDF"
            >
              <Mail size={15} strokeWidth={2.5} className="text-indigo-600 dark:text-indigo-400" />
              <span>Email</span>
            </button>
          </div>
        </div>

        {/* Full Read-Only Enterprise Group Financial Report */}
        <EnterpriseGroupReport
          ref={enterpriseReportRef}
          group={group}
          expenses={expenses}
          settlements={settlements}
          currentUser={currentUser}
          isAdmin={false}
          readOnly={true}
          publicReportId={resolvedReportId}
          onViewReceipt={setViewReceiptUrl}
          onDownloadPdf={handlePrintGroup}
        />

        {/* Hidden Printable Report for PDF generation */}
        <div style={{ display: 'none' }}>
          <PrintableReport
            ref={printReportRef}
            group={{
              ...group,
              reportId: resolvedReportId,
              expenses,
              settlements
            }}
          />
        </div>
      </div>

      {/* Email Modal (using public report ID endpoint) */}
      <EmailReportModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        group={{ ...group, reportId: resolvedReportId }}
        expenses={expenses}
        settlements={settlements}
        summary={group?.summary || {}}
        currentUser={currentUser}
        publicReportId={resolvedReportId}
      />

      {/* Receipt / Proof Viewer */}
      {viewReceiptUrl && (
        <ProofViewer
          imageUrl={viewReceiptUrl}
          onClose={() => setViewReceiptUrl(null)}
          altText="Payment Proof"
        />
      )}
    </div>
  );
};

const PublicReportView = () => {
  const { isAuthenticated } = useAuthStore();
  const { theme, toggleTheme } = useTheme();

  if (isAuthenticated) {
    return (
      <MainLayout>
        <PublicReportContent />
      </MainLayout>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-300 ${
        theme === 'dark' ? 'bg-[#0a0a0a] text-slate-200' : 'bg-[#fafafa] text-slate-900'
      }`}
    >
      {/* Standalone Public Navbar */}
      <header className="h-16 sticky top-0 z-40 px-4 md:px-8 border-b border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#111111]/85 backdrop-blur-xl flex items-center justify-between gap-3">
        <Link to="/login" className="flex items-center gap-2 shrink-0">
          <img src="/logo.png" alt="SmartSplit" className="h-7 w-auto object-contain" />
          <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-primary-600 to-indigo-600 bg-clip-text text-transparent">
            SmartSplit
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <GlobalReportSearch />
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-500 dark:text-slate-400 cursor-pointer"
            title="Toggle Theme"
          >
            {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold transition-colors shrink-0"
          >
            <LogIn size={14} />
            <span>Sign In</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 p-3 md:p-6 lg:p-8">
        <PublicReportContent />
      </main>
    </div>
  );
};

export default PublicReportView;
