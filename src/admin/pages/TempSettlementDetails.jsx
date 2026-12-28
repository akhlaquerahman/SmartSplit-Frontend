import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  Plus,
  Users,
  Edit2,
  Trash2,
  AlertCircle,
  Loader2,
  Calendar,
  FileSpreadsheet,
  Printer,
  Mail,
  HandCoins,
  X,
  CheckCircle2,
  Archive,
  Activity,
  ShieldCheck
} from 'lucide-react';
import api from '../../utils/api';
import useAuthStore from '../../store/useAuthStore';
import { cn } from '../../utils/cn';
import { WhatsAppIcon } from '../../components/reports/EnterpriseGroupReport';
import {
  calculateTempTripSummary,
  formatShortDate,
  getTempTripReportId,
  exportTempTripToExcel
} from '../../utils/tempSettlementEngine';
import CreateTempTripModal from '../../components/temp-settlement/CreateTempTripModal';
import TempExpenseForm from '../../components/temp-settlement/TempExpenseForm';
import TempSettlementReport from '../../components/temp-settlement/TempSettlementReport';
import TempSettleUpModal from '../../components/temp-settlement/TempSettleUpModal';
import TempEmailReportModal from '../../components/temp-settlement/TempEmailReportModal';
import TempWhatsAppReportModal from '../../components/temp-settlement/TempWhatsAppReportModal';

const AVATAR_COLORS = [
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

const TempSettlementDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const reportRef = useRef(null);

  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [modalError, setModalError] = useState('');

  const [showEditModal, setShowEditModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [prefillTransfer, setPrefillTransfer] = useState(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [openTripMenu, setOpenTripMenu] = useState(false);

  const handlePrint = useReactToPrint({
    contentRef: reportRef,
    documentTitle: `${(trip?.name || 'Temp_Trip').replace(/[^a-zA-Z0-9_-]+/g, '_')}_Admin_Report`
  });

  const fetchTrip = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data } = await api.get(`/admin/temp-trips/${id}`);
      setTrip(data.trip || null);
    } catch (err) {
      console.error('Error loading admin temp trip:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to load temporary settlement details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) fetchTrip();
  }, [id, fetchTrip]);

  const summary = useMemo(
    () => (trip ? calculateTempTripSummary(trip) : null),
    [trip]
  );

  const refreshWithServerTrip = (serverTrip) => {
    if (!serverTrip) return;
    setTrip((prev) => ({
      ...serverTrip,
      // Preserve populated owner details if a user-endpoint response didn't populate owner
      owner: typeof serverTrip.owner === 'object' && serverTrip.owner?.name
        ? serverTrip.owner
        : prev?.owner || serverTrip.owner
    }));
  };

  const handleSaveTrip = async (tripPayload) => {
    setErrorMsg('');
    setModalError('');
    setSaving(true);
    try {
      const { data } = await api.put(`/admin/temp-trips/${id}`, {
        name: tripPayload.name,
        members: tripPayload.members
      });
      refreshWithServerTrip(data?.trip);
      setShowEditModal(false);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update temporary trip.';
      setModalError(msg);
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    setOpenTripMenu(false);
    setErrorMsg('');
    setSaving(true);
    try {
      const { data } = await api.put(`/admin/temp-trips/${id}`, { status: newStatus });
      refreshWithServerTrip(data?.trip);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update trip status.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrip = async () => {
    setOpenTripMenu(false);
    if (!trip) return;
    if (!window.confirm(`Permanently delete "${trip.name}" and all its expenses?`)) return;
    try {
      await api.delete(`/admin/temp-trips/${id}`);
      navigate('/admin/temp-settlements', { replace: true });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete temporary trip.');
    }
  };

  const handleSaveExpense = async (expensePayload) => {
    if (!trip) return;
    const exists = (trip.expenses || []).some((e) => e.id === expensePayload.id);
    setErrorMsg('');
    setSaving(true);
    try {
      const { data } = exists
        ? await api.put(`/temp-trips/${id}/expenses/${expensePayload.id}`, expensePayload)
        : await api.post(`/temp-trips/${id}/expenses`, expensePayload);
      refreshWithServerTrip(data?.trip);
      setEditingExpense(null);
      setShowExpenseModal(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Delete this expense from the temporary settlement?')) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const { data } = await api.delete(`/admin/temp-trips/${id}/expenses/${expenseId}`);
      refreshWithServerTrip(data?.trip);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettlement = async (payload) => {
    setErrorMsg('');
    setSaving(true);
    try {
      const { data } = await api.post(`/temp-trips/${id}/settlements`, payload);
      refreshWithServerTrip(data?.trip);
      setShowSettleModal(false);
      setPrefillTransfer(null);
      return null;
    } catch (err) {
      return err.response?.data?.message || 'Failed to record settlement.';
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSettlement = async (settlementId) => {
    if (!window.confirm('Undo / delete this recorded settlement payment?')) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const { data } = await api.delete(`/temp-trips/${id}/settlements/${settlementId}`);
      refreshWithServerTrip(data?.trip);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete settlement payment.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1000px] mx-auto py-28 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 size={32} className="animate-spin text-primary-600" />
        <p className="text-sm font-bold uppercase tracking-widest">Loading Temp Settlement Report...</p>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="max-w-[1000px] mx-auto py-20 text-center space-y-4">
        <AlertCircle size={40} className="mx-auto text-rose-500" />
        <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
          {errorMsg || 'Temporary settlement not found.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/admin/temp-settlements')}
          className="px-5 py-2.5 rounded-xl bg-primary-600 text-white text-xs font-black uppercase tracking-wider"
        >
          Back to Temp Settlements
        </button>
      </div>
    );
  }

  const ownerName = trip.owner?.name || 'Trip Organizer';

  return (
    <div className="space-y-4 pb-20 md:pb-10">
      {/* Top Admin Back Header */}
      <div className="w-full max-w-[1000px] mx-auto flex items-center justify-between gap-2 px-0.5 md:px-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/admin/temp-settlements')}
            className="p-2 -ml-2 rounded-full hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Back to Temp Settlements"
          >
            <ChevronLeft size={24} />
          </button>
          <h1 className="text-lg sm:text-xl font-bold truncate text-slate-900 dark:text-white">
            Temp Settlement Report
          </h1>
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 shrink-0">
            <ShieldCheck size={11} /> Admin Audit
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="w-full max-w-[1000px] mx-auto p-3 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle size={15} /> {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg('')} className="hover:underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="w-full max-w-[1000px] mx-auto flex flex-col">
        {/* HERO GRADIENT BANNER (Exact Same Match as TempSettlement & GroupDetails) */}
        <div className="relative z-20 bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 dark:from-slate-900 dark:to-slate-800 rounded-2xl md:rounded-[2rem] p-3.5 sm:p-5 md:p-8 text-white shadow-sm border-none">
          <div className="absolute inset-0 overflow-hidden rounded-2xl md:rounded-[2rem] pointer-events-none">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-blue-100 to-transparent" />
          </div>

          <div className="relative flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3.5 md:gap-5 min-w-0 flex-1">
              {/* Overlapping Member Initials Cluster */}
              <div className="flex -space-x-2 sm:-space-x-3 shrink-0">
                {(trip.members || []).slice(0, 3).map((m, idx) => (
                  <div
                    key={m.id}
                    title={m.name}
                    className={cn(
                      'w-8 h-8 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center text-[10px] sm:text-sm font-black border-2 border-white shadow-md',
                      AVATAR_COLORS[idx % AVATAR_COLORS.length]
                    )}
                  >
                    {getInitials(m.name)}
                  </div>
                ))}
                {(trip.members || []).length > 3 && (
                  <div className="w-8 h-8 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center text-[10px] sm:text-xs font-black bg-white/25 text-white border-2 border-white shadow-md">
                    +{trip.members.length - 3}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-xl md:text-3xl font-black tracking-tight leading-tight truncate">
                  {trip.name}
                </h2>
                <p className="hidden sm:block text-blue-100/90 dark:text-slate-300 text-xs md:text-sm mt-0.5 md:mt-1 font-medium max-w-xl truncate">
                  Owner: {ownerName}{trip.owner?.email ? ` (${trip.owner.email})` : ''}
                </p>
                <p className="inline-flex items-center gap-1 text-[9.5px] md:text-xs font-semibold text-blue-100/85 dark:text-slate-400 mt-0.5 whitespace-nowrap">
                  <Calendar size={10} className="shrink-0 opacity-85 sm:w-3 sm:h-3" />
                  <span>Created {formatShortDate(trip.createdAt)}</span>
                  <span className="hidden sm:inline">• By {ownerName}</span>
                  <span className="hidden md:inline font-mono opacity-90">• {getTempTripReportId(trip)}</span>
                </p>
              </div>
            </div>

            {/* Right Hero Actions */}
            <div className="relative shrink-0 flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setShowEditModal(true);
                }}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl sm:rounded-2xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap"
              >
                <Users size={13} className="shrink-0 sm:w-4 sm:h-4" />
                <span>
                  Members<span className="hidden sm:inline"> ({trip.members?.length || 0})</span>
                </span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenTripMenu((prev) => !prev);
                  }}
                  aria-label="Trip options"
                  className="p-1.5 sm:p-2 hover:bg-white/15 active:bg-white/25 rounded-xl text-white transition-colors cursor-pointer"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
                  </svg>
                </button>

                <AnimatePresence>
                  {openTripMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setOpenTripMenu(false)} />
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-48 z-50 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-1.5 shadow-2xl text-slate-800 dark:text-white"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenTripMenu(false);
                            setModalError('');
                            setShowEditModal(true);
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Edit2 size={13} className="text-primary-600" /> Edit Trip &amp; Members
                        </button>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => handleStatusChange('active')}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Activity size={13} className="text-blue-500" /> Mark Active
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusChange('settled')}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <CheckCircle2 size={13} className="text-emerald-500" /> Mark Settled
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusChange('archived')}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <Archive size={13} className="text-slate-500" /> Archive Trip
                        </button>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={handleDeleteTrip}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center gap-2"
                        >
                          <Trash2 size={13} /> Delete Trip
                        </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* ACTION TOOLBAR DOCK (Exact Same 6 Buttons as TempSettlement) */}
        <div className="w-full mt-3 md:mt-5">
          <div className="w-full bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 sm:p-2 md:p-2.5 shadow-md shadow-slate-200/50 dark:shadow-black/40 mb-4">
            <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2 w-full">
              <div className="grid grid-cols-2 gap-1.5 md:contents">
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setShowExpenseModal(true);
                  }}
                  className="w-full md:flex-1 h-[40px] md:h-[44px] px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <Plus size={15} strokeWidth={2.5} />
                  <span>Add Expense</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPrefillTransfer(null);
                    setShowSettleModal(true);
                  }}
                  className="w-full md:flex-1 h-[40px] md:h-[44px] px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <HandCoins size={15} strokeWidth={2.5} />
                  <span>Settle Up</span>
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1 sm:gap-1.5 md:contents">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 sm:px-2 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <Printer size={12} strokeWidth={2.5} className="shrink-0 sm:w-3.5 sm:h-3.5" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportTempTripToExcel(trip, summary)}
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 sm:px-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 transition-all active:scale-95 whitespace-nowrap"
                >
                  <FileSpreadsheet size={12} strokeWidth={2.5} className="shrink-0 sm:w-3.5 sm:h-3.5" />
                  <span>Excel</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowWhatsAppModal(true)}
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1 sm:px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <WhatsAppIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 fill-current shrink-0" />
                  <span>WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowEmailModal(true)}
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 sm:px-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 transition-all active:scale-95 whitespace-nowrap"
                >
                  <Mail size={12} strokeWidth={2.5} className="shrink-0 sm:w-3.5 sm:h-3.5" />
                  <span>Email</span>
                </button>
              </div>
            </div>
          </div>

          {/* EXACT SAME FULL ENTERPRISE REPORT */}
          <TempSettlementReport
            ref={reportRef}
            trip={trip}
            summary={summary}
            ownerName={ownerName}
            onAddExpense={() => {
              setEditingExpense(null);
              setShowExpenseModal(true);
            }}
            onEditExpense={(exp) => {
              setEditingExpense(exp);
              setShowExpenseModal(true);
            }}
            onDeleteExpense={handleDeleteExpense}
            onSettleTransfer={(transfer) => {
              setPrefillTransfer(transfer || null);
              setShowSettleModal(true);
            }}
            onDeleteSettlement={handleDeleteSettlement}
          />
        </div>
      </div>

      {/* Edit Trip & Members Modal */}
      {showEditModal && (
        <CreateTempTripModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setModalError('');
          }}
          onSave={handleSaveTrip}
          initialTrip={trip}
          submitError={modalError}
          isSaving={saving}
        />
      )}

      {/* Add / Edit Expense Modal */}
      <AnimatePresence>
        {showExpenseModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => {
                setShowExpenseModal(false);
                setEditingExpense(null);
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto thin-scrollbar rounded-2xl shadow-2xl"
            >
              <button
                type="button"
                onClick={() => {
                  setShowExpenseModal(false);
                  setEditingExpense(null);
                }}
                aria-label="Close expense modal"
                className="absolute top-4 right-4 z-20 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={18} />
              </button>
              <TempExpenseForm
                key={`${trip._id || trip.id}_${(trip.members || []).map((m) => m.id).join(',')}_${editingExpense?.id || 'new'}`}
                members={trip.members || []}
                editingExpense={editingExpense}
                onSaveExpense={handleSaveExpense}
                onCancelEdit={() => {
                  setShowExpenseModal(false);
                  setEditingExpense(null);
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Settle Up Modal */}
      {showSettleModal && (
        <TempSettleUpModal
          isOpen={showSettleModal}
          onClose={() => {
            setShowSettleModal(false);
            setPrefillTransfer(null);
          }}
          trip={trip}
          summary={summary}
          prefillTransfer={prefillTransfer}
          onSaveSettlement={handleSaveSettlement}
          isSaving={saving}
        />
      )}

      {/* Email Report Modal */}
      {showEmailModal && (
        <TempEmailReportModal
          isOpen={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          trip={trip}
          summary={summary}
          ownerName={ownerName}
        />
      )}

      {/* WhatsApp Report Modal */}
      {showWhatsAppModal && (
        <TempWhatsAppReportModal
          isOpen={showWhatsAppModal}
          onClose={() => setShowWhatsAppModal(false)}
          trip={trip}
          summary={summary}
          currentUser={user}
        />
      )}
    </div>
  );
};

export default TempSettlementDetails;
