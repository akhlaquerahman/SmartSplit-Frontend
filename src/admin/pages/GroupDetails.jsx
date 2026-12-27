import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  Plus,
  UserPlus,
  Download,
  FileSpreadsheet,
  Mail,
  Edit2,
  Trash2,
  X,
  UploadCloud,
  RefreshCw,
  Shield,
  Users,
  Search,
  Archive,
  AlertTriangle,
  Loader2,
  MessageCircle,
  QrCode
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../../utils/api';
import useAuthStore from '../../store/useAuthStore';
import GroupAvatarCluster from '../../components/groups/GroupAvatarCluster';
import EnterpriseGroupReport, { WhatsAppIcon } from '../../components/reports/EnterpriseGroupReport';
import PrintableReport from '../../components/reports/PrintableReport';
import EmailReportModal from '../../components/reports/EmailReportModal';
import ProofViewer from '../../components/ProofViewer';
import ChatDrawer from '../../components/ChatDrawer';
import { exportGroupToExcel } from '../../utils/reportExportUtils';

const formatLocalDateInput = (value) => {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const formatLocalTimeInput = (value) => {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '00:00';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const AdminGroupDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuthStore();

  const printReportRef = useRef(null);
  const enterpriseReportRef = useRef(null);

  const [group, setGroup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Modals
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [viewReceiptUrl, setViewReceiptUrl] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [openGroupMenu, setOpenGroupMenu] = useState(false);

  // Settle Up Modal
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [settlementForm, setSettlementForm] = useState({
    payerId: '',
    receiverId: '',
    amount: '',
    paymentType: 'UPI',
    status: 'completed',
    screenshot: '',
    note: ''
  });
  const [submittingSettlement, setSubmittingSettlement] = useState(false);
  const [settlementError, setSettlementError] = useState('');

  // Edit Group Modal
  const [showEditGroupModal, setShowEditGroupModal] = useState(false);
  const [editGroupForm, setEditGroupForm] = useState({
    name: '',
    description: '',
    category: 'General',
    isArchived: false
  });
  const [savingGroup, setSavingGroup] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);

  // Manage Members Modal
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [memberEmailInput, setMemberEmailInput] = useState('');
  const [memberRoleInput, setMemberRoleInput] = useState('member');
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [memberActionLoading, setMemberActionLoading] = useState(false);
  const [memberActionError, setMemberActionError] = useState('');

  // Add Expense Modal
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [addExpenseForm, setAddExpenseForm] = useState({
    description: '',
    amount: '',
    category: 'General',
    splitType: 'equal',
    paidBy: '',
    receipt: '',
    paymentMethod: 'UPI',
    date: formatLocalDateInput(new Date()),
    time: formatLocalTimeInput(new Date())
  });
  const [addParticipants, setAddParticipants] = useState([]);
  const [addCustomShares, setAddCustomShares] = useState({});
  const [addExpenseError, setAddExpenseError] = useState('');
  const [submittingAddExpense, setSubmittingAddExpense] = useState(false);

  // Edit Expense Modal
  const [showEditExpenseModal, setShowEditExpenseModal] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [editExpenseForm, setEditExpenseForm] = useState({
    description: '',
    amount: '',
    category: 'General',
    splitType: 'equal',
    paidBy: '',
    receipt: '',
    paymentMethod: 'UPI',
    date: '',
    time: ''
  });
  const [editOriginalDateInfo, setEditOriginalDateInfo] = useState({ date: '', time: '', iso: '' });
  const [editParticipants, setEditParticipants] = useState([]);
  const [editCustomShares, setEditCustomShares] = useState({});
  const [editExpenseError, setEditExpenseError] = useState('');
  const [submittingEditExpense, setSubmittingEditExpense] = useState(false);

  const handlePrint = useReactToPrint({
    contentRef: printReportRef,
    content: () => printReportRef.current,
    documentTitle: `SmartSplit_Admin_Report_${group?.name || 'Document'}`
  });

  const fetchGroupDetails = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const res = await api.get(`/admin/groups/${id}`);
        const data = res.data?.group ? { ...res.data.group, ...res.data } : res.data;
        setGroup(data);
      } catch (err) {
        console.error('Error fetching admin group details:', err);
        setError(err.response?.data?.message || 'Failed to load workspace details.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    fetchGroupDetails();
  }, [fetchGroupDetails]);

  useEffect(() => {
    if (!group?.members) return;
    const memberIds = group.members.map((m) => (m.user?._id || m.user || '').toString()).filter(Boolean);
    setAddParticipants(memberIds);
    setAddCustomShares(memberIds.reduce((acc, uid) => ({ ...acc, [uid]: '' }), {}));
    if (memberIds.length > 0 && !addExpenseForm.paidBy) {
      setAddExpenseForm((prev) => ({ ...prev, paidBy: memberIds[0] }));
    }
  }, [group?.members]);

  // Search platform users for adding to group
  useEffect(() => {
    if (!showMembersModal) return;
    let active = true;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const res = await api.get('/admin/users', {
          params: { search: memberEmailInput.trim(), limit: 15 }
        });
        if (!active) return;
        const users = res.data?.users || res.data || [];
        const existingIds = new Set(
          (group?.members || []).map((m) => (m.user?._id || m.user || '').toString())
        );
        setUserSearchResults(users.filter((u) => !existingIds.has(String(u._id))));
      } catch (err) {
        console.error('Error searching users:', err);
      } finally {
        if (active) setSearchingUsers(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [showMembersModal, memberEmailInput, group?.members]);

  const expenses = group?.expenses || [];
  const settlements = group?.settlements || [];
  const members = group?.members || [];

  const handleExportExcel = () => {
    if (!group) return;
    exportGroupToExcel(group, expenses, settlements, group.summary || {});
  };

  // Group Update / Delete
  const handleOpenEditGroup = () => {
    if (!group) return;
    setEditGroupForm({
      name: group.name || '',
      description: group.description || '',
      category: group.category || 'General',
      isArchived: Boolean(group.isArchived)
    });
    setShowEditGroupModal(true);
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    if (!editGroupForm.name.trim()) return;
    setSavingGroup(true);
    try {
      await api.put(`/admin/groups/${id}`, editGroupForm);
      setShowEditGroupModal(false);
      await fetchGroupDetails({ silent: true });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update workspace.');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (
      !window.confirm(
        `Delete workspace "${group?.name}" permanently? All expenses and settlements in this workspace will be removed.`
      )
    ) {
      return;
    }
    setDeletingGroup(true);
    try {
      await api.delete(`/admin/groups/${id}`);
      navigate('/admin/groups');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete workspace.');
      setDeletingGroup(false);
    }
  };

  // Member Management
  const handleAddMember = async ({ email, userId }) => {
    setMemberActionError('');
    setMemberActionLoading(true);
    try {
      await api.post(`/admin/groups/${id}/members`, {
        ...(userId ? { userId } : { email }),
        role: memberRoleInput
      });
      setMemberEmailInput('');
      await fetchGroupDetails({ silent: true });
    } catch (err) {
      setMemberActionError(err.response?.data?.message || 'Failed to add member.');
    } finally {
      setMemberActionLoading(false);
    }
  };

  const handleRemoveMember = async (userId, name) => {
    if (!window.confirm(`Remove ${name || 'this member'} from "${group?.name}"?`)) return;
    setMemberActionError('');
    setMemberActionLoading(true);
    try {
      await api.delete(`/admin/groups/${id}/members/${userId}`);
      await fetchGroupDetails({ silent: true });
    } catch (err) {
      setMemberActionError(err.response?.data?.message || 'Failed to remove member.');
    } finally {
      setMemberActionLoading(false);
    }
  };

  // Settlement Admin Action
  const handleRespondSettlement = async (settlementId, action) => {
    try {
      if (action === 'accept') {
        await api.patch(`/admin/settlements/${settlementId}/force-complete`, {
          ownerCompletionReason: 'Approved & force-completed by Administrator from Workspace Report'
        });
      } else {
        await api.patch(`/admin/settlements/${settlementId}/reject`, {
          rejectionReason: 'Rejected by Administrator from Workspace Report'
        });
      }
      await fetchGroupDetails({ silent: true });
      return true;
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update settlement status.');
      return false;
    }
  };

  // Add Expense Helpers
  const addPreviewShares = useMemo(() => {
    const amount = parseFloat(addExpenseForm.amount) || 0;
    if (addParticipants.length === 0) return [];
    if (addExpenseForm.splitType === 'equal') {
      const base = Number((amount / addParticipants.length).toFixed(2));
      return addParticipants.map((uid, idx) => {
        const mem = members.find((m) => (m.user?._id || m.user || '').toString() === uid);
        const share =
          idx === addParticipants.length - 1
            ? Number((amount - base * (addParticipants.length - 1)).toFixed(2))
            : base;
        return { userId: uid, name: mem?.user?.name || 'Member', amount: share || 0 };
      });
    }
    return addParticipants.map((uid) => {
      const mem = members.find((m) => (m.user?._id || m.user || '').toString() === uid);
      return { userId: uid, name: mem?.user?.name || 'Member', amount: Number(addCustomShares[uid] || 0) };
    });
  }, [addExpenseForm.amount, addExpenseForm.splitType, addParticipants, addCustomShares, members]);

  const handleOpenAddExpense = () => {
    const now = new Date();
    const firstMemberId = (members[0]?.user?._id || members[0]?.user || '').toString();
    setAddExpenseForm({
      description: '',
      amount: '',
      category: 'General',
      splitType: 'equal',
      paidBy: firstMemberId,
      receipt: '',
      paymentMethod: 'UPI',
      date: formatLocalDateInput(now),
      time: formatLocalTimeInput(now)
    });
    const ids = members.map((m) => (m.user?._id || m.user || '').toString()).filter(Boolean);
    setAddParticipants(ids);
    setAddCustomShares(ids.reduce((acc, uid) => ({ ...acc, [uid]: '' }), {}));
    setAddExpenseError('');
    setShowAddExpenseModal(true);
  };

  const handleSaveAddExpense = async (e) => {
    e.preventDefault();
    setAddExpenseError('');
    const amount = parseFloat(addExpenseForm.amount);
    if (!amount || amount <= 0) {
      setAddExpenseError('Please enter a valid amount greater than zero.');
      return;
    }
    if (addParticipants.length === 0) {
      setAddExpenseError('Please select at least one participant.');
      return;
    }
    if (!addExpenseForm.paidBy) {
      setAddExpenseError('Please select who paid for this expense.');
      return;
    }

    const combinedDate = new Date(`${addExpenseForm.date}T${addExpenseForm.time || '00:00'}:00`);
    if (Number.isNaN(combinedDate.getTime())) {
      setAddExpenseError('Please enter a valid expense date and time.');
      return;
    }

    const base = Number((amount / addParticipants.length).toFixed(2));
    const splitDetails = addParticipants.map((uid, idx) => {
      const share =
        addExpenseForm.splitType === 'equal'
          ? idx === addParticipants.length - 1
            ? Number((amount - base * (addParticipants.length - 1)).toFixed(2))
            : base
          : Number(addCustomShares[uid] || 0);
      return { user: uid, amount: share };
    });

    const splitSum = splitDetails.reduce((s, item) => s + item.amount, 0);
    if (Math.abs(splitSum - amount) > 0.1) {
      setAddExpenseError('Split amount does not match total expense. Please adjust shares.');
      return;
    }

    setSubmittingAddExpense(true);
    try {
      await api.post(`/admin/groups/${id}/expenses`, {
        description: addExpenseForm.description,
        amount,
        category: addExpenseForm.category,
        splitType: addExpenseForm.splitType,
        paidBy: addExpenseForm.paidBy,
        receipt: addExpenseForm.receipt,
        paymentMethod: addExpenseForm.paymentMethod,
        date: combinedDate.toISOString(),
        participants: addParticipants,
        splitDetails
      });
      setShowAddExpenseModal(false);
      await fetchGroupDetails({ silent: true });
    } catch (err) {
      setAddExpenseError(err.response?.data?.message || 'Failed to add expense.');
    } finally {
      setSubmittingAddExpense(false);
    }
  };

  // Edit Expense Helpers
  const editPreviewShares = useMemo(() => {
    const amount = parseFloat(editExpenseForm.amount) || 0;
    if (editParticipants.length === 0) return [];
    if (editExpenseForm.splitType === 'equal') {
      const base = Number((amount / editParticipants.length).toFixed(2));
      return editParticipants.map((uid, idx) => {
        const mem = members.find((m) => (m.user?._id || m.user || '').toString() === uid);
        const share =
          idx === editParticipants.length - 1
            ? Number((amount - base * (editParticipants.length - 1)).toFixed(2))
            : base;
        return { userId: uid, name: mem?.user?.name || 'Member', amount: share || 0 };
      });
    }
    return editParticipants.map((uid) => {
      const mem = members.find((m) => (m.user?._id || m.user || '').toString() === uid);
      return { userId: uid, name: mem?.user?.name || 'Member', amount: Number(editCustomShares[uid] || 0) };
    });
  }, [editExpenseForm.amount, editExpenseForm.splitType, editParticipants, editCustomShares, members]);

  const handleOpenEditExpense = (expense) => {
    const sourceDate = expense.date || expense.createdAt || new Date().toISOString();
    const localDate = formatLocalDateInput(sourceDate);
    const localTime = formatLocalTimeInput(sourceDate);

    setEditingExpenseId(expense._id);
    setEditOriginalDateInfo({
      date: localDate,
      time: localTime,
      iso: new Date(sourceDate).toISOString()
    });
    setEditExpenseForm({
      description: expense.description || '',
      amount: String(expense.amount ?? ''),
      category: expense.category || 'General',
      splitType: expense.splitType || 'equal',
      paidBy: (expense.paidBy?._id || expense.paidBy || '').toString(),
      receipt: expense.receipt || '',
      paymentMethod: expense.paymentMethod || 'UPI',
      date: localDate,
      time: localTime
    });

    const pIds = (expense.participants || []).map((p) => (p._id || p).toString()).filter(Boolean);
    setEditParticipants(pIds);

    const sharesMap = {};
    members.forEach((m) => {
      const uid = (m.user?._id || m.user || '').toString();
      if (uid) sharesMap[uid] = '';
    });
    if (expense.splitType === 'unequal' && Array.isArray(expense.splitDetails)) {
      expense.splitDetails.forEach((s) => {
        const uid = (s.user?._id || s.user || '').toString();
        if (uid) sharesMap[uid] = String(s.amount ?? '');
      });
    }
    setEditCustomShares(sharesMap);
    setEditExpenseError('');
    setShowEditExpenseModal(true);
  };

  const handleSaveEditExpense = async (e) => {
    e.preventDefault();
    if (!editingExpenseId) return;
    setEditExpenseError('');

    const amount = parseFloat(editExpenseForm.amount);
    if (!amount || amount <= 0) {
      setEditExpenseError('Please enter a valid amount greater than zero.');
      return;
    }
    if (editParticipants.length === 0) {
      setEditExpenseError('Please select at least one participant.');
      return;
    }
    if (!editExpenseForm.paidBy) {
      setEditExpenseError('Please select who paid for this expense.');
      return;
    }
    if (!editExpenseForm.date) {
      setEditExpenseError('Please select a valid expense date.');
      return;
    }

    let resolvedIsoDate = editOriginalDateInfo.iso;
    if (
      editExpenseForm.date !== editOriginalDateInfo.date ||
      editExpenseForm.time !== editOriginalDateInfo.time ||
      !resolvedIsoDate
    ) {
      const combined = new Date(`${editExpenseForm.date}T${editExpenseForm.time || '00:00'}:00`);
      if (Number.isNaN(combined.getTime())) {
        setEditExpenseError('Please enter a valid expense date and time.');
        return;
      }
      resolvedIsoDate = combined.toISOString();
    }

    const base = Number((amount / editParticipants.length).toFixed(2));
    const splitDetails = editParticipants.map((uid, idx) => {
      const share =
        editExpenseForm.splitType === 'equal'
          ? idx === editParticipants.length - 1
            ? Number((amount - base * (editParticipants.length - 1)).toFixed(2))
            : base
          : Number(editCustomShares[uid] || 0);
      return { user: uid, amount: share };
    });

    const splitSum = splitDetails.reduce((s, item) => s + item.amount, 0);
    if (Math.abs(splitSum - amount) > 0.1) {
      setEditExpenseError('Split amount does not match total expense. Please adjust shares.');
      return;
    }

    setSubmittingEditExpense(true);
    try {
      const { time: _omitTime, ...rest } = editExpenseForm;
      await api.put(`/expenses/${editingExpenseId}`, {
        ...rest,
        date: resolvedIsoDate,
        amount,
        groupId: id,
        participants: editParticipants,
        splitDetails
      });
      setShowEditExpenseModal(false);
      setEditingExpenseId(null);
      await fetchGroupDetails({ silent: true });
    } catch (err) {
      setEditExpenseError(err.response?.data?.message || 'Unable to update expense.');
    } finally {
      setSubmittingEditExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Are you sure you want to delete this expense? This action cannot be undone.')) {
      return;
    }
    try {
      await api.delete(`/expenses/${expenseId}`);
      await fetchGroupDetails({ silent: true });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete expense.');
    }
  };

  const handleOpenSettlementModal = () => {
    const suggested = group?.summary?.settlements?.[0];
    setSettlementForm({
      payerId: suggested?.from ? String(suggested.from) : (members[0]?.user?._id || ''),
      receiverId: suggested?.to ? String(suggested.to) : (members[1]?.user?._id || ''),
      amount: suggested?.amount ? String(Number(suggested.amount).toFixed(2)) : '',
      paymentType: 'UPI',
      status: 'completed',
      screenshot: '',
      note: ''
    });
    setSettlementError('');
    setShowSettlementModal(true);
  };

  const handleSettlementScreenshotUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSettlementError('Screenshot must be less than 5MB');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setSettlementForm((prev) => ({ ...prev, screenshot: reader.result }));
    reader.readAsDataURL(file);
  };

  const handleCreateAdminSettlement = async (e) => {
    e.preventDefault();
    setSettlementError('');
    const parsedAmount = Number(settlementForm.amount);
    if (!settlementForm.payerId || !settlementForm.receiverId) {
      setSettlementError('Please select both payer and receiver.');
      return;
    }
    if (settlementForm.payerId === settlementForm.receiverId) {
      setSettlementError('Payer and receiver must be different members.');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      setSettlementError('Please enter a valid positive settlement amount.');
      return;
    }

    setSubmittingSettlement(true);
    try {
      await api.post(`/admin/groups/${id}/settlements`, {
        ...settlementForm,
        amount: parsedAmount
      });
      setShowSettlementModal(false);
      await fetchGroupDetails({ silent: true });
    } catch (err) {
      setSettlementError(err.response?.data?.message || 'Failed to record settlement.');
    } finally {
      setSubmittingSettlement(false);
    }
  };

  const handleImageUpload = (event, setter) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('Receipt image must be less than 5MB');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setter((prev) => ({ ...prev, receipt: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  if (loading && !group) {
    return (
      <div className="flex flex-col items-center justify-center h-[65vh] gap-3">
        <Loader2 className="animate-spin text-primary-600" size={38} />
        <p className="text-xs font-black uppercase tracking-widest text-slate-400">
          Loading Enterprise Workspace Report...
        </p>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] bg-white dark:bg-[#16181d] rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center">
        <AlertTriangle size={44} className="text-amber-500 mb-3" />
        <h2 className="text-xl font-black text-slate-900 dark:text-white">Workspace Not Found</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-md">{error || 'Unable to locate this group workspace.'}</p>
        <button
          onClick={() => navigate('/admin/groups')}
          className="mt-5 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold cursor-pointer"
        >
          Back to Workspaces
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-16">
      {/* Top Breadcrumb Bar */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/admin/groups')}
            className="p-1.5 sm:p-2 -ml-1 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            title="Back to Workspace Management"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="text-sm sm:text-xl font-black text-slate-900 dark:text-white truncate">
                Workspace Details <span className="hidden sm:inline">&amp; Report</span>
              </h1>
              <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0 whitespace-nowrap">
                <Shield size={9} /> <span className="sm:hidden">Admin</span><span className="hidden sm:inline">Admin Console</span>
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Owner: <strong className="text-slate-700 dark:text-slate-300">{group.createdBy?.name || 'Unknown'}</strong> • {new Date(group.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchGroupDetails({ silent: true })}
          disabled={refreshing}
          className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
          title="Refresh workspace details"
        >
          <RefreshCw size={13} className={refreshing ? 'animate-spin text-primary-600' : ''} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-4 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Enterprise Blue Workspace Hero Banner */}
      <div className="w-full max-w-[1000px] mx-auto space-y-3 sm:space-y-4">
        <div className="relative z-20 bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 dark:from-slate-900 dark:to-slate-800 rounded-2xl md:rounded-[2rem] p-4 sm:p-5 md:p-8 text-white shadow-sm">
          <div className="absolute inset-0 overflow-hidden rounded-2xl md:rounded-[2rem] pointer-events-none">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-blue-100 to-transparent" />
          </div>

          <div className="relative flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
              <GroupAvatarCluster members={members} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h2 className="text-base sm:text-xl md:text-3xl font-black tracking-tight truncate">{group.name}</h2>
                  <span className="text-[9px] sm:text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-white/20 text-white shrink-0">
                    {group.category || 'General'}
                  </span>
                  {group.isArchived && (
                    <span className="text-[9px] sm:text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 shrink-0">
                      Archived
                    </span>
                  )}
                </div>
                <p className="text-blue-100/90 dark:text-slate-300 text-[10px] sm:text-xs md:text-sm mt-0.5 sm:mt-1 max-w-xl line-clamp-1 sm:line-clamp-2">
                  {group.description || 'No description provided for this workspace.'}
                </p>
              </div>
            </div>

            <div className="relative shrink-0 flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setMemberActionError('');
                  setShowMembersModal(true);
                }}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl sm:rounded-2xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-2xs"
                title="Manage & Add Group Members"
              >
                <Users size={13} className="shrink-0 sm:w-4 sm:h-4" />
                <span>
                  Members<span className="hidden sm:inline"> ({members.length})</span>
                </span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenGroupMenu((prev) => !prev);
                  }}
                  aria-expanded={openGroupMenu}
                  aria-label="Group options"
                  className="p-1.5 sm:p-2 hover:bg-white/15 active:bg-white/25 rounded-xl text-white transition-colors cursor-pointer"
                  title="Edit or Delete Group"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 12.75a.75.75 0 110-1.5.75.75 0 010 1.5zM12 18.75a.75.75 0 110-1.5.75.75 0 010 1.5z" />
                  </svg>
                </button>

                <AnimatePresence>
                  {openGroupMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setOpenGroupMenu(false)} />
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -8 }}
                        transition={{ duration: 0.15 }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-full mt-2 w-44 z-50 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-1.5 shadow-2xl text-slate-800 dark:text-white"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenGroupMenu(false);
                            handleOpenEditGroup();
                          }}
                          className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <Edit2 size={14} className="text-primary-600 dark:text-primary-400" /> Edit Group
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenGroupMenu(false);
                            handleDeleteGroup();
                          }}
                          disabled={deletingGroup}
                          className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center gap-2.5 cursor-pointer transition-colors disabled:opacity-50"
                        >
                          <Trash2 size={14} /> {deletingGroup ? 'Deleting...' : 'Delete Group'}
                        </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* Unified Enterprise Action Control Dock */}
        <div className="w-full bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 sm:p-2 md:p-2.5 shadow-md shadow-slate-200/50 dark:shadow-black/40">
          <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2.5 w-full">
            <div className="grid grid-cols-3 gap-1.5 md:contents">
              <button
                type="button"
                onClick={handleOpenAddExpense}
                className="w-full md:flex-1 h-[38px] md:h-[44px] px-1.5 sm:px-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer md:order-1 whitespace-nowrap"
              >
                <Plus size={14} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                <span>Add Expense</span>
              </button>

              <button
                type="button"
                onClick={handleOpenSettlementModal}
                className="w-full md:flex-1 h-[38px] md:h-[44px] px-1.5 sm:px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer md:order-2 whitespace-nowrap"
                title="Record or Request Settlement"
              >
                <QrCode size={13} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                <span>Settle Up</span>
              </button>

              <button
                type="button"
                onClick={() => setShowChat(true)}
                className="w-full md:flex-1 h-[38px] md:h-[44px] px-1.5 sm:px-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 bg-slate-50/80 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-7 whitespace-nowrap"
                title="Open Group Chat"
              >
                <MessageCircle size={13} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                <span>Chat</span>
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5 md:contents">
              <button
                type="button"
                onClick={handlePrint}
                className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 md:px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-3 whitespace-nowrap"
              >
                <Download size={13} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 md:px-2.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-4 whitespace-nowrap"
              >
                <FileSpreadsheet size={13} strokeWidth={2.5} className="text-emerald-600 dark:text-emerald-400 shrink-0 md:w-4 md:h-4" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={() => enterpriseReportRef.current?.shareOnWhatsApp?.()}
                className="w-full md:flex-1 h-[36px] md:h-[44px] px-1 md:px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 shadow-xs shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer md:order-5 whitespace-nowrap"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 md:w-4 md:h-4 fill-current shrink-0" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => setShowEmailModal(true)}
                className="w-full md:flex-1 h-[36px] md:h-[44px] px-1.5 md:px-2.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-6 whitespace-nowrap"
              >
                <Mail size={13} strokeWidth={2.5} className="text-indigo-600 dark:text-indigo-400 shrink-0 md:w-4 md:h-4" />
                <span>Email</span>
              </button>
            </div>
          </div>
        </div>

        {/* Full Enterprise Group Financial Report */}
        <EnterpriseGroupReport
          ref={enterpriseReportRef}
          group={group}
          expenses={expenses}
          settlements={settlements}
          currentUser={currentUser}
          isAdmin={true}
          onEditExpense={handleOpenEditExpense}
          onDeleteExpense={handleDeleteExpense}
          onViewReceipt={setViewReceiptUrl}
          onRespondSettlement={handleRespondSettlement}
          onOpenAddExpense={handleOpenAddExpense}
          onOpenSettlement={handleOpenSettlementModal}
          onDownloadPdf={handlePrint}
        />
      </div>

      {/* Hidden Printable Report for PDF Generation */}
      <div style={{ display: 'none' }}>
        <PrintableReport
          ref={printReportRef}
          group={{
            ...group,
            expenses,
            settlements
          }}
        />
      </div>

      {/* Email Report Modal */}
      <EmailReportModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        group={group}
        expenses={expenses}
        settlements={settlements}
        summary={group.summary || {}}
        currentUser={currentUser}
      />

      {/* Proof Viewer */}
      <ProofViewer
        imageUrl={viewReceiptUrl}
        onClose={() => setViewReceiptUrl(null)}
        altText="Expense Proof"
      />

      {/* Edit Group Modal */}
      <AnimatePresence>
        {showEditGroupModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setShowEditGroupModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6"
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-xl font-black text-slate-900 dark:text-white">Edit Workspace</h3>
                <button
                  type="button"
                  onClick={() => setShowEditGroupModal(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveGroup} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Workspace Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editGroupForm.name}
                    onChange={(e) => setEditGroupForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold outline-none focus:border-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={editGroupForm.description}
                    onChange={(e) => setEditGroupForm((p) => ({ ...p, description: e.target.value }))}
                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-primary-500 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Category
                  </label>
                  <select
                    value={editGroupForm.category}
                    onChange={(e) => setEditGroupForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold outline-none focus:border-primary-500"
                  >
                    <option value="Trip">Trip</option>
                    <option value="Home">Home</option>
                    <option value="Office">Office</option>
                    <option value="General">General</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <label className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <span className="text-xs font-bold flex items-center gap-2 text-slate-700 dark:text-slate-200">
                    <Archive size={15} className="text-amber-500" /> Archive Workspace
                  </span>
                  <input
                    type="checkbox"
                    checked={editGroupForm.isArchived}
                    onChange={(e) => setEditGroupForm((p) => ({ ...p, isArchived: e.target.checked }))}
                    className="h-4 w-4 accent-primary-600"
                  />
                </label>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowEditGroupModal(false)}
                    className="flex-1 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingGroup}
                    className="flex-1 py-3 rounded-2xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-black disabled:opacity-50 cursor-pointer"
                  >
                    {savingGroup ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Manage Members Modal */}
      <AnimatePresence>
        {showMembersModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setShowMembersModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Manage Workspace Members ({members.length})
                  </h3>
                  <p className="text-xs text-slate-400">Add or remove any platform user in this group</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMembersModal(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-5 flex-1">
                {memberActionError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                    {memberActionError}
                  </div>
                )}

                {/* Add Member by Email / Search */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Add Member by Email or Name Search
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={memberEmailInput}
                        onChange={(e) => setMemberEmailInput(e.target.value)}
                        placeholder="Search user or enter exact email..."
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none focus:border-primary-500"
                      />
                    </div>
                    <select
                      value={memberRoleInput}
                      onChange={(e) => setMemberRoleInput(e.target.value)}
                      className="px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                    >
                      <option value="member">Member</option>
                      <option value="admin">Group Admin</option>
                    </select>
                    <button
                      type="button"
                      disabled={memberActionLoading || !memberEmailInput.includes('@')}
                      onClick={() => handleAddMember({ email: memberEmailInput })}
                      className="px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                  </div>

                  {/* Quick-Add Search Results */}
                  {searchingUsers ? (
                    <p className="text-[11px] text-slate-400 py-1">Searching users...</p>
                  ) : userSearchResults.length > 0 && (
                    <div className="max-h-36 overflow-y-auto space-y-1.5 pt-1">
                      {userSearchResults.slice(0, 6).map((u) => (
                        <div
                          key={u._id}
                          className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={u.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || 'U')}`}
                              alt={u.name}
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">{u.name}</p>
                              <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={memberActionLoading}
                            onClick={() => handleAddMember({ userId: u._id })}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer shrink-0"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Current Members List */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Current Members
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    {members.map((m) => {
                      const uid = (m.user?._id || m.user || '').toString();
                      const uName = m.user?.name || 'Member';
                      const uEmail = m.user?.email || '';
                      return (
                        <div
                          key={uid}
                          className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={m.user?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(uName)}`}
                              alt={uName}
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-bold truncate">{uName}</p>
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                                  {m.role || 'member'}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 truncate">{uEmail}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={memberActionLoading}
                            onClick={() => handleRemoveMember(uid, uName)}
                            className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Remove Member"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Expense Modal */}
      <AnimatePresence>
        {showAddExpenseModal && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 px-4 py-8 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="bg-white dark:bg-slate-900 p-6 rounded-3xl w-full max-w-xl shadow-2xl max-h-[calc(100vh-4rem)] overflow-hidden mx-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-xl font-black">Add Expense (Admin)</h2>
                <button
                  type="button"
                  onClick={() => setShowAddExpenseModal(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveAddExpense} className="space-y-4 overflow-y-auto pr-1 max-h-[calc(100vh-13rem)]">
                <div>
                  <label className="block text-sm font-medium mb-1">Description</label>
                  <input
                    type="text"
                    required
                    value={addExpenseForm.description}
                    onChange={(e) => setAddExpenseForm((p) => ({ ...p, description: e.target.value }))}
                    className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    placeholder="e.g. Grocery Bill"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Paid By</label>
                  <select
                    required
                    value={addExpenseForm.paidBy}
                    onChange={(e) => setAddExpenseForm((p) => ({ ...p, paidBy: e.target.value }))}
                    className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                  >
                    <option value="" disabled>Select who paid</option>
                    {members.map((m) => {
                      const uid = (m.user?._id || m.user || '').toString();
                      return (
                        <option key={uid} value={uid}>
                          {m.user?.name || 'Member'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Amount (Rs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={addExpenseForm.amount}
                      onChange={(e) => setAddExpenseForm((p) => ({ ...p, amount: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Split Type</label>
                    <select
                      value={addExpenseForm.splitType}
                      onChange={(e) => setAddExpenseForm((p) => ({ ...p, splitType: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    >
                      <option value="equal">Equal</option>
                      <option value="unequal">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Payment Method</label>
                    <select
                      value={addExpenseForm.paymentMethod}
                      onChange={(e) => setAddExpenseForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    >
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Category</label>
                    <input
                      type="text"
                      value={addExpenseForm.category}
                      onChange={(e) => setAddExpenseForm((p) => ({ ...p, category: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Expense Date</label>
                    <input
                      type="date"
                      required
                      value={addExpenseForm.date}
                      onChange={(e) => setAddExpenseForm((p) => ({ ...p, date: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Expense Time</label>
                    <input
                      type="time"
                      required
                      value={addExpenseForm.time}
                      onChange={(e) => setAddExpenseForm((p) => ({ ...p, time: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500 font-bold"
                    />
                  </div>
                </div>

                <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center relative overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, setAddExpenseForm)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  />
                  <div className="flex flex-col items-center justify-center pointer-events-none">
                    {addExpenseForm.receipt ? (
                      <>
                        <img src={addExpenseForm.receipt} alt="Receipt" className="w-16 h-16 rounded-xl object-cover mb-2 border" />
                        <p className="text-xs font-semibold text-primary-600">Proof attached (click to change)</p>
                      </>
                    ) : (
                      <>
                        <UploadCloud size={22} className="text-slate-400 mb-1" />
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Upload payment proof (optional)</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 border">
                  <p className="text-xs font-bold uppercase text-slate-400 mb-2">Participants</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {members.map((m) => {
                      const uid = (m.user?._id || m.user || '').toString();
                      const checked = addParticipants.includes(uid);
                      return (
                        <label key={uid} className="flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAddParticipants((cur) =>
                                cur.includes(uid) ? cur.filter((x) => x !== uid) : [...cur, uid]
                              )
                            }
                            className="h-4 w-4 accent-primary-600"
                          />
                          <span className="text-xs font-semibold">{m.user?.name || 'Member'}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {addExpenseForm.splitType === 'unequal' && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 border space-y-2.5">
                    <p className="text-xs font-bold uppercase text-slate-400">Custom Shares</p>
                    {members
                      .filter((m) => addParticipants.includes((m.user?._id || m.user || '').toString()))
                      .map((m) => {
                        const uid = (m.user?._id || m.user || '').toString();
                        return (
                          <div key={uid} className="flex items-center justify-between gap-3">
                            <span className="text-xs font-semibold">{m.user?.name}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={addCustomShares[uid] ?? ''}
                              onChange={(e) => setAddCustomShares((c) => ({ ...c, [uid]: e.target.value }))}
                              className="w-32 p-2.5 bg-white dark:bg-slate-900 rounded-xl border text-xs outline-none"
                              placeholder="0.00"
                            />
                          </div>
                        );
                      })}
                  </div>
                )}

                {addExpenseError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs font-bold text-rose-700">
                    {addExpenseError}
                  </div>
                )}

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 border space-y-2">
                  <p className="text-xs font-bold uppercase text-slate-400">Split Preview</p>
                  {addPreviewShares.map((item) => (
                    <div key={item.userId} className="flex justify-between text-xs">
                      <span>{item.name}</span>
                      <span className="font-bold">₹{item.amount.toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddExpenseModal(false)}
                    className="py-3.5 rounded-2xl border font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAddExpense}
                    className="py-3.5 rounded-2xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {submittingAddExpense ? 'Adding...' : 'Add Expense'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Expense Modal (with Date + Time) */}
      <AnimatePresence>
        {showEditExpenseModal && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 px-4 py-8 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="bg-white dark:bg-slate-900 p-6 rounded-3xl w-full max-w-xl shadow-2xl max-h-[calc(100vh-4rem)] overflow-hidden mx-auto"
            >
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-xl font-black">Edit Expense</h2>
                <button
                  type="button"
                  onClick={() => setShowEditExpenseModal(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveEditExpense} className="space-y-4 overflow-y-auto pr-1 max-h-[calc(100vh-13rem)]">
                <div>
                  <label className="block text-sm font-medium mb-1">Description</label>
                  <input
                    type="text"
                    required
                    value={editExpenseForm.description}
                    onChange={(e) => setEditExpenseForm((p) => ({ ...p, description: e.target.value }))}
                    className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Paid By</label>
                  <select
                    required
                    value={editExpenseForm.paidBy}
                    onChange={(e) => setEditExpenseForm((p) => ({ ...p, paidBy: e.target.value }))}
                    className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                  >
                    <option value="" disabled>Select who paid</option>
                    {members.map((m) => {
                      const uid = (m.user?._id || m.user || '').toString();
                      return (
                        <option key={uid} value={uid}>
                          {m.user?.name || 'Member'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Amount (Rs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={editExpenseForm.amount}
                      onChange={(e) => setEditExpenseForm((p) => ({ ...p, amount: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Split Type</label>
                    <select
                      value={editExpenseForm.splitType}
                      onChange={(e) => setEditExpenseForm((p) => ({ ...p, splitType: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    >
                      <option value="equal">Equal</option>
                      <option value="unequal">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Payment Method</label>
                    <select
                      value={editExpenseForm.paymentMethod}
                      onChange={(e) => setEditExpenseForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    >
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Category</label>
                    <input
                      type="text"
                      value={editExpenseForm.category}
                      onChange={(e) => setEditExpenseForm((p) => ({ ...p, category: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Expense Date</label>
                    <input
                      type="date"
                      required
                      value={editExpenseForm.date}
                      onChange={(e) => setEditExpenseForm((p) => ({ ...p, date: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1 flex items-center justify-between gap-2">
                      <span>Expense Time</span>
                      {editExpenseForm.date && editExpenseForm.time && (
                        <span className="text-[11px] font-semibold text-primary-600 dark:text-primary-400">
                          {new Date(`${editExpenseForm.date}T${editExpenseForm.time}:00`).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })}
                        </span>
                      )}
                    </label>
                    <input
                      type="time"
                      required
                      value={editExpenseForm.time}
                      onChange={(e) => setEditExpenseForm((p) => ({ ...p, time: e.target.value }))}
                      className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500 font-bold"
                    />
                  </div>
                </div>

                <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center relative overflow-hidden">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, setEditExpenseForm)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  />
                  <div className="flex flex-col items-center justify-center pointer-events-none">
                    {editExpenseForm.receipt ? (
                      <>
                        <img src={editExpenseForm.receipt} alt="Receipt" className="w-16 h-16 rounded-xl object-cover mb-2 border" />
                        <p className="text-xs font-semibold text-primary-600">Proof attached (click to change)</p>
                      </>
                    ) : (
                      <>
                        <UploadCloud size={22} className="text-slate-400 mb-1" />
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Upload payment proof (optional)</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 border">
                  <p className="text-xs font-bold uppercase text-slate-400 mb-2">Participants</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {members.map((m) => {
                      const uid = (m.user?._id || m.user || '').toString();
                      const checked = editParticipants.includes(uid);
                      return (
                        <label key={uid} className="flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEditParticipants((cur) =>
                                cur.includes(uid) ? cur.filter((x) => x !== uid) : [...cur, uid]
                              )
                            }
                            className="h-4 w-4 accent-primary-600"
                          />
                          <span className="text-xs font-semibold">{m.user?.name || 'Member'}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {editExpenseForm.splitType === 'unequal' && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 border space-y-2.5">
                    <p className="text-xs font-bold uppercase text-slate-400">Custom Shares</p>
                    {members
                      .filter((m) => editParticipants.includes((m.user?._id || m.user || '').toString()))
                      .map((m) => {
                        const uid = (m.user?._id || m.user || '').toString();
                        return (
                          <div key={uid} className="flex items-center justify-between gap-3">
                            <span className="text-xs font-semibold">{m.user?.name}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={editCustomShares[uid] ?? ''}
                              onChange={(e) => setEditCustomShares((c) => ({ ...c, [uid]: e.target.value }))}
                              className="w-32 p-2.5 bg-white dark:bg-slate-900 rounded-xl border text-xs outline-none"
                              placeholder="0.00"
                            />
                          </div>
                        );
                      })}
                  </div>
                )}

                {editExpenseError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs font-bold text-rose-700">
                    {editExpenseError}
                  </div>
                )}

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 border space-y-2">
                  <p className="text-xs font-bold uppercase text-slate-400">Split Preview</p>
                  {editPreviewShares.map((item) => (
                    <div key={item.userId} className="flex justify-between text-xs">
                      <span>{item.name}</span>
                      <span className="font-bold">₹{item.amount.toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowEditExpenseModal(false)}
                    className="py-3.5 rounded-2xl border font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingEditExpense}
                    className="py-3.5 rounded-2xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {submittingEditExpense ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Group Chat Drawer */}
      <ChatDrawer
        groupId={id}
        groupName={group.name}
        isOpen={showChat}
        onClose={() => setShowChat(false)}
      />

      {/* Enterprise Settle Up Modal */}
      <AnimatePresence>
        {showSettlementModal && (
          <div
            className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm px-4 py-8"
            onClick={() => setShowSettlementModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 p-6 rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-800 mx-auto"
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white">Settle Up (Admin)</h3>
                  <p className="text-slate-500 text-xs mt-0.5">Record an instant or pending settlement between group members.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettlementModal(false)}
                  className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {group?.summary?.settlements?.length > 0 && (
                <div className="mb-4 p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-2">
                    Suggested Dues (Click to Auto-Fill)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.summary.settlements.map((s, idx) => {
                      const fromUser = members.find((m) => String(m.user?._id) === String(s.from))?.user;
                      const toUser = members.find((m) => String(m.user?._id) === String(s.to))?.user;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setSettlementForm((prev) => ({
                              ...prev,
                              payerId: String(s.from),
                              receiverId: String(s.to),
                              amount: String(Number(s.amount).toFixed(2))
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 cursor-pointer transition-colors"
                        >
                          {fromUser?.name?.split(' ')[0] || 'User'} → {toUser?.name?.split(' ')[0] || 'User'}:{' '}
                          <span className="text-emerald-600 dark:text-emerald-400 font-black">
                            ₹{Number(s.amount).toFixed(2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateAdminSettlement} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Who is paying?</label>
                    <select
                      value={settlementForm.payerId}
                      onChange={(e) => setSettlementForm({ ...settlementForm, payerId: e.target.value })}
                      className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold outline-none"
                    >
                      <option value="">Choose payer</option>
                      {members.map((m) => (
                        <option key={m.user?._id} value={m.user?._id}>
                          {m.user?.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Receiving member</label>
                    <select
                      value={settlementForm.receiverId}
                      onChange={(e) => setSettlementForm({ ...settlementForm, receiverId: e.target.value })}
                      className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold outline-none"
                    >
                      <option value="">Choose receiver</option>
                      {members
                        .filter((m) => String(m.user?._id) !== String(settlementForm.payerId))
                        .map((m) => (
                          <option key={m.user?._id} value={m.user?._id}>
                            {m.user?.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Amount (₹)</label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={settlementForm.amount}
                      onChange={(e) => setSettlementForm({ ...settlementForm, amount: e.target.value })}
                      placeholder="0.00"
                      className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Payment Type</label>
                    <select
                      value={settlementForm.paymentType}
                      onChange={(e) => setSettlementForm({ ...settlementForm, paymentType: e.target.value })}
                      className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold outline-none"
                    >
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Status</label>
                    <select
                      value={settlementForm.status}
                      onChange={(e) => setSettlementForm({ ...settlementForm, status: e.target.value })}
                      className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold outline-none"
                    >
                      <option value="completed">Completed</option>
                      <option value="pending">Pending Request</option>
                    </select>
                  </div>
                </div>

                {settlementForm.receiverId && (() => {
                  const receiverUser = members.find((m) => String(m.user?._id) === String(settlementForm.receiverId))?.user;
                  if (!receiverUser?.upiId) return null;
                  return (
                    <div className="p-3 bg-primary-50/70 dark:bg-primary-900/20 rounded-2xl border border-primary-100 dark:border-primary-800 flex items-center gap-3">
                      <QRCodeSVG
                        value={`upi://pay?pa=${receiverUser.upiId}&pn=${encodeURIComponent(receiverUser.name)}&cu=INR&am=${settlementForm.amount || ''}`}
                        size={72}
                        className="rounded-lg bg-white p-1 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">UPI: {receiverUser.upiId}</p>
                        <p className="text-[11px] text-slate-500">Receiver verified UPI ID</p>
                      </div>
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Proof Screenshot (Optional)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSettlementScreenshotUpload}
                    className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Note</label>
                  <input
                    type="text"
                    value={settlementForm.note}
                    onChange={(e) => setSettlementForm({ ...settlementForm, note: e.target.value })}
                    placeholder="Optional audit note"
                    className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs outline-none"
                  />
                </div>

                {settlementError && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {settlementError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSettlementModal(false)}
                    className="py-3 rounded-2xl border border-slate-200 dark:border-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingSettlement}
                    className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {submittingSettlement ? 'Recording...' : 'Record Settlement'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AdminGroupDetails;
