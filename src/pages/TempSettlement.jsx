import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  Plus,
  Compass,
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
  Activity
} from 'lucide-react';
import useAuthStore from '../store/useAuthStore';
import api from '../utils/api';
import { prewarmWhatsAppGateway } from '../utils/whatsappPrewarm';
import { cn } from '../utils/cn';
import { WhatsAppIcon } from '../components/reports/EnterpriseGroupReport';
import {
  calculateTempTripSummary,
  formatShortDate,
  getTempTripReportId,
  exportTempTripToExcel
} from '../utils/tempSettlementEngine';
import CreateTempTripModal from '../components/temp-settlement/CreateTempTripModal';
import TempExpenseForm from '../components/temp-settlement/TempExpenseForm';
import TempSettlementReport from '../components/temp-settlement/TempSettlementReport';
import TempSettleUpModal from '../components/temp-settlement/TempSettleUpModal';
import TempEmailReportModal from '../components/temp-settlement/TempEmailReportModal';
import TempWhatsAppReportModal from '../components/temp-settlement/TempWhatsAppReportModal';

const getLegacyStorageKey = (userId) => `smartsplit_temp_trips_v1_${userId || 'guest'}`;

const loadLegacyLocalTrips = (storageKey) => {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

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

const TempSettlement = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const reportRef = useRef(null);
  const legacyKey = getLegacyStorageKey(user?._id);

  const [trips, setTrips] = useState([]);
  const [activeTripId, setActiveTripId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [modalError, setModalError] = useState('');
  const [syncNotice, setSyncNotice] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTrip, setEditingTrip] = useState(null);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [prefillTransfer, setPrefillTransfer] = useState(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [openTripMenu, setOpenTripMenu] = useState(false);

  const activeTrip = useMemo(
    () => trips.find((t) => (t._id || t.id) === activeTripId) || trips[0] || null,
    [trips, activeTripId]
  );

  const handlePrint = useReactToPrint({
    contentRef: reportRef,
    documentTitle: `${(activeTrip?.name || 'Temp_Trip').replace(/[^a-zA-Z0-9_-]+/g, '_')}_Settlement_Report`
  });

  const fetchTripsFromDb = useCallback(async ({ migrateLocal = false } = {}) => {
    setErrorMsg('');
    if (migrateLocal) setLoading(true);
    else setSyncing(true);

    try {
      let serverTrips = [];

      if (migrateLocal) {
        const legacyTrips = loadLegacyLocalTrips(legacyKey);
        if (legacyTrips.length > 0) {
          const syncRes = await api.post('/temp-trips/sync', { trips: legacyTrips });
          serverTrips = syncRes.data?.trips || [];
          localStorage.removeItem(legacyKey);
          if (syncRes.data?.imported > 0) {
            setSyncNotice(`Migrated ${syncRes.data.imported} local trip(s) to cloud database.`);
            setTimeout(() => setSyncNotice(''), 5000);
          }
        } else {
          const res = await api.get('/temp-trips');
          serverTrips = res.data?.trips || [];
        }
      } else {
        const res = await api.get('/temp-trips');
        serverTrips = res.data?.trips || [];
      }

      setTrips(serverTrips);
      const requestedTripId = searchParams.get('tripId');
      setActiveTripId((prev) => {
        if (requestedTripId && serverTrips.some((t) => (t._id || t.id) === requestedTripId)) {
          return requestedTripId;
        }
        if (prev && serverTrips.some((t) => (t._id || t.id) === prev)) return prev;
        return serverTrips[0]?._id || serverTrips[0]?.id || null;
      });

      const wantsNew = searchParams.get('new') === '1';
      if (migrateLocal && (wantsNew || serverTrips.length === 0)) {
        setShowCreateModal(true);
      }
    } catch (err) {
      console.error('Failed to fetch temp trips:', err);
      const msg =
        err.response?.status === 404
          ? 'Backend API /api/temp-trips not found. Please restart the backend server.'
          : err.response?.data?.message || 'Unable to sync temporary trips with the database.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [legacyKey, searchParams]);

  useEffect(() => {
    prewarmWhatsAppGateway();
  }, []);

  useEffect(() => {
    if (user?._id) {
      fetchTripsFromDb({ migrateLocal: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id]);

  useEffect(() => {
    const requestedTripId = searchParams.get('tripId');
    if (requestedTripId && trips.some((t) => (t._id || t.id) === requestedTripId)) {
      setActiveTripId(requestedTripId);
      const next = new URLSearchParams(searchParams);
      next.delete('tripId');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, trips]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const summary = useMemo(
    () => (activeTrip ? calculateTempTripSummary(activeTrip) : null),
    [activeTrip]
  );

  const upsertTrip = (updatedTrip) => {
    const id = updatedTrip._id || updatedTrip.id;
    setTrips((prev) => {
      const exists = prev.some((t) => (t._id || t.id) === id);
      if (exists) return prev.map((t) => ((t._id || t.id) === id ? updatedTrip : t));
      return [updatedTrip, ...prev];
    });
  };

  const handleSaveTrip = async (tripPayload) => {
    setErrorMsg('');
    setModalError('');
    setSyncing(true);
    try {
      if (editingTrip) {
        const tripId = editingTrip._id || editingTrip.id;
        const { data } = await api.put(`/temp-trips/${tripId}`, {
          name: tripPayload.name,
          members: tripPayload.members
        });
        if (data?.trip) upsertTrip(data.trip);
        setEditingTrip(null);
        setShowCreateModal(false);
        return;
      }

      const { data } = await api.post('/temp-trips', {
        clientTripId: tripPayload.id,
        name: tripPayload.name,
        members: tripPayload.members
      });

      if (data?.trip) {
        upsertTrip(data.trip);
        setActiveTripId(data.trip._id || data.trip.id);
      }
      setEditingExpense(null);
      setShowCreateModal(false);
    } catch (err) {
      const msg =
        err.response?.status === 404
          ? 'Backend API /api/temp-trips not found. Please restart the backend server.'
          : err.response?.data?.message || 'Failed to save temporary trip.';
      setModalError(msg);
      setErrorMsg(msg);
    } finally {
      setSyncing(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!activeTrip) return;
    setOpenTripMenu(false);
    setErrorMsg('');
    setSyncing(true);
    try {
      const tripId = activeTrip._id || activeTrip.id;
      const { data } = await api.put(`/temp-trips/${tripId}`, { status: newStatus });
      if (data?.trip) upsertTrip(data.trip);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update trip status.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteTrip = async () => {
    if (!activeTrip) return;
    setOpenTripMenu(false);
    const tripId = activeTrip._id || activeTrip.id;
    if (!window.confirm(`Permanently delete "${activeTrip.name}" and all its expenses?`)) return;

    setErrorMsg('');
    setSyncing(true);
    try {
      await api.delete(`/temp-trips/${tripId}`);
      setTrips((prev) => {
        const remaining = prev.filter((t) => (t._id || t.id) !== tripId);
        if (activeTripId === tripId) {
          setActiveTripId(remaining[0]?._id || remaining[0]?.id || null);
        }
        return remaining;
      });
      setEditingExpense(null);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete temporary trip.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveExpense = async (expensePayload) => {
    if (!activeTrip) return;
    const tripId = activeTrip._id || activeTrip.id;
    const exists = (activeTrip.expenses || []).some((e) => e.id === expensePayload.id);

    setErrorMsg('');
    setSyncing(true);
    try {
      const { data } = exists
        ? await api.put(`/temp-trips/${tripId}/expenses/${expensePayload.id}`, expensePayload)
        : await api.post(`/temp-trips/${tripId}/expenses`, expensePayload);

      if (data?.trip) upsertTrip(data.trip);
      setEditingExpense(null);
      setShowExpenseModal(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save expense.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!activeTrip) return;
    if (!window.confirm('Delete this expense from the trip?')) return;
    const tripId = activeTrip._id || activeTrip.id;

    setErrorMsg('');
    setSyncing(true);
    try {
      const { data } = await api.delete(`/temp-trips/${tripId}/expenses/${expenseId}`);
      if (data?.trip) upsertTrip(data.trip);
      if (editingExpense?.id === expenseId) {
        setEditingExpense(null);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete expense.');
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenWhatsApp = () => {
    if (!activeTrip || !summary) return;
    setShowWhatsAppModal(true);
  };

  const handleSaveSettlement = async (payload) => {
    if (!activeTrip) return 'No active trip selected.';
    const tripId = activeTrip._id || activeTrip.id;
    setErrorMsg('');
    setSyncing(true);
    try {
      const { data } = await api.post(`/temp-trips/${tripId}/settlements`, payload);
      if (data?.trip) upsertTrip(data.trip);
      setShowSettleModal(false);
      setPrefillTransfer(null);
      return null;
    } catch (err) {
      const msg =
        err.response?.status === 404
          ? 'Settlement API not found. Please restart the backend server.'
          : err.response?.data?.message || 'Failed to record settlement.';
      return msg;
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteSettlement = async (settlementId) => {
    if (!activeTrip) return;
    if (!window.confirm('Undo / delete this recorded settlement payment?')) return;
    const tripId = activeTrip._id || activeTrip.id;
    setErrorMsg('');
    setSyncing(true);
    try {
      const { data } = await api.delete(`/temp-trips/${tripId}/settlements/${settlementId}`);
      if (data?.trip) upsertTrip(data.trip);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete settlement payment.');
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1000px] mx-auto py-28 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 size={32} className="animate-spin text-primary-600" />
        <p className="text-sm font-bold uppercase tracking-widest">Loading Temporary Settlement Report...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24 md:pb-10">
      {/* Top Page Header Bar (Exact Group Details Match — No Sync btn) */}
      <div className="w-full max-w-[1000px] mx-auto flex items-center justify-between gap-2 px-0.5 md:px-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <ChevronLeft size={24} />
          </button>
          <h1 className="text-lg sm:text-xl font-bold truncate text-slate-900 dark:text-white">
            Temp Settlement
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingTrip(null);
            setModalError('');
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-[11px] sm:text-xs font-black uppercase tracking-wider shadow-sm transition-all active:scale-95 whitespace-nowrap shrink-0"
        >
          <Plus size={14} strokeWidth={2.75} /> New Trip
        </button>
      </div>

      {/* Notices & Errors */}
      {syncNotice && (
        <div className="w-full max-w-[1000px] mx-auto p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={15} /> {syncNotice}
        </div>
      )}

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

      {/* Compact Saved Trips Switcher Strip */}
      {trips.length > 0 && activeTrip && (
        <div className="w-full max-w-[1000px] mx-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5 md:px-0 py-0.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 mr-1 shrink-0">
            Trips ({trips.length}):
          </span>
          {trips.map((trip) => {
            const id = trip._id || trip.id;
            const isActive = id === (activeTrip._id || activeTrip.id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTripId(id);
                  setEditingExpense(null);
                  setOpenTripMenu(false);
                }}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-bold border transition-all inline-flex items-center gap-1.5 cursor-pointer shrink-0',
                  isActive
                    ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                    : 'bg-white dark:bg-[#16181d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary-400'
                )}
              >
                <span className="truncate max-w-[120px]">{trip.name}</span>
                <span
                  className={cn(
                    'text-[10px] px-1.5 rounded-full',
                    isActive ? 'bg-white/25 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  )}
                >
                  {trip.members?.length || 0}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!activeTrip ? (
        <div className="w-full max-w-[1000px] mx-auto text-center py-24 bg-white dark:bg-[#16181d] rounded-[2rem] border border-dashed border-slate-300 dark:border-slate-800 flex flex-col items-center px-6">
          <div className="p-5 bg-primary-50 dark:bg-primary-500/10 text-primary-600 dark:text-primary-400 rounded-full mb-5">
            <Compass size={42} />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">
            Start a Temporary Trip Settlement
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-7">
            Create an instant trip synced across mobile & laptop and view it as a complete enterprise-grade financial report.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingTrip(null);
              setModalError('');
              setShowCreateModal(true);
            }}
            className="bg-primary-600 hover:bg-primary-700 text-white px-7 py-3.5 rounded-xl text-sm font-black uppercase tracking-wider shadow-lg shadow-primary-500/30 flex items-center gap-2 transition-all"
          >
            <Plus size={18} strokeWidth={3} /> Create Temporary Trip
          </button>
        </div>
      ) : (
        <div className="w-full max-w-[1000px] mx-auto flex flex-col">
          {/* ================================================= */}
          {/* HERO GRADIENT BANNER (Exact Group Details Match)  */}
          {/* ================================================= */}
          <div className="relative z-20 bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 dark:from-slate-900 dark:to-slate-800 rounded-2xl md:rounded-[2rem] p-3.5 sm:p-5 md:p-8 text-white shadow-sm border-none">
            <div className="absolute inset-0 overflow-hidden rounded-2xl md:rounded-[2rem] pointer-events-none">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-blue-100 to-transparent" />
            </div>

            <div className="relative flex items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center gap-2.5 sm:gap-3.5 md:gap-5 min-w-0 flex-1">
                {/* Overlapping Manual Member Initials Cluster */}
                <div className="flex -space-x-2 sm:-space-x-3 shrink-0">
                  {(activeTrip.members || []).slice(0, 3).map((m, idx) => (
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
                  {(activeTrip.members || []).length > 3 && (
                    <div className="w-8 h-8 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center text-[10px] sm:text-xs font-black bg-white/25 backdrop-blur-xs text-white border-2 border-white shadow-md">
                      +{activeTrip.members.length - 3}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="text-base sm:text-xl md:text-3xl font-black tracking-tight leading-tight truncate">
                    {activeTrip.name}
                  </h2>
                  <p className="hidden sm:block text-blue-100/90 dark:text-slate-300 text-xs md:text-sm mt-0.5 md:mt-1 font-medium max-w-xl truncate">
                    {activeTrip.description || `Temporary settlement with ${(activeTrip.members || []).map((m) => m.name).join(', ')}`}
                  </p>
                  <p className="inline-flex items-center gap-1 text-[9.5px] md:text-xs font-semibold text-blue-100/85 dark:text-slate-400 mt-0.5 whitespace-nowrap">
                    <Calendar size={10} className="shrink-0 opacity-85 sm:w-3 sm:h-3" />
                    <span>Created {formatShortDate(activeTrip.createdAt)}</span>
                    <span className="hidden sm:inline">• By {user?.name || 'Organizer'}</span>
                  </p>
                </div>
              </div>

              {/* Right Hero Actions */}
              <div className="relative shrink-0 flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTrip(activeTrip);
                    setModalError('');
                    setShowCreateModal(true);
                  }}
                  className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl sm:rounded-2xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Users size={13} className="shrink-0 sm:w-4 sm:h-4" />
                  <span>
                    Members<span className="hidden sm:inline"> ({activeTrip.members?.length || 0})</span>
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
                              setEditingTrip(activeTrip);
                              setModalError('');
                              setShowCreateModal(true);
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                          >
                            <Edit2 size={13} className="text-primary-600" /> Edit Trip & Members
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

          {/* ================================================= */}
          {/* UNIFIED ACTION TOOLBAR DOCK (Group Details Match) */}
          {/* ================================================= */}
          <div className="w-full mt-3 md:mt-5">
            <div className="w-full bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 sm:p-2 md:p-2.5 shadow-md shadow-slate-200/50 dark:shadow-black/40 mb-4">
              <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2 w-full">
                {/* Primary row on mobile */}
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
                    title="Record who paid whom"
                  >
                    <HandCoins size={15} strokeWidth={2.5} />
                    <span>Settle Up</span>
                  </button>
                </div>

                {/* Export & Print row on mobile */}
                <div className="grid grid-cols-4 gap-1 sm:gap-1.5 md:contents">
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 sm:px-2 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                    title="Print or Save Exact Report as PDF"
                  >
                    <Printer size={12} strokeWidth={2.5} className="shrink-0 sm:w-3.5 sm:h-3.5" />
                    <span>Print</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => exportTempTripToExcel(activeTrip, summary)}
                    className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 sm:px-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 transition-all active:scale-95 whitespace-nowrap"
                    title="Export Excel Workbook (.xlsx)"
                  >
                    <FileSpreadsheet size={12} strokeWidth={2.5} className="shrink-0 sm:w-3.5 sm:h-3.5" />
                    <span>Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="w-full md:flex-1 h-[36px] md:h-[44px] px-1 sm:px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 shadow-xs transition-all active:scale-95 whitespace-nowrap"
                    title="Share Summary on WhatsApp"
                  >
                    <WhatsAppIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 fill-current shrink-0" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowEmailModal(true)}
                    className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 sm:px-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-[10px] sm:text-[11px] md:text-sm font-bold flex items-center justify-center gap-1 transition-all active:scale-95 whitespace-nowrap"
                    title="Email Settlement Report PDF"
                  >
                    <Mail size={12} strokeWidth={2.5} className="shrink-0 sm:w-3.5 sm:h-3.5" />
                    <span>Email</span>
                  </button>
                </div>
              </div>
            </div>

            {/* ================================================= */}
            {/* FULL ENTERPRISE REPORT AS THE MAIN PAGE           */}
            {/* ================================================= */}
            <TempSettlementReport
              ref={reportRef}
              trip={activeTrip}
              summary={summary}
              ownerName={user?.name}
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
      )}

      {/* Create / Edit Trip & Members Modal */}
      {showCreateModal && (
        <CreateTempTripModal
          isOpen={showCreateModal}
          onClose={() => {
            setShowCreateModal(false);
            setEditingTrip(null);
            setModalError('');
          }}
          onSave={handleSaveTrip}
          initialTrip={editingTrip}
          defaultUserName={user?.name || ''}
          submitError={modalError}
          isSaving={syncing}
        />
      )}

      {/* Add / Edit Expense Modal */}
      <AnimatePresence>
        {showExpenseModal && activeTrip && (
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
                key={`${activeTrip._id || activeTrip.id}_${(activeTrip.members || []).map((m) => m.id).join(',')}_${editingExpense?.id || 'new'}`}
                members={activeTrip.members || []}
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
      {/* Record Settlement Modal */}
      {showSettleModal && activeTrip && (
        <TempSettleUpModal
          isOpen={showSettleModal}
          onClose={() => {
            setShowSettleModal(false);
            setPrefillTransfer(null);
          }}
          trip={activeTrip}
          summary={summary}
          prefillTransfer={prefillTransfer}
          onSaveSettlement={handleSaveSettlement}
          isSaving={syncing}
        />
      )}

      {/* Email Report Modal */}
      {showEmailModal && activeTrip && (
        <TempEmailReportModal
          isOpen={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          trip={activeTrip}
          summary={summary}
          ownerName={user?.name}
        />
      )}

      {/* WhatsApp Report Modal */}
      {showWhatsAppModal && activeTrip && (
        <TempWhatsAppReportModal
          isOpen={showWhatsAppModal}
          onClose={() => setShowWhatsAppModal(false)}
          trip={activeTrip}
          summary={summary}
          currentUser={user}
        />
      )}
    </div>
  );
};

export default TempSettlement;
