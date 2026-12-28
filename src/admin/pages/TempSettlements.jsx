import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  RefreshCw,
  Download,
  Search,
  LayoutGrid,
  List,
  Wallet,
  Receipt,
  Users,
  Eye,
  Trash2,
  FileSpreadsheet,
  FolderSearch,
  CheckCircle2,
  Archive,
  Activity
} from 'lucide-react';
import api from '../../utils/api';
import { cn } from '../../utils/cn';
import {
  formatInr,
  formatShortDate,
  getTempTripReportId,
  downloadTempSettlementPdf,
  exportTempTripToExcel
} from '../../utils/tempSettlementEngine';

const TempSettlements = () => {
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [stats, setStats] = useState({
    totalTrips: 0,
    activeTrips: 0,
    settledTrips: 0,
    archivedTrips: 0,
    totalVolume: 0,
    totalExpenses: 0,
    totalMembers: 0,
    uniqueOwners: 0
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [viewMode, setViewMode] = useState('table');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const fetchTempTrips = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page,
        limit: 15,
        search,
        status: status !== 'all' ? status : '',
        sort
      });
      const { data } = await api.get(`/admin/temp-trips?${params}`);
      setTrips(data.trips || []);
      setTotalPages(data.pages || 1);
      setTotalCount(data.total || 0);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      console.error('Error fetching admin temp trips:', err);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, sort]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTempTrips();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchTempTrips]);

  const handleOpenDrawer = (trip) => {
    const tripId = trip?._id || trip?.id;
    if (!tripId) return;
    navigate(`/admin/temp-settlements/${tripId}`);
  };

  const handleTripUpdated = (updatedTrip) => {
    const id = updatedTrip._id || updatedTrip.id;
    setTrips((prev) => prev.map((t) => ((t._id || t.id) === id ? updatedTrip : t)));
    fetchTempTrips();
  };

  const handleTripDeleted = (tripId) => {
    setTrips((prev) => prev.filter((t) => (t._id || t.id) !== tripId));
    fetchTempTrips();
  };

  const handleDeleteClick = async (e, trip) => {
    e.stopPropagation();
    const id = trip._id || trip.id;
    if (!window.confirm(`Permanently delete "${trip.name}" (${getTempTripReportId(trip)})?`)) return;
    try {
      await api.delete(`/admin/temp-trips/${id}`);
      handleTripDeleted(id);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete temporary settlement.');
    }
  };

  const handleQuickStatusToggle = async (e, trip, nextStatus) => {
    e.stopPropagation();
    const id = trip._id || trip.id;
    try {
      const { data } = await api.put(`/admin/temp-trips/${id}`, { status: nextStatus });
      if (data?.trip) handleTripUpdated(data.trip);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status.');
    }
  };

  const handleExportCSV = () => {
    if (trips.length === 0) {
      alert('No temporary settlements to export.');
      return;
    }
    const headers = ['Report ID', 'Trip Name', 'Owner', 'Owner Email', 'Status', 'Members', 'Expenses', 'Total Spend (INR)', 'Transfers', 'Updated At'];
    const rows = trips.map((t) => [
      getTempTripReportId(t),
      `"${(t.name || '').replace(/"/g, '""')}"`,
      `"${(t.owner?.name || '').replace(/"/g, '""')}"`,
      t.owner?.email || '',
      (t.status || 'active').toUpperCase(),
      t.summary?.memberCount || t.members?.length || 0,
      t.summary?.expenseCount || t.expenses?.length || 0,
      Number(t.summary?.totalSpent || 0).toFixed(2),
      t.summary?.transferCount || t.summary?.settlements?.length || 0,
      new Date(t.updatedAt).toISOString()
    ]);

    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `temp_settlements_export_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const statusBadge = (st) => {
    if (st === 'settled') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20">
          <CheckCircle2 size={10} /> Settled
        </span>
      );
    }
    if (st === 'archived') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          <Archive size={10} /> Archived
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/20">
        <Activity size={10} /> Active
      </span>
    );
  };

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="p-2 rounded-xl bg-blue-600 text-white shadow-md shadow-blue-500/20">
              <Compass size={20} />
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              Temporary Settlements
            </h1>
          </div>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400">
            Enterprise console to monitor, audit, export reports, manage lifecycle status, and moderate all user temporary trips stored in MongoDB.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchTempTrips}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-blue-500/20 transition-all"
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#16181d] rounded-2xl p-5 border border-slate-200 dark:border-slate-800/60 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-blue-600" />
          <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 w-fit mb-3">
            <Compass size={20} />
          </div>
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Total Temp Trips</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.totalTrips}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            {stats.activeTrips} Active • {stats.settledTrips} Settled • {stats.archivedTrips} Archived
          </p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl p-5 border border-slate-200 dark:border-slate-800/60 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-600" />
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 w-fit mb-3">
            <Wallet size={20} />
          </div>
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Tracked Volume</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white font-mono mt-1">{formatInr(stats.totalVolume)}</p>
          <p className="text-[11px] text-slate-400 mt-1">Across all logged expenses</p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl p-5 border border-slate-200 dark:border-slate-800/60 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-600" />
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 w-fit mb-3">
            <Receipt size={20} />
          </div>
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Logged Expenses</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.totalExpenses}</p>
          <p className="text-[11px] text-slate-400 mt-1">Synced to MongoDB</p>
        </div>

        <div className="bg-white dark:bg-[#16181d] rounded-2xl p-5 border border-slate-200 dark:border-slate-800/60 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 w-fit mb-3">
            <Users size={20} />
          </div>
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Unique Owners</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.uniqueOwners}</p>
          <p className="text-[11px] text-slate-400 mt-1">{stats.totalMembers} total manual members</p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search trip name, Report ID, owner, or member..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-xs outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-xs font-bold outline-none focus:border-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="settled">Settled</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0f1115] border border-slate-200 dark:border-slate-800 text-xs font-bold outline-none focus:border-blue-500"
          >
            <option value="newest">Recently Updated</option>
            <option value="oldest">Oldest First</option>
            <option value="highest_spend">Highest Spend</option>
            <option value="most_expenses">Most Expenses</option>
          </select>

          <div className="flex bg-slate-100 dark:bg-[#0f1115] p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'p-1.5 rounded-lg transition-colors',
                viewMode === 'table' ? 'bg-white dark:bg-[#1e2128] text-blue-600 shadow-xs' : 'text-slate-400 hover:text-slate-700'
              )}
              title="Table view"
            >
              <List size={16} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={cn(
                'p-1.5 rounded-lg transition-colors',
                viewMode === 'grid' ? 'bg-white dark:bg-[#1e2128] text-blue-600 shadow-xs' : 'text-slate-400 hover:text-slate-700'
              )}
              title="Card view"
            >
              <LayoutGrid size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      {loading && trips.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 gap-4 bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm">
          <RefreshCw className="animate-spin text-blue-600" size={28} />
          <p className="text-xs font-black text-slate-500 uppercase tracking-widest">Loading Temporary Settlements...</p>
        </div>
      ) : trips.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 gap-3 bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm text-slate-400">
          <FolderSearch size={44} className="opacity-25" />
          <p className="text-sm font-black text-slate-500 uppercase tracking-widest">No Temporary Settlements Found</p>
          <p className="text-xs">Try adjusting your search query or filters.</p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/60 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3.5 px-4">Trip & Report ID</th>
                  <th className="py-3.5 px-4">Owner</th>
                  <th className="py-3.5 px-3 text-center">Members</th>
                  <th className="py-3.5 px-3 text-center">Expenses</th>
                  <th className="py-3.5 px-4 text-right">Total Spend</th>
                  <th className="py-3.5 px-3 text-center">Status</th>
                  <th className="py-3.5 px-3">Updated</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {trips.map((trip) => {
                  const id = trip._id || trip.id;
                  const reportId = getTempTripReportId(trip);
                  const totalSpent = trip.summary?.totalSpent || 0;
                  const expCount = trip.summary?.expenseCount ?? trip.expenses?.length ?? 0;
                  const memberCount = trip.summary?.memberCount ?? trip.members?.length ?? 0;
                  return (
                    <tr
                      key={id}
                      onClick={() => handleOpenDrawer(trip)}
                      className="hover:bg-slate-50/80 dark:hover:bg-white/5 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-black text-slate-900 dark:text-white text-sm">{trip.name}</div>
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">{reportId}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={trip.owner?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(trip.owner?.name || 'U')}&background=2563eb&color=fff`}
                            alt={trip.owner?.name || 'Owner'}
                            className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[140px]">{trip.owner?.name || 'Unknown'}</div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[160px]">{trip.owner?.email || '-'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">{memberCount}</td>
                      <td className="py-3.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">{expCount}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-black text-slate-900 dark:text-white whitespace-nowrap">{formatInr(totalSpent)}</td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">{statusBadge(trip.status)}</td>
                      <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap">{formatShortDate(trip.updatedAt)}</td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleOpenDrawer(trip)}
                            title="Inspect & Manage"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadTempSettlementPdf(trip, trip.summary)}
                            title="Download PDF Report"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                          >
                            <Download size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportTempTripToExcel(trip, trip.summary)}
                            title="Export Excel"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                          >
                            <FileSpreadsheet size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteClick(e, trip)}
                            title="Delete Trip"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {trips.map((trip) => {
            const id = trip._id || trip.id;
            const reportId = getTempTripReportId(trip);
            return (
              <div
                key={id}
                onClick={() => handleOpenDrawer(trip)}
                className="bg-white dark:bg-[#16181d] rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm hover:border-blue-400 dark:hover:border-blue-500/50 transition-all cursor-pointer overflow-hidden flex flex-col"
              >
                <div className="h-1 bg-gradient-to-r from-blue-600 to-emerald-500" />
                <div className="p-5 flex-1 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-black text-slate-900 dark:text-white truncate">{trip.name}</h3>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5">{reportId}</p>
                    </div>
                    {statusBadge(trip.status)}
                  </div>

                  <div className="flex items-center gap-2.5 text-xs">
                    <img
                      src={trip.owner?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(trip.owner?.name || 'U')}&background=2563eb&color=fff`}
                      alt={trip.owner?.name || 'Owner'}
                      className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{trip.owner?.name || 'Unknown'}</div>
                      <div className="text-[10px] text-slate-400 truncate">{trip.owner?.email || '-'}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Spend</p>
                      <p className="text-xs font-black font-mono text-slate-900 dark:text-white mt-0.5">{formatInr(trip.summary?.totalSpent || 0)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Members</p>
                      <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">{trip.summary?.memberCount || 0}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Expenses</p>
                      <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">{trip.summary?.expenseCount || 0}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 mt-auto" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={trip.status || 'active'}
                      onChange={(e) => handleQuickStatusToggle(e, trip, e.target.value)}
                      className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none"
                    >
                      <option value="active">Active</option>
                      <option value="settled">Settled</option>
                      <option value="archived">Archived</option>
                    </select>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => downloadTempSettlementPdf(trip, trip.summary)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                        title="Download PDF"
                      >
                        <Download size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteClick(e, trip)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 pt-2">
          <span className="text-xs font-bold text-slate-500">
            Showing Page {page} of {totalPages} ({totalCount} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="px-4 py-2 bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-50 hover:bg-slate-50 transition-colors shadow-sm"
            >
              Previous
            </button>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
              className="px-4 py-2 bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-50 hover:bg-slate-50 transition-colors shadow-sm"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default TempSettlements;
