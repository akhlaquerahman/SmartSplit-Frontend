import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import useGroupStore from '../store/useGroupStore';
import useAuthStore from '../store/useAuthStore';
import api from '../utils/api';
import { useReactToPrint } from 'react-to-print';
import ChatDrawer from '../components/ChatDrawer';
import ProofViewer from '../components/ProofViewer';
import PrintableReport from '../components/reports/PrintableReport';
import EnterpriseGroupReport, { WhatsAppIcon } from '../components/reports/EnterpriseGroupReport';
import EmailReportModal from '../components/reports/EmailReportModal';
import { exportGroupToExcel } from '../utils/reportExportUtils';
import { getAutoSettlementSuggestion, computeOptimalTransfers } from '../utils/settlementCalculator';
import EnterpriseMemberSelect from '../components/ui/EnterpriseMemberSelect';
import EnterpriseSelect from '../components/ui/EnterpriseSelect';
import { Plus, ChevronLeft, Receipt, HandCoins, UserPlus, Users, Info, Image, X, UploadCloud, QrCode, MessageCircle, Edit2, Trash2, History, Calendar, AlertTriangle, FileText, Download, Printer, FileSpreadsheet, Mail, ArrowRight, ArrowLeftRight, Sparkles, CheckCircle2, Copy, Check } from 'lucide-react';
import GroupPaymentsTab from '../components/GroupPaymentsTab';
import GroupSettlementsTab from '../components/GroupSettlementsTab';
import GroupMembersTab from '../components/GroupMembersTab';
import GroupExpensesTab from '../components/GroupExpensesTab';
import GroupOverviewTab from '../components/GroupOverviewTab';
import GroupAvatarCluster from '../components/groups/GroupAvatarCluster';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../utils/cn';
import { QRCodeSVG } from 'qrcode.react';

const formatCurrency = (amount) => `Rs. ${Number(amount || 0).toFixed(2)}`;

const GroupDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const socketRef = useRef(null);
  const {
    activeGroup,
    expenses,
    settlements,
    fetchGroupDetails,
    addExpense,
    updateExpense,
    deleteExpense,
    fetchExpenseEditHistory,
    addMember,
    removeMember,
    createSettlement,
    respondSettlement,
    loading,
    error
  } = useGroupStore();
  const { user: currentUser } = useAuthStore();

  const printReportRef = useRef(null);
  const enterpriseReportRef = useRef(null);
  const handlePrint = useReactToPrint({
    contentRef: printReportRef,
    content: () => printReportRef.current,
    documentTitle: `SmartSplit_Report_${activeGroup?.name || 'Document'}`,
  });

  // Edit Expense State Hooks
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
  const [editOriginalDateInfo, setEditOriginalDateInfo] = useState({
    date: '',
    time: '',
    iso: ''
  });
  const [editSelectedParticipants, setEditSelectedParticipants] = useState([]);
  const [editCustomShares, setEditCustomShares] = useState({});
  const [editExpenseError, setEditExpenseError] = useState('');
  const [isSubmittingEditExpense, setIsSubmittingEditExpense] = useState(false);

  // Edit History State Hooks
  const [selectedExpenseForHistory, setSelectedExpenseForHistory] = useState(null);
  const [expenseEditHistoryList, setExpenseEditHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Dispute/Report Modal State Hooks and Handlers
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeType, setDisputeType] = useState('');
  const [disputeTargetId, setDisputeTargetId] = useState('');
  const [disputeForm, setDisputeForm] = useState({ reason: '', description: '' });

  // Settlement Dispute State Hooks
  const [disputingSettlementId, setDisputingSettlementId] = useState(null);
  const [disputeSettlementReason, setDisputeSettlementReason] = useState('');
  const [disputeError, setDisputeError] = useState('');
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);

  const handleReportDispute = (type, targetId) => {
    setDisputeType(type);
    setDisputeTargetId(targetId);
    setDisputeForm({ reason: '', description: '' });
    setDisputeError('');
    setShowDisputeModal(true);
  };

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (!disputeForm.reason.trim()) {
      setDisputeError('Please enter a reason for the dispute.');
      return;
    }
    setIsSubmittingDispute(true);
    setDisputeError('');
    try {
      await api.post('/reports', {
        type: disputeType,
        targetId: disputeTargetId,
        reason: disputeForm.reason,
        description: disputeForm.description
      });
      setShowDisputeModal(false);
      alert('Dispute reported to administrators successfully.');
    } catch (err) {
      console.error('Error reporting dispute:', err);
      setDisputeError(err.response?.data?.message || 'Failed to submit report. Please try again.');
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  const [tab, setTab] = useState('overview');
  const [openDropdownId, setOpenDropdownId] = useState(null);
  const [openGroupMenu, setOpenGroupMenu] = useState(false);
  const [expandedSplitIds, setExpandedSplitIds] = useState([]);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [copiedReportId, setCopiedReportId] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');

  const handleCopyReportId = () => {
    if (!activeGroup?.reportId) return;
    navigator.clipboard.writeText(String(activeGroup.reportId));
    setCopiedReportId(true);
    setTimeout(() => setCopiedReportId(false), 2000);
  };

  const handleExportExcel = () => {
    if (!activeGroup) return;
    exportGroupToExcel(
      activeGroup,
      expenses || [],
      settlements || [],
      activeGroup.summary || {}
    );
  };
  const [expenseForm, setExpenseForm] = useState({
    description: '',
    amount: '',
    category: 'General',
    splitType: 'equal',
    paidBy: '',
    receipt: '',
    paymentMethod: 'UPI'
  });
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [customShares, setCustomShares] = useState({});
  const [expenseError, setExpenseError] = useState('');
  const [isSubmittingExpense, setIsSubmittingExpense] = useState(false);
  const [settlementForm, setSettlementForm] = useState({
    payerId: '',
    receiverId: '',
    amount: '',
    paymentType: 'UPI',
    screenshot: '',
    note: ''
  });

  const [isSubmittingSettlement, setIsSubmittingSettlement] = useState(false);
  const [processingSettlementId, setProcessingSettlementId] = useState(null);
  const [isAmountAutoFilled, setIsAmountAutoFilled] = useState(false);

  const optimalSettlementTransfers = useMemo(
    () => computeOptimalTransfers(activeGroup?.summary?.memberBalances || []),
    [activeGroup?.summary?.memberBalances]
  );

  const settlementSuggestion = useMemo(
    () =>
      getAutoSettlementSuggestion({
        memberBalances: activeGroup?.summary?.memberBalances || [],
        expenses: expenses || [],
        settlements: settlements || [],
        payerId: settlementForm.payerId,
        receiverId: settlementForm.receiverId
      }),
    [activeGroup?.summary?.memberBalances, expenses, settlements, settlementForm.payerId, settlementForm.receiverId]
  );

  const applySuggestedAmountForPair = (nextPayerId, nextReceiverId, extra = {}) => {
    const suggestion = getAutoSettlementSuggestion({
      memberBalances: activeGroup?.summary?.memberBalances || [],
      expenses: expenses || [],
      settlements: settlements || [],
      payerId: nextPayerId,
      receiverId: nextReceiverId
    });

    const autoVal =
      suggestion.suggestedAmount > 0
        ? (suggestion.pendingRequestAmount > 0 && suggestion.remainingAfterPending > 0
            ? suggestion.remainingAfterPending
            : suggestion.suggestedAmount
          ).toFixed(2)
        : '';

    setSettlementForm((prev) => ({
      ...prev,
      payerId: nextPayerId,
      receiverId: nextReceiverId,
      amount: autoVal,
      ...extra
    }));
    setIsAmountAutoFilled(Boolean(autoVal));
    setSettlementError('');
  };

  const handleScreenshotUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSettlementForm((prev) => ({ ...prev, screenshot: reader.result }));
    };
    reader.readAsDataURL(file);
  };
  
  const handleReceiptUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setExpenseForm((prev) => ({ ...prev, receipt: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const [settlementError, setSettlementError] = useState('');
  const [selectedSettlement, setSelectedSettlement] = useState(null);
  const [viewReceiptUrl, setViewReceiptUrl] = useState(null);
  const [friends, setFriends] = useState([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [removingMember, setRemovingMember] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    category: ''
  });

  useEffect(() => {
    if (!id) return;
    
    // Connect socket to listen for real-time financial balance updates
    const socketUrl = import.meta.env.MODE === 'production' ? 'https://smartsplitbackend.vercel.app' : (import.meta.env.VITE_API_URL || 'http://localhost:5000');
    
    if (!socketUrl.includes('vercel.app')) {
      socketRef.current = io(socketUrl, {
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        timeout: 10000,
      });

      socketRef.current.emit('joinGroup', id);

      socketRef.current.on('group:balance_updated', (data) => {
        if (data.groupId === id) {
          fetchGroupDetails(id);
        }
      });

      return () => {
        if (socketRef.current) {
          socketRef.current.emit('leaveGroup', id);
          socketRef.current.disconnect();
        }
      };
    }
  }, [id, fetchGroupDetails]);

  useEffect(() => {
    if (showAddMember && !memberEmail) {
      fetchFriends();
    }
  }, [showAddMember]);

  useEffect(() => {
    if (!showAddMember || !memberEmail) return;
    
    const delayDebounceFn = setTimeout(() => {
      fetchFriends(memberEmail);
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [memberEmail, showAddMember]);

  const availableFriends = useMemo(() => {
    if (!friends || !activeGroup?.members) return [];
    return friends.filter(f => !activeGroup.members.some(m => {
      const mId = m.user?._id?.toString() || m.user?.toString();
      const fId = f._id?.toString();
      return mId === fId;
    }));
  }, [friends, activeGroup]);
  const fetchFriends = async (search = '') => {
    setFriendsLoading(true);
    try {
      const response = await api.get('/groups/friends', {
        params: { search }
      });
      setFriends(response.data);
    } catch (error) {
      console.error('Error fetching friends:', error);
    } finally {
      setFriendsLoading(false);
    }
  };

  useEffect(() => {
    fetchGroupDetails(id);
  }, [id]);

  useEffect(() => {
    if (activeGroup) {
      const ids = activeGroup.members.map((member) => member.user._id);
      setSelectedParticipants(ids);
      const initialShares = ids.reduce((acc, userId) => ({ ...acc, [userId]: '' }), {});
      setCustomShares(initialShares);
      setSettlementForm((prev) => ({
        ...prev,
        payerId: currentUser?._id || '',
        receiverId: ids.find((userId) => userId !== currentUser?._id) || ids[0] || ''
      }));
      const currentId = currentUser?._id?.toString();
      const defaultPaidBy =
        (currentId && ids.find((userId) => userId?.toString() === currentId)) ||
        ids[0] ||
        '';
      setExpenseForm((prev) => ({
        ...prev,
        paidBy: defaultPaidBy,
        receipt: '',
        paymentMethod: prev.paymentMethod === 'CASH' ? 'CASH' : 'UPI'
      }));
    }
  }, [activeGroup, currentUser]);

  useEffect(() => {
    if (!showExpenseModal || !activeGroup) return;
    const ids = (activeGroup.members || [])
      .map((member) => member.user?._id || member.user)
      .filter(Boolean);
    const currentId = currentUser?._id?.toString();
    const defaultPaidBy =
      (currentId && ids.find((userId) => userId?.toString() === currentId)) ||
      ids[0] ||
      '';
    setExpenseForm((prev) => ({
      ...prev,
      paidBy: prev.paidBy || defaultPaidBy,
      paymentMethod: prev.paymentMethod === 'CASH' ? 'CASH' : 'UPI'
    }));
  }, [showExpenseModal, activeGroup, currentUser]);

  const memberSummaries = useMemo(() => {
    if (!activeGroup?.members || !activeGroup?.summary?.memberBalances) return [];

    return activeGroup.members.map((member) => {
      const memberId = member.user?._id?.toString() || member.user?.toString();
      if (!memberId) return null;

      const summaryRecord = activeGroup.summary.memberBalances.find((record) => {
        const recordId = record.user?._id?.toString?.() || record.user?.toString?.();
        return recordId === memberId;
      });

      return {
        id: memberId,
        name: member.user?.name || 'Unknown User',
        avatar: member.user?.avatar,
        role: member.role,
        totalShare: summaryRecord?.totalShare || 0,
        totalPaid: summaryRecord?.totalPaid || 0,
        balance: summaryRecord?.balance || 0,
        netBalance: summaryRecord?.netBalance || 0,
        settlementPaid: summaryRecord?.settlementPaid || 0,
        settlementReceived: summaryRecord?.settlementReceived || 0
      };
    }).filter(Boolean);
  }, [activeGroup]);

  const currentMemberSummary = useMemo(() => (
    memberSummaries.find((member) => member.id === currentUser?._id) || null
  ), [memberSummaries, currentUser]);

  const totalExpense = activeGroup?.summary?.totalExpense ?? 0;
  const sortedExpenses = useMemo(
    () =>
      [...expenses].sort(
        (a, b) =>
          new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt) ||
          new Date(b.createdAt) - new Date(a.createdAt)
      ),
    [expenses]
  );
  const sortedSettlements = useMemo(() => [...settlements].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), [settlements]);
  const pendingRequests = sortedSettlements.filter((settlement) => settlement.status === 'pending');
  const paidMostName = activeGroup?.summary?.paidMost
    ? activeGroup.members.find((member) => (member.user?._id || member.user) === activeGroup.summary.paidMost.userId)?.user?.name
    : 'No activity yet';
  const owesMostName = activeGroup?.summary?.owesMost
    ? activeGroup.members.find((member) => (member.user?._id || member.user) === activeGroup.summary.owesMost.userId)?.user?.name
    : 'No activity yet';

  const insightsData = useMemo(() => {
    // 1. Total Transactions
    const totalTransactions = sortedExpenses.length;
    const totalSpendAmt = sortedExpenses.reduce((sum, exp) => sum + exp.amount, 0);

    // 2. Monthly Trend
    const monthlyTrend = {};
    sortedExpenses.forEach(exp => {
      const d = new Date(exp.date || exp.createdAt);
      const m = d.toLocaleString('en-US', { month: 'short' });
      monthlyTrend[m] = (monthlyTrend[m] || 0) + exp.amount;
    });
    const monthsData = Object.entries(monthlyTrend).slice(-3); // Last 3 months
    const maxMonthVal = monthsData.length > 0 ? Math.max(...monthsData.map(([, val]) => val)) : 1;

    // 3. Highest Spender
    const spenderSums = {};
    sortedExpenses.forEach(exp => {
      const pId = exp.paidBy?._id || exp.paidBy;
      if (pId) {
        spenderSums[pId] = (spenderSums[pId] || 0) + exp.amount;
      }
    });
    let topSpenderId = null;
    let topSpenderVal = 0;
    Object.entries(spenderSums).forEach(([id, val]) => {
      if (val > topSpenderVal) {
        topSpenderVal = val;
        topSpenderId = id;
      }
    });
    const topSpenderName = activeGroup?.members?.find(m => (m.user?._id || m.user) === topSpenderId)?.user?.name || 'No Spender';

    // 4. Most Used Category
    const categorySums = {};
    sortedExpenses.forEach(exp => {
      const c = exp.category || 'General';
      categorySums[c] = (categorySums[c] || 0) + exp.amount;
    });
    let topCat = 'General';
    let topCatVal = 0;
    Object.entries(categorySums).forEach(([cat, val]) => {
      if (val > topCatVal) {
        topCatVal = val;
        topCat = cat;
      }
    });
    const topCatPct = totalSpendAmt > 0 ? Math.round((topCatVal / totalSpendAmt) * 100) : 0;

    // 5. Your Contribution
    const myPaidSum = sortedExpenses
      .filter(exp => {
        const pId = exp.paidBy?._id || exp.paidBy;
        return pId === currentUser?._id;
      })
      .reduce((sum, exp) => sum + exp.amount, 0);
    const myPct = totalSpendAmt > 0 ? Math.round((myPaidSum / totalSpendAmt) * 100) : 0;

    // 6. Pending Settlements
    const pendingCount = pendingRequests.length;

    // 7. Average Spend per Member
    const memberCount = activeGroup?.members?.length || 1;
    const avgAmt = memberCount > 0 ? totalSpendAmt / memberCount : 0;

    // 8. Smart Insights List
    const smartInsightsList = [];
    if (totalTransactions > 0) {
      if (topCatVal > 0) {
        smartInsightsList.push(`${topCat} spending accounted for ${topCatPct}% of group expenses.`);
      }
      if (topSpenderVal > 0) {
        smartInsightsList.push(`${topSpenderName} spent the highest in the group, contributing ₹${topSpenderVal.toFixed(0)}.`);
      }
      smartInsightsList.push("Most expenses are shared equally across members.");
    } else {
      smartInsightsList.push("No transactions have been recorded in this group yet.");
    }

    return {
      totalTransactions,
      totalSpendAmt,
      monthsData,
      maxMonthVal,
      topSpenderName,
      topSpenderVal,
      topCat,
      topCatPct,
      myPaidSum,
      myPct,
      pendingCount,
      avgAmt,
      smartInsightsList
    };
  }, [sortedExpenses, activeGroup, currentUser, pendingRequests]);

  const handleToggleParticipant = (userId) => {
    setSelectedParticipants((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]
    );
  };

  const updateCustomShare = (userId, value) => {
    setCustomShares((current) => ({ ...current, [userId]: value }));
  };

  const previewShares = useMemo(() => {
    const amount = parseFloat(expenseForm.amount) || 0;
    if (selectedParticipants.length === 0 || !activeGroup) return [];

    if (expenseForm.splitType === 'equal') {
      const baseShare = Number((amount / selectedParticipants.length).toFixed(2));
      return selectedParticipants.map((userId, index) => {
        const member = activeGroup.members.find((item) => (item.user?._id || item.user) === userId);
        let shareAmount;
        if (index === selectedParticipants.length - 1) {
          shareAmount = Number((amount - (baseShare * (selectedParticipants.length - 1))).toFixed(2));
        } else {
          shareAmount = baseShare;
        }
        return { userId, name: member?.user.name || 'Member', amount: shareAmount || 0 };
      });
    }

    return selectedParticipants.map((userId) => {
      const member = activeGroup.members.find((item) => (item.user?._id || item.user) === userId);
      return { userId, name: member?.user.name || 'Member', amount: Number(customShares[userId] || 0) };
    });
  }, [expenseForm.amount, expenseForm.splitType, selectedParticipants, customShares, activeGroup]);

  const currentMemberPaid = currentMemberSummary?.totalPaid || 0;
  const currentMemberShare = currentMemberSummary?.totalShare || 0;
  const currentMemberBalance = currentMemberSummary?.netBalance || 0;

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!activeGroup) return;
    setExpenseError('');
    setIsSubmittingExpense(true);

    const amount = parseFloat(expenseForm.amount);
    if (!amount || amount <= 0) {
      setExpenseError('Please enter a valid amount greater than zero.');
      setIsSubmittingExpense(false);
      return;
    }

    if (selectedParticipants.length === 0) {
      setExpenseError('Please select at least one participant.');
      setIsSubmittingExpense(false);
      return;
    }

    if (!expenseForm.paidBy) {
      setExpenseError('Please select who paid for this expense.');
      setIsSubmittingExpense(false);
      return;
    }

    const baseShare = Number((amount / selectedParticipants.length).toFixed(2));
    const splitDetails = selectedParticipants.map((userId, index) => {
      let shareAmount;
      if (expenseForm.splitType === 'equal') {
        if (index === selectedParticipants.length - 1) {
          shareAmount = Number((amount - (baseShare * (selectedParticipants.length - 1))).toFixed(2));
        } else {
          shareAmount = baseShare;
        }
      } else {
        shareAmount = Number(customShares[userId] || 0);
      }
      return { user: userId, amount: shareAmount };
    });

    const splitSum = splitDetails.reduce((sum, item) => sum + item.amount, 0);
    if (Math.abs(splitSum - amount) > 0.1) {
      setExpenseError('Split amount does not match total expense. Please adjust the shares.');
      setIsSubmittingExpense(false);
      return;
    }

    const success = await addExpense({
      ...expenseForm,
      amount,
      groupId: id,
      participants: selectedParticipants,
      splitDetails
    });

    if (success) {
      setShowExpenseModal(false);
      const memberIds = (activeGroup.members || [])
        .map((member) => member.user?._id || member.user)
        .filter(Boolean);
      const currentId = currentUser?._id?.toString();
      const defaultPaidBy =
        (currentId && memberIds.find((userId) => userId?.toString() === currentId)) ||
        memberIds[0] ||
        '';
      setExpenseForm({ 
        description: '', 
        amount: '', 
        category: 'General', 
        splitType: 'equal', 
        paidBy: defaultPaidBy,
        receipt: '',
        paymentMethod: 'UPI'
      });
      setSelectedParticipants(activeGroup.members.map((member) => member.user._id));
      setCustomShares(activeGroup.members.reduce((acc, member) => ({ ...acc, [member.user._id]: '' }), {}));
      setTab('expenses');
      setExpenseError('');
    } else {
      setExpenseError(error || 'Unable to add expense. Please try again.');
    }

    setIsSubmittingExpense(false);
  };

  // Edit Expense useMemo and Handlers
  const editPreviewShares = useMemo(() => {
    const amount = parseFloat(editExpenseForm.amount) || 0;
    if (editSelectedParticipants.length === 0 || !activeGroup) return [];

    if (editExpenseForm.splitType === 'equal') {
      const baseShare = Number((amount / editSelectedParticipants.length).toFixed(2));
      return editSelectedParticipants.map((userId, index) => {
        const member = activeGroup.members.find((item) => (item.user?._id || item.user) === userId);
        let shareAmount;
        if (index === editSelectedParticipants.length - 1) {
          shareAmount = Number((amount - (baseShare * (editSelectedParticipants.length - 1))).toFixed(2));
        } else {
          shareAmount = baseShare;
        }
        return { userId, name: member?.user.name || 'Member', amount: shareAmount || 0 };
      });
    }

    return editSelectedParticipants.map((userId) => {
      const member = activeGroup.members.find((item) => (item.user?._id || item.user) === userId);
      return { userId, name: member?.user.name || 'Member', amount: Number(editCustomShares[userId] || 0) };
    });
  }, [editExpenseForm.amount, editExpenseForm.splitType, editSelectedParticipants, editCustomShares, activeGroup]);

  const canEditExpense = (expense) => {
    if (!currentUser) return false;
    
    const addedById = expense.addedBy?._id || expense.addedBy;
    const isCreator = addedById?.toString() === currentUser._id?.toString();
    const isGroupAdmin = activeGroup?.members?.some(
      (member) => member.user?._id === currentUser._id && member.role === 'admin'
    );
    const isSystemAdmin = currentUser.role === 'admin';
    
    return isCreator || isGroupAdmin || isSystemAdmin;
  };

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

  const handleShowEditExpenseModal = (expense) => {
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
      description: expense.description,
      amount: expense.amount.toString(),
      category: expense.category || 'General',
      splitType: expense.splitType || 'equal',
      paidBy: expense.paidBy?._id || expense.paidBy,
      receipt: expense.receipt || '',
      paymentMethod: expense.paymentMethod || 'UPI',
      date: localDate,
      time: localTime
    });
    
    const participantIds = expense.participants.map(p => p._id || p);
    setEditSelectedParticipants(participantIds);
    
    const customSharesMap = {};
    activeGroup.members.forEach(member => {
      customSharesMap[member.user._id] = '';
    });
    if (expense.splitType === 'unequal' && expense.splitDetails) {
      expense.splitDetails.forEach(split => {
        const uId = split.user?._id || split.user;
        customSharesMap[uId] = split.amount.toString();
      });
    }
    setEditCustomShares(customSharesMap);
    setEditExpenseError('');
    setShowEditExpenseModal(true);
  };

  const handleToggleEditParticipant = (userId) => {
    setEditSelectedParticipants((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId]
    );
  };

  const updateEditCustomShare = (userId, value) => {
    setEditCustomShares((current) => ({ ...current, [userId]: value }));
  };

  const handleEditReceiptUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setEditExpenseError('Receipt image must be less than 5MB');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setEditExpenseForm((prev) => ({ ...prev, receipt: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEditExpense = async (e) => {
    e.preventDefault();
    if (!activeGroup || !editingExpenseId) return;
    setEditExpenseError('');
    setIsSubmittingEditExpense(true);

    const amount = parseFloat(editExpenseForm.amount);
    if (!amount || amount <= 0) {
      setEditExpenseError('Please enter a valid amount greater than zero.');
      setIsSubmittingEditExpense(false);
      return;
    }

    if (editSelectedParticipants.length === 0) {
      setEditExpenseError('Please select at least one participant.');
      setIsSubmittingEditExpense(false);
      return;
    }

    if (!editExpenseForm.paidBy) {
      setEditExpenseError('Please select who paid for this expense.');
      setIsSubmittingEditExpense(false);
      return;
    }

    const baseShare = Number((amount / editSelectedParticipants.length).toFixed(2));
    const splitDetails = editSelectedParticipants.map((userId, index) => {
      let shareAmount;
      if (editExpenseForm.splitType === 'equal') {
        if (index === editSelectedParticipants.length - 1) {
          shareAmount = Number((amount - (baseShare * (editSelectedParticipants.length - 1))).toFixed(2));
        } else {
          shareAmount = baseShare;
        }
      } else {
        shareAmount = Number(editCustomShares[userId] || 0);
      }
      return { user: userId, amount: shareAmount };
    });

    const splitSum = splitDetails.reduce((sum, item) => sum + item.amount, 0);
    if (Math.abs(splitSum - amount) > 0.1) {
      setEditExpenseError('Split amount does not match total expense. Please adjust the shares.');
      setIsSubmittingEditExpense(false);
      return;
    }

    if (!editExpenseForm.date) {
      setEditExpenseError('Please select a valid expense date.');
      setIsSubmittingEditExpense(false);
      return;
    }

    let resolvedIsoDate = editOriginalDateInfo.iso;
    if (
      editExpenseForm.date !== editOriginalDateInfo.date ||
      editExpenseForm.time !== editOriginalDateInfo.time ||
      !resolvedIsoDate
    ) {
      const combinedDateTime = new Date(
        `${editExpenseForm.date}T${editExpenseForm.time || '00:00'}:00`
      );
      if (Number.isNaN(combinedDateTime.getTime())) {
        setEditExpenseError('Please enter a valid expense date and time.');
        setIsSubmittingEditExpense(false);
        return;
      }
      resolvedIsoDate = combinedDateTime.toISOString();
    }

    const { time: _omitTime, ...restEditForm } = editExpenseForm;
    const success = await updateExpense(editingExpenseId, {
      ...restEditForm,
      date: resolvedIsoDate,
      amount,
      groupId: id,
      participants: editSelectedParticipants,
      splitDetails
    });

    if (success) {
      setShowEditExpenseModal(false);
      setEditingExpenseId(null);
    } else {
      setEditExpenseError(error || 'Unable to update expense. Please try again.');
    }

    setIsSubmittingEditExpense(false);
  };

  const handleShowExpenseHistory = async (expense) => {
    setSelectedExpenseForHistory(expense);
    setLoadingHistory(true);
    try {
      const historyList = await fetchExpenseEditHistory(expense._id);
      setExpenseEditHistoryList(historyList);
    } catch (err) {
      console.error('Error fetching history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleDeleteExpenseClick = async (expenseId) => {
    if (window.confirm('Are you sure you want to delete this expense? This action cannot be undone.')) {
      const success = await deleteExpense(expenseId, id);
      if (!success) {
        alert(error || 'Failed to delete expense.');
      }
    }
  };

  const handleAddMember = async () => {
    if (!activeGroup || !memberEmail) return;
    const success = await addMember(activeGroup._id, memberEmail);
    if (success) {
      setMemberEmail('');
      setShowAddMember(false);
    }
  };

  const handleCreateSettlement = async () => {
    if (!activeGroup) return;
    if (!settlementForm.receiverId) {
      setSettlementError('Please select the member you want to send the payment request to.');
      return;
    }
    const amount = Number(settlementForm.amount);
    if (!amount || amount <= 0) {
      setSettlementError('Enter a valid settlement amount.');
      return;
    }

    setSettlementError('');
    setIsSubmittingSettlement(true);
    const success = await createSettlement({
      groupId: activeGroup._id,
      payerId: settlementForm.payerId,
      receiverId: settlementForm.receiverId,
      amount,
      paymentType: settlementForm.paymentType,
      screenshot: settlementForm.screenshot,
      note: settlementForm.note
    });
    
    setIsSubmittingSettlement(false);
    
    if (success) {
      setShowSettlementModal(false);
      setSettlementForm({ payerId: currentUser?._id || '', receiverId: '', amount: '', paymentType: 'UPI', screenshot: '', note: '' });
    } else {
      setSettlementError(error || 'Failed to send settlement request.');
    }
  };

  const renderSettlementStatus = (status) => {
    const statusClass = status === 'pending'
      ? 'bg-amber-100 text-amber-700'
      : status === 'disputed'
        ? 'bg-orange-100 text-orange-700'
        : status === 'completed'
          ? 'bg-emerald-100 text-emerald-700'
          : 'bg-rose-100 text-rose-700';

    const label = status === 'pending' 
      ? 'Pending' 
      : status === 'disputed' 
        ? 'Disputed' 
        : status === 'completed' 
          ? 'Completed' 
          : 'Rejected';

    return (
      <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}>
        {label}
      </span>
    );
  };

  const handleRespond = async (settlementId, action, disputeReason = '') => {
    if (!activeGroup) return false;
    setProcessingSettlementId(settlementId);
    const success = await respondSettlement(settlementId, action, activeGroup._id, disputeReason);
    setProcessingSettlementId(null);
    if (!success) {
      const errorMsg = useGroupStore.getState().error || 'Failed to update settlement request.';
      alert(errorMsg);
    }
    return success;
  };

  useEffect(() => {
    if (showSettlementModal && activeGroup) {
      setSettlementError('');
      // Pre-select the best pending transfer (prefer one involving current user) and auto-fill amount
      const myTransfer = optimalSettlementTransfers.find(
        (t) => t.fromId === currentUser?._id || t.toId === currentUser?._id
      );
      const bestTransfer = myTransfer || optimalSettlementTransfers[0];

      if (bestTransfer) {
        applySuggestedAmountForPair(bestTransfer.fromId, bestTransfer.toId);
      } else if (settlementForm.payerId && settlementForm.receiverId && settlementForm.payerId !== settlementForm.receiverId) {
        applySuggestedAmountForPair(settlementForm.payerId, settlementForm.receiverId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSettlementModal]);

  useEffect(() => {
    if (showEditModal && activeGroup) {
      setEditForm({
        name: activeGroup.name,
        description: activeGroup.description || '',
        category: activeGroup.category || 'Other'
      });
    }
  }, [showEditModal, activeGroup]);

  const handleUpdateGroup = async (e) => {
    e.preventDefault();
    const success = await useGroupStore.getState().updateGroup(activeGroup._id, editForm);
    if (success) {
      setShowEditModal(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (window.confirm('Are you sure you want to delete this group? All expenses and settlements will be permanently removed.')) {
      setIsDeleting(true);
      const success = await useGroupStore.getState().deleteGroup(activeGroup._id);
      if (success) {
        navigate('/dashboard');
      }
      setIsDeleting(false);
    }
  };

  if (loading && !activeGroup) return <div className="text-center py-20">Loading group details...</div>;
  if (!activeGroup) return <div className="text-center py-20">{error || 'Group not found'}</div>;

  const isAdmin = activeGroup?.members?.some(
    (member) => member.user?._id === currentUser?._id && member.role === 'admin'
  );

  const balanceLabel = currentMemberBalance < 0
    ? `You will pay ${formatCurrency(Math.abs(currentMemberBalance))}`
    : currentMemberBalance > 0
      ? `You will receive ${formatCurrency(currentMemberBalance)}`
      : 'You are settled up';

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      <div className="w-full max-w-[1000px] mx-auto flex items-center gap-3 px-0.5 md:px-0">
        <button onClick={() => navigate('/dashboard')} className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold truncate">Group Details</h1>
      </div>

      {error && (
        <div className="w-full max-w-[1000px] mx-auto rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="w-full max-w-[1000px] mx-auto flex flex-col">
        {/* ================================================= */}
        {/* HEADER */}
        {/* ================================================= */}
        <div className="relative z-20 bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 dark:from-slate-900 dark:to-slate-800 rounded-2xl md:rounded-[2rem] p-4 md:p-8 text-white shadow-sm border-none">
          {/* Subtle background abstract shapes */}
          <div className="absolute inset-0 overflow-hidden rounded-2xl md:rounded-[2rem] pointer-events-none">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-blue-100 to-transparent" />
          </div>
          
          <div className="relative flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3 md:gap-5 min-w-0 flex-1">
              {/* Enterprise Group Members Avatar Cluster */}
              <GroupAvatarCluster members={activeGroup.members || []} />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg md:text-3xl font-extrabold md:font-black tracking-tight leading-tight truncate">{activeGroup.name}</h2>
                <p className="text-blue-100/90 dark:text-slate-300 text-[10px] md:text-sm mt-0.5 md:mt-1.5 font-medium max-w-xl line-clamp-1 md:line-clamp-2">
                  {activeGroup.description || 'No description provided.'}
                </p>
                {activeGroup.createdAt && (
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1">
                    <p className="inline-flex items-center gap-1 text-[9.5px] md:text-xs font-semibold text-blue-100/85 dark:text-slate-400">
                      <Calendar size={11} className="shrink-0 opacity-85" />
                      <span>
                        Created{' '}
                        {new Date(activeGroup.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </span>
                      {activeGroup.createdBy?.name && (
                        <span className="hidden sm:inline"> • By {activeGroup.createdBy.name}</span>
                      )}
                    </p>
                    {activeGroup.reportId && (
                      <button
                        type="button"
                        onClick={handleCopyReportId}
                        title="Copy 6-digit Report ID to share read-only report"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[9.5px] md:text-[11px] font-mono font-bold tracking-wider transition-all cursor-pointer"
                      >
                        <span className="font-sans uppercase text-[8.5px] md:text-[9.5px] opacity-85">Report ID:</span>
                        <span>{activeGroup.reportId}</span>
                        {copiedReportId ? (
                          <Check size={11} className="text-emerald-300" />
                        ) : (
                          <Copy size={11} className="opacity-80" />
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Enterprise Hero Actions: Manage Members Outside + Edit/Delete in 3-Dot Menu */}
            {isAdmin && (
              <div className="relative shrink-0 flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddMember(true)}
                  className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl sm:rounded-2xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-2xs"
                  title="Manage & Add Group Members"
                >
                  <Users size={13} className="shrink-0 sm:w-4 sm:h-4" />
                  <span>
                    Members<span className="hidden sm:inline"> ({activeGroup.members?.length || 0})</span>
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
                              setShowEditModal(true);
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
                            disabled={isDeleting}
                            className="w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center gap-2.5 cursor-pointer transition-colors disabled:opacity-50"
                          >
                            <Trash2 size={14} /> {isDeleting ? 'Deleting...' : 'Delete Group'}
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ================================================= */}
        {/* UNIFIED ENTERPRISE REPORT & ACTION CONTROL DOCK   */}
        {/* Exact width matching report card (max-w-[1000px]) */}
        {/* ================================================= */}
        <div className="w-full mt-3 md:mt-5">
          
          {/* Top Action Toolbar - Seamless Enterprise Dock (2 Crisp Single-Line Rows on Mobile, 1 Row on Desktop) */}
          <div className="w-full bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 sm:p-2 md:p-2.5 shadow-md shadow-slate-200/50 dark:shadow-black/40 mb-3">
            <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2.5 w-full">

              {/* Row 1 (Mobile): Primary Workspace & Collaboration Actions */}
              <div className="grid grid-cols-3 gap-1.5 md:contents">
                {/* 1. Primary: Add Expense */}
                <button 
                  onClick={() => setShowExpenseModal(true)} 
                  className="w-full md:flex-1 h-[38px] md:h-[44px] px-1.5 sm:px-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer md:order-1 whitespace-nowrap"
                >
                  <Plus size={14} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                  <span>Add Expense</span>
                </button>
                
                {/* 2. Success: Settle Up */}
                <button 
                  onClick={() => setShowSettlementModal(true)} 
                  className="w-full md:flex-1 h-[38px] md:h-[44px] px-1.5 sm:px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer md:order-2 whitespace-nowrap"
                >
                  <QrCode size={13} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                  <span>Settle Up</span>
                </button>

                {/* 3. Ghost: Chat */}
                <button 
                  onClick={() => setShowChat(true)} 
                  className="w-full md:flex-1 h-[38px] md:h-[44px] px-1.5 sm:px-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 bg-slate-50/80 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80 rounded-xl text-[11px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-7 whitespace-nowrap"
                  title="Open Group Chat"
                >
                  <MessageCircle size={13} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                  <span>Chat</span>
                </button>
              </div>

              {/* Row 2 (Mobile): Export & Dispatch Actions (Single Row) */}
              <div className="grid grid-cols-4 gap-1.5 md:contents">
                {/* 5. Action: PDF */}
                <button 
                  onClick={handlePrint} 
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1 sm:px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-4 whitespace-nowrap"
                  title="Download or Print Report as PDF"
                >
                  <Download size={13} strokeWidth={2.5} className="shrink-0 md:w-4 md:h-4" />
                  <span>PDF</span>
                </button>

                {/* 6. Enterprise Feature: Export Excel (.xlsx) / CSV */}
                <button 
                  onClick={handleExportExcel} 
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1 sm:px-2.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-5 whitespace-nowrap"
                  title="Export Complete Spreadsheet in Excel (.xlsx) format with Summary, Balances & History"
                >
                  <FileSpreadsheet size={13} strokeWidth={2.5} className="text-emerald-600 dark:text-emerald-400 shrink-0 md:w-4 md:h-4" />
                  <span>Excel</span>
                </button>

                {/* 7. Action: Share on WhatsApp */}
                <button 
                  onClick={() => enterpriseReportRef.current?.shareOnWhatsApp?.()} 
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1 sm:px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 shadow-xs shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer md:order-6 whitespace-nowrap"
                  title="Generate Crystal-Clear Report Image & Share on WhatsApp"
                >
                  <WhatsAppIcon className="w-3.5 h-3.5 md:w-4 md:h-4 fill-current shrink-0" />
                  <span>WhatsApp</span>
                </button>

                {/* 8. Action: Email Report PDF */}
                <button 
                  onClick={() => setShowEmailModal(true)} 
                  className="w-full md:flex-1 h-[36px] md:h-[44px] px-1 sm:px-2.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 rounded-xl text-[10.5px] sm:text-xs md:text-sm font-bold flex items-center justify-center gap-1 md:gap-1.5 transition-all active:scale-95 cursor-pointer md:order-7 whitespace-nowrap"
                  title="Email Verified Statement PDF directly to any Email Address"
                >
                  <Mail size={13} strokeWidth={2.5} className="text-indigo-600 dark:text-indigo-400 shrink-0 md:w-4 md:h-4" />
                  <span>Email</span>
                </button>
              </div>

            </div>
          </div>

          {/* ENTERPRISE GROUP FINANCIAL REPORT DASHBOARD */}
          <EnterpriseGroupReport
            ref={enterpriseReportRef}
            group={activeGroup}
            expenses={expenses || []}
            settlements={settlements || []}
            currentUser={currentUser}
            isAdmin={isAdmin}
            onEditExpense={handleShowEditExpenseModal}
            onDeleteExpense={handleDeleteExpenseClick}
            onViewReceipt={setViewReceiptUrl}
            onRespondSettlement={handleRespond}
            onOpenAddExpense={() => setShowExpenseModal(true)}
            onOpenSettlement={() => setShowSettlementModal(true)}
            onDownloadPdf={handlePrint}
          />
        </div>

        {/* Hidden Printable Report strictly for PDF generation */}
        <div style={{ display: 'none' }}>
          <PrintableReport
            ref={printReportRef}
            group={{
              ...activeGroup,
              expenses: expenses || activeGroup?.expenses || [],
              settlements: settlements || activeGroup?.settlements || []
            }}
          />
        </div>
      </div>

      <AnimatePresence>
        {showExpenseModal && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-4"
            onClick={() => setShowExpenseModal(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 10 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl w-full max-w-xl shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] flex flex-col overflow-hidden"
            >
              {/* Fixed Clean Header */}
              <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#111318]">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Receipt size={18} strokeWidth={2.5} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight truncate">
                      Add New Expense
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                      Split equally or customize exact shares per member.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  aria-label="Close modal"
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form id="add-expense-form" onSubmit={handleAddExpense} className="flex-1 overflow-y-auto thin-scrollbar px-4 sm:px-6 py-4 space-y-3.5">
                {/* Description + Category */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-7">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Description<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                    </label>
                    <input
                      type="text"
                      value={expenseForm.description}
                      onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                      className="w-full px-3.5 py-2.5 min-h-[44px] bg-slate-50 dark:bg-[#0f1115] rounded-xl outline-none border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:border-primary-500"
                      placeholder="e.g. Pizza Night, Cab, Groceries"
                      required
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Category
                    </label>
                    <EnterpriseSelect
                      value={expenseForm.category}
                      onChange={(val) => setExpenseForm({ ...expenseForm, category: val })}
                      options={['General', 'Food', 'Travel', 'Shopping', 'Bills', 'Entertainment', 'Medical']}
                    />
                  </div>
                </div>

                {/* Paid By (Custom Enterprise Member Select) */}
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Paid By<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                  </label>
                  <EnterpriseMemberSelect
                    options={activeGroup.members
                      .map((member) => ({
                        id: member.user?._id,
                        name: member.user?.name || 'Member',
                        avatar: member.user?.avatar || ''
                      }))
                      .filter((opt) => opt.id)}
                    value={expenseForm.paidBy}
                    onChange={(uid) => setExpenseForm({ ...expenseForm, paidBy: uid })}
                    placeholder="Select who paid"
                    currentUserId={currentUser?._id}
                    balancesMap={(activeGroup?.summary?.memberBalances || []).reduce((acc, rec) => {
                      const uid = (rec.user?._id || rec.user || '').toString();
                      if (uid) acc[uid] = Number(rec.netBalance || 0);
                      return acc;
                    }, {})}
                  />
                </div>

                {/* Amount + Split Type Segmented Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-7">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Amount<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm pointer-events-none">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={expenseForm.amount}
                        onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                        className="w-full pl-8 pr-3 py-2.5 min-h-[44px] bg-slate-50 dark:bg-[#0f1115] rounded-xl outline-none border border-slate-200 dark:border-slate-700 font-black font-mono text-base text-slate-900 dark:text-white focus:border-primary-500"
                        placeholder="0.00"
                        required
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Split Type
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1115]">
                      {[
                        { value: 'equal', label: 'Equal' },
                        { value: 'unequal', label: 'Custom' }
                      ].map((opt) => {
                        const active = expenseForm.splitType === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setExpenseForm({ ...expenseForm, splitType: opt.value })}
                            className={cn(
                              'rounded-lg text-xs font-black uppercase tracking-wider transition-all',
                              active
                                ? 'bg-primary-600 text-white shadow-xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Payment Method Segmented Bar */}
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1115]">
                    {[
                      { value: 'UPI', label: 'UPI' },
                      { value: 'CASH', label: 'Cash' }
                    ].map((opt) => {
                      const active = expenseForm.paymentMethod === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setExpenseForm({ ...expenseForm, paymentMethod: opt.value })}
                          className={cn(
                            'py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all',
                            active
                              ? 'bg-primary-600 text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Participants (Sleek Pill Selector) */}
                <div className="rounded-2xl bg-slate-50 dark:bg-[#0f1115] p-3 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Participants<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        {selectedParticipants.length} of {activeGroup.members.length} selected
                        {expenseForm.splitType === 'equal' &&
                          selectedParticipants.length > 0 &&
                          Number(expenseForm.amount) > 0 &&
                          ` • ₹${(Number(expenseForm.amount) / selectedParticipants.length).toFixed(2)} each`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSelectedParticipants(activeGroup.members.map((m) => m.user._id))}
                        className="text-primary-600 dark:text-primary-400 hover:underline"
                      >
                        All
                      </button>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedParticipants([])}
                        className="text-slate-500 hover:text-rose-500"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeGroup.members.map((member) => {
                      const uid = member.user._id;
                      const checked = selectedParticipants.includes(uid);
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => handleToggleParticipant(uid)}
                          className={cn(
                            'inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full text-xs font-bold border transition-all',
                            checked
                              ? 'bg-primary-50 dark:bg-primary-500/15 border-primary-500 text-primary-700 dark:text-primary-300'
                              : 'bg-white dark:bg-[#16181d] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300'
                          )}
                        >
                          {member.user.avatar ? (
                            <img src={member.user.avatar} alt={member.user.name} className="w-5 h-5 rounded-full object-cover" />
                          ) : (
                            <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 text-[9px] font-black flex items-center justify-center">
                              {(member.user.name || 'U')[0]}
                            </span>
                          )}
                          <span className="truncate max-w-[120px]">{member.user.name}</span>
                          {checked && <CheckCircle2 size={12} className="text-primary-600 dark:text-primary-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Shares */}
                {expenseForm.splitType === 'unequal' && (() => {
                  const totalAmt = Number(expenseForm.amount) || 0;
                  const enteredSum = activeGroup.members
                    .filter((m) => selectedParticipants.includes(m.user._id))
                    .reduce((sum, m) => sum + (Number(customShares[m.user._id]) || 0), 0);
                  const isMatch = Math.abs(enteredSum - totalAmt) <= 0.05;
                  return (
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#0f1115] p-3 border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          Custom Shares<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                        </p>
                        <span
                          className={cn(
                            'text-[10px] font-mono font-black px-2 py-0.5 rounded-full',
                            isMatch
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          )}
                        >
                          ₹{enteredSum.toFixed(2)} / ₹{totalAmt.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeGroup.members
                          .filter((member) => selectedParticipants.includes(member.user._id))
                          .map((member) => (
                            <div
                              key={member.user._id}
                              className="flex items-center justify-between gap-2 bg-white dark:bg-[#16181d] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {member.user.avatar && (
                                  <img src={member.user.avatar} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
                                )}
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                  {member.user.name}
                                </span>
                              </div>
                              <div className="relative w-24 shrink-0">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={customShares[member.user._id] ?? ''}
                                  onChange={(e) => updateCustomShare(member.user._id, e.target.value)}
                                  className="w-full pl-5 pr-2 py-1 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 focus:border-primary-500 outline-none text-right text-xs font-mono font-bold"
                                  placeholder="0.00"
                                />
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Compact Payment Proof Upload */}
                <div className="border border-dashed border-slate-300 dark:border-slate-700 hover:border-primary-500 rounded-2xl p-3 relative overflow-hidden group transition-colors bg-slate-50/50 dark:bg-[#0f1115]">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  />
                  {expenseForm.receipt ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0 pointer-events-none">
                        <img src={expenseForm.receipt} alt="Receipt preview" className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-primary-600 dark:text-primary-400 truncate">Payment proof attached</p>
                          <p className="text-[10.5px] text-slate-400">Click to replace</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setExpenseForm((prev) => ({ ...prev, receipt: '' }));
                        }}
                        className="relative z-20 p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        title="Remove proof"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2.5 pointer-events-none py-0.5">
                      <div className="w-8 h-8 rounded-full bg-primary-50 dark:bg-primary-500/15 text-primary-500 flex items-center justify-center shrink-0">
                        <UploadCloud size={16} />
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Upload payment proof</p>
                        <p className="text-[10.5px] text-slate-400">Optional • Image up to 5MB</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Compact Live Split Preview */}
                {previewShares.length > 0 && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#0f1115] p-3 border border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Split Preview
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {previewShares.map((item) => (
                        <span
                          key={item.userId}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          <span className="font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[110px]">{item.name}</span>
                          <span className="font-mono font-black text-primary-600 dark:text-primary-400">₹{item.amount.toFixed(2)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {expenseError && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                    {expenseError}
                  </div>
                )}
              </form>

              {/* Sticky Footer */}
              <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111318] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  disabled={isSubmittingExpense}
                  className="px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="add-expense-form"
                  disabled={isSubmittingExpense}
                  className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary-500/25 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  {isSubmittingExpense ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Expense'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAddMember && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-4 py-8 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white dark:bg-slate-900 p-6 rounded-3xl w-full max-w-md shadow-2xl max-h-[calc(100vh-4rem)] overflow-hidden mx-auto">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-xl font-bold">Invite Member</h3>
                  <p className="text-slate-500 text-sm">Add someone to this group by email.</p>
                </div>
                <button onClick={() => setShowAddMember(false)} className="text-slate-500 hover:text-slate-900">Close</button>
              </div>
              <div className="space-y-4">
                <input
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  type="email"
                  placeholder="member@example.com"
                  className="w-full p-4 rounded-2xl border bg-slate-50 dark:bg-slate-950 outline-none"
                />
                <button onClick={handleAddMember} className="w-full rounded-2xl bg-primary-600 text-white py-4 font-semibold">Invite</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSettlementModal && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-4"
            onClick={() => setShowSettlementModal(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 10 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl w-full max-w-xl shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] flex flex-col overflow-hidden"
            >
              {/* Fixed Clean Header */}
              <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#111318]">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <HandCoins size={18} strokeWidth={2.5} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight truncate">
                      Request Settlement
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                      Select payer &amp; receiver — owed amount fills automatically.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettlementModal(false)}
                  aria-label="Close modal"
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Compact Body */}
              <div className="flex-1 overflow-y-auto thin-scrollbar px-4 sm:px-6 py-4 space-y-3.5">
                {/* Enterprise Quick-Select Recommended Transfers (Full-width rows — zero mobile overflow) */}
                {optimalSettlementTransfers.length > 0 && (
                  <div className="p-2.5 sm:p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <Sparkles size={12} className="shrink-0" />
                      <span>Suggested Settlements</span>
                      <span className="text-emerald-600/70 dark:text-emerald-400/70 font-semibold normal-case hidden sm:inline">• 1-click auto-fill</span>
                    </p>
                    <div className="space-y-1.5">
                      {optimalSettlementTransfers.map((t, idx) => {
                        const isSelected =
                          settlementForm.payerId === t.fromId && settlementForm.receiverId === t.toId;
                        return (
                          <button
                            key={`${t.fromId}_${t.toId}_${idx}`}
                            type="button"
                            onClick={() => applySuggestedAmountForPair(t.fromId, t.toId)}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-all text-left min-w-0',
                              isSelected
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-emerald-200/90 dark:border-emerald-800/70 hover:border-emerald-500'
                            )}
                          >
                            <span className="flex items-center gap-1.5 min-w-0 flex-1">
                              <span className="truncate">{t.fromName}</span>
                              <ArrowRight size={12} className="shrink-0 opacity-75" />
                              <span className="truncate">{t.toName}</span>
                            </span>
                            <span className="font-mono font-black shrink-0 whitespace-nowrap">
                              ₹{t.amount.toFixed(2)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Compact Payer & Receiver Selection with Custom Enterprise Dropdowns */}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2 sm:gap-2.5">
                  <div className="min-w-0">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Who is paying?<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                    </label>
                    <EnterpriseMemberSelect
                      options={activeGroup.members
                        .map((member) => ({
                          id: member.user?._id,
                          name: member.user?.name || 'Member',
                          avatar: member.user?.avatar || ''
                        }))
                        .filter((opt) => opt.id)}
                      value={settlementForm.payerId}
                      onChange={(nextPayerId) => {
                        let nextReceiverId = settlementForm.receiverId;
                        if (nextReceiverId === nextPayerId) {
                          const alt = activeGroup.members.find((m) => m.user?._id !== nextPayerId);
                          nextReceiverId = alt?.user?._id || '';
                        }
                        applySuggestedAmountForPair(nextPayerId, nextReceiverId);
                      }}
                      placeholder="Choose payer"
                      currentUserId={currentUser?._id}
                      balancesMap={(activeGroup?.summary?.memberBalances || []).reduce((acc, rec) => {
                        const uid = (rec.user?._id || rec.user || '').toString();
                        if (uid) acc[uid] = Number(rec.netBalance || 0);
                        return acc;
                      }, {})}
                    />
                  </div>

                  <div className="flex justify-center sm:pb-1">
                    <button
                      type="button"
                      disabled={!settlementForm.payerId || !settlementForm.receiverId}
                      onClick={() => applySuggestedAmountForPair(settlementForm.receiverId, settlementForm.payerId)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-2 sm:w-9 sm:h-9 py-1 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-primary-50 dark:hover:bg-primary-900/30 text-slate-600 dark:text-slate-300 hover:text-primary-600 border border-slate-200 dark:border-slate-700 disabled:opacity-40 transition-colors"
                      title="Swap payer and receiver"
                    >
                      <ArrowLeftRight size={14} />
                      <span className="sm:hidden">Swap</span>
                    </button>
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Give money to<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                    </label>
                    <EnterpriseMemberSelect
                      options={activeGroup.members
                        .filter((member) => member.user?._id && member.user?._id !== settlementForm.payerId)
                        .map((member) => ({
                          id: member.user?._id,
                          name: member.user?.name || 'Member',
                          avatar: member.user?.avatar || ''
                        }))}
                      value={settlementForm.receiverId}
                      onChange={(nextReceiverId) => {
                        applySuggestedAmountForPair(settlementForm.payerId, nextReceiverId);
                      }}
                      placeholder="Choose member"
                      currentUserId={currentUser?._id}
                      balancesMap={(activeGroup?.summary?.memberBalances || []).reduce((acc, rec) => {
                        const uid = (rec.user?._id || rec.user || '').toString();
                        if (uid) acc[uid] = Number(rec.netBalance || 0);
                        return acc;
                      }, {})}
                    />
                  </div>
                </div>

                {/* Amount + Payment Type Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-7">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Amount<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>
                      </label>
                      {settlementSuggestion.suggestedAmount > 0 && (
                        <div className="flex items-center gap-1.5">
                          {isAmountAutoFilled && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                              <CheckCircle2 size={9} /> Auto
                            </span>
                          )}
                          {Number(settlementForm.amount) !== Number(settlementSuggestion.suggestedAmount) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettlementForm((prev) => ({
                                  ...prev,
                                  amount: settlementSuggestion.suggestedAmount.toFixed(2)
                                }));
                                setIsAmountAutoFilled(true);
                              }}
                              className="text-[10.5px] font-bold text-primary-600 dark:text-primary-400 hover:underline whitespace-nowrap"
                            >
                              Use ₹{settlementSuggestion.suggestedAmount.toFixed(2)}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm pointer-events-none">
                        ₹
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={settlementForm.amount}
                        onChange={(e) => {
                          setSettlementForm({ ...settlementForm, amount: e.target.value });
                          setIsAmountAutoFilled(false);
                        }}
                        className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1115] outline-none font-black font-mono text-base text-slate-900 dark:text-white focus:border-primary-500"
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Payment type
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1115]">
                      {['UPI', 'CASH'].map((method) => {
                        const active = settlementForm.paymentType === method;
                        return (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setSettlementForm({ ...settlementForm, paymentType: method })}
                            className={cn(
                              'rounded-lg text-xs font-black uppercase tracking-wider transition-all',
                              active
                                ? 'bg-primary-600 text-white shadow-xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                            )}
                          >
                            {method === 'UPI' ? 'UPI' : 'Cash'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Smart Balance Breakdown / Reverse Direction / Pending Request Hint */}
                {settlementForm.payerId && settlementForm.receiverId && settlementForm.payerId !== settlementForm.receiverId && (() => {
                  const payerName = activeGroup.members.find((m) => m.user?._id === settlementForm.payerId)?.user?.name || 'Payer';
                  const receiverName = activeGroup.members.find((m) => m.user?._id === settlementForm.receiverId)?.user?.name || 'Receiver';

                  if (settlementSuggestion.source === 'optimal' || settlementSuggestion.source === 'direct') {
                    return (
                      <div className="space-y-1.5">
                        <div className="px-3 py-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50 text-[11.5px] text-blue-800 dark:text-blue-200 flex flex-wrap items-center justify-between gap-2">
                          <span className="leading-snug">
                            {settlementSuggestion.source === 'optimal' ? (
                              <>Optimal due: <strong>{payerName}</strong> → <strong>{receiverName}</strong> <strong className="font-mono">₹{settlementSuggestion.optimalAmount.toFixed(2)}</strong></>
                            ) : (
                              <>Direct balance: <strong>{payerName}</strong> → <strong>{receiverName}</strong> <strong className="font-mono">₹{settlementSuggestion.directAmount.toFixed(2)}</strong></>
                            )}
                          </span>
                          {settlementSuggestion.optimalAmount > 0 &&
                            settlementSuggestion.directAmount > 0 &&
                            Math.abs(settlementSuggestion.optimalAmount - settlementSuggestion.directAmount) > 0.01 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSettlementForm((prev) => ({
                                    ...prev,
                                    amount: settlementSuggestion.directAmount.toFixed(2)
                                  }));
                                  setIsAmountAutoFilled(true);
                                }}
                                className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-700 text-[10px] font-bold hover:border-blue-500 shrink-0"
                              >
                                Direct: ₹{settlementSuggestion.directAmount.toFixed(2)}
                              </button>
                            )}
                        </div>

                        {settlementSuggestion.pendingRequestAmount > 0 && (
                          <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11.5px] text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5">
                              <AlertTriangle size={13} className="shrink-0" />
                              Pending request of <strong className="font-mono">₹{settlementSuggestion.pendingRequestAmount.toFixed(2)}</strong> exists.
                            </span>
                            {settlementSuggestion.remainingAfterPending > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSettlementForm((prev) => ({
                                    ...prev,
                                    amount: settlementSuggestion.remainingAfterPending.toFixed(2)
                                  }));
                                  setIsAmountAutoFilled(true);
                                }}
                                className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-bold hover:bg-amber-700 shrink-0"
                              >
                                Set Remaining: ₹{settlementSuggestion.remainingAfterPending.toFixed(2)}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (settlementSuggestion.source === 'reverse') {
                    return (
                      <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11.5px] text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="leading-snug">
                          Actually <strong>{receiverName}</strong> owes <strong>{payerName}</strong> <strong className="font-mono">₹{settlementSuggestion.reverseAmount.toFixed(2)}</strong>.
                        </span>
                        <button
                          type="button"
                          onClick={() => applySuggestedAmountForPair(settlementForm.receiverId, settlementForm.payerId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black uppercase tracking-wider shrink-0"
                        >
                          <ArrowLeftRight size={11} /> Swap
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11.5px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                      No pending balance between <strong>{payerName}</strong> and <strong>{receiverName}</strong>.
                    </div>
                  );
                })()}

                {/* Compact UPI QR Payment Card */}
                {settlementForm.receiverId && (() => {
                  const receiverMember = activeGroup.members.find((m) => m.user?._id === settlementForm.receiverId);
                  const receiverUser = receiverMember?.user;
                  if (receiverUser?.upiId && settlementForm.paymentType === 'UPI') {
                    return (
                      <div className="p-3 bg-primary-50/70 dark:bg-primary-900/20 rounded-2xl border border-primary-100 dark:border-primary-800/70 flex flex-col sm:flex-row items-center gap-3">
                        <div className="bg-white p-1.5 rounded-xl shadow-xs shrink-0">
                          <QRCodeSVG
                            value={`upi://pay?pa=${receiverUser.upiId}&pn=${encodeURIComponent(receiverUser.name)}&cu=INR&am=${settlementForm.amount || ''}`}
                            size={88}
                            includeMargin={false}
                          />
                        </div>
                        <div className="flex-1 min-w-0 text-center sm:text-left space-y-1">
                          <p className="text-xs font-black text-primary-900 dark:text-primary-100 truncate">
                            Scan to Pay {receiverUser.name}
                          </p>
                          <p className="text-[11px] font-mono text-primary-600 dark:text-primary-400 truncate">
                            {receiverUser.upiId}
                          </p>
                          {settlementForm.amount && (
                            <p className="text-base font-black font-mono text-primary-700 dark:text-primary-300">
                              ₹{settlementForm.amount}
                            </p>
                          )}
                          <a
                            href={`upi://pay?pa=${receiverUser.upiId}&pn=${encodeURIComponent(receiverUser.name)}&cu=INR&am=${settlementForm.amount || ''}`}
                            className="mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold transition-all shadow-xs text-xs w-full sm:w-auto"
                          >
                            <QrCode size={14} /> Pay via UPI App
                          </a>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Screenshot Upload & Note */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Payment Proof
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleScreenshotUpload}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1115] p-2 text-xs text-slate-700 dark:text-slate-200 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-[10px] file:font-bold file:bg-primary-50 dark:file:bg-primary-500/20 file:text-primary-700 dark:file:text-primary-300"
                    />
                    {settlementForm.screenshot && (
                      <p className="mt-1 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                        Screenshot ready to upload
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={settlementForm.note}
                      onChange={(e) => setSettlementForm({ ...settlementForm, note: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0f1115] outline-none text-xs sm:text-sm text-slate-900 dark:text-white focus:border-primary-500"
                      placeholder="e.g. Paid via GPay"
                    />
                  </div>
                </div>

                {settlementError && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                    {settlementError}
                  </div>
                )}
                {error && !settlementError && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111318] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSettlementModal(false)}
                  disabled={isSubmittingSettlement}
                  className="px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateSettlement}
                  disabled={isSubmittingSettlement}
                  className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary-500/25 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  {isSubmittingSettlement ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      Sending...
                    </>
                  ) : (
                    'Send Payment Request'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAddMember && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowAddMember(false)}>
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b flex items-center justify-between">
                <h3 className="text-xl font-bold">Add Group Member</h3>
                <button onClick={() => setShowAddMember(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6">
                <div>
                  <label className="block text-sm font-medium mb-2 text-slate-700 dark:text-slate-300">Invite by Email</label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                      placeholder="friend@example.com"
                      className="flex-1 p-3 rounded-xl border bg-slate-50 dark:bg-slate-950 outline-none focus:ring-2 focus:ring-primary-500/20"
                    />
                    <button 
                      onClick={() => {
                        addMember(id, memberEmail);
                        setMemberEmail('');
                        setShowAddMember(false);
                      }}
                      className="bg-primary-600 text-white px-4 py-2 rounded-xl font-bold"
                    >
                      Invite
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {memberEmail.length >= 2 ? 'Search Results' : 'Select from Friends'}
                  </label>
                  {friendsLoading ? (
                    <div className="text-center py-4 text-slate-500 text-sm flex items-center justify-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600" />
                      Searching...
                    </div>
                  ) : friends.length === 0 ? (
                    <div className="text-center py-6 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed">
                      <p className="text-slate-500 text-sm px-4">
                        {memberEmail.length >= 2 
                          ? `No users found matching "${memberEmail}"` 
                          : "No friends found yet. Try searching by name or email above!"}
                      </p>
                    </div>
                  ) : availableFriends.length === 0 ? (
                    <div className="text-center py-6 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed">
                      <p className="text-slate-500 text-sm px-4">
                        All your friends are already members of this group!
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-2">
                      {availableFriends.map((friend) => (
                        <button
                          key={friend._id}
                          onClick={() => {
                            addMember(id, friend.email);
                            setShowAddMember(false);
                          }}
                          className="flex items-center gap-3 p-3 rounded-2xl border hover:bg-primary-50 dark:hover:bg-primary-900/20 hover:border-primary-500 transition-all text-left group"
                        >
                          <img src={friend.avatar} className="w-10 h-10 rounded-full border shadow-sm" alt="" />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-sm truncate">{friend.name}</p>
                            <p className="text-[10px] text-slate-500 truncate">{friend.email}</p>
                          </div>
                          <Plus size={16} className="text-slate-300 group-hover:text-primary-600" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-6 bg-slate-50 dark:bg-slate-950 border-t">
                <button onClick={() => setShowAddMember(false)} className="w-full py-3 bg-white dark:bg-slate-800 border rounded-xl font-bold">Cancel</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        <ProofViewer 
          imageUrl={viewReceiptUrl} 
          onClose={() => setViewReceiptUrl(null)} 
          altText="Proof" 
        />
      </AnimatePresence>

      <AnimatePresence>
        {selectedSettlement && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-4 py-8 backdrop-blur-sm">
            <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} className="bg-white dark:bg-slate-900 p-6 rounded-3xl w-full max-w-2xl shadow-2xl max-h-[calc(100vh-4rem)] overflow-hidden mx-auto">
              <div className="flex items-start justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-2xl font-bold">Settlement receipt</h3>
                  <p className="text-slate-500 text-sm">Detailed payment record for this settlement request.</p>
                </div>
                <button onClick={() => setSelectedSettlement(null)} className="text-slate-500 hover:text-slate-900">Close</button>
              </div>

              <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr] overflow-y-auto pr-1 max-h-[calc(100vh-16rem)]">
                <div className="space-y-4">
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">Status</p>
                    <div className="mt-3">{renderSettlementStatus(selectedSettlement.status)}</div>
                  </div>
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">Amount</p>
                    <p className="mt-3 text-3xl font-bold">₹{selectedSettlement.amount.toFixed(2)}</p>
                  </div>
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">Payment type</p>
                    <p className="mt-3 font-semibold">{selectedSettlement.paymentType}</p>
                  </div>
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">Requested on</p>
                    <p className="mt-3 font-semibold">{new Date(selectedSettlement.createdAt).toLocaleString()}</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">From</p>
                    <p className="mt-3 font-semibold">{selectedSettlement.payerId?.name || selectedSettlement.payerId?.email || 'Unknown'}</p>
                    <p className="text-sm text-slate-400">Payer</p>
                  </div>
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">To</p>
                    <p className="mt-3 font-semibold">{selectedSettlement.receiverId?.name || selectedSettlement.receiverId?.email || 'Unknown'}</p>
                    <p className="text-sm text-slate-400">Receiver</p>
                  </div>
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">Note</p>
                    <p className="mt-3 text-slate-700 dark:text-slate-200">{selectedSettlement.note || 'No note provided'}</p>
                  </div>
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                    <p className="text-sm text-slate-500">Added by</p>
                    <p className="mt-3 font-semibold">{selectedSettlement.addedBy?.name || 'Unknown'}</p>
                  </div>
                </div>
              </div>

              {selectedSettlement.screenshot && (
                <div 
                  className="mt-6 rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border cursor-pointer hover:opacity-90 transition-opacity" 
                  onClick={() => setViewReceiptUrl(selectedSettlement.screenshot)}
                >
                  <p className="text-sm text-slate-500 mb-4 flex items-center gap-2">
                    Screenshot <span className="text-xs bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-md">Click to view full size</span>
                  </p>
                  <img src={selectedSettlement.screenshot} alt="Settlement screenshot" className="w-full max-h-48 rounded-3xl object-cover" />
                </div>
              )}

              {/* Action buttons for pending settlements */}
              {selectedSettlement.status === 'pending' && (
                <div className="mt-6 flex gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                  {((String(selectedSettlement.receiverId?._id || selectedSettlement.receiverId || '') === String(currentUser?._id || currentUser?.id || '')) || isAdmin || currentUser?.role === 'admin') && (
                    <>
                      <button 
                        onClick={async () => {
                          const res = await handleRespond(selectedSettlement._id, 'dispute');
                          if (res !== false) setSelectedSettlement(null);
                        }}
                        className="flex-1 py-3 px-4 rounded-xl font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors text-sm shadow-sm cursor-pointer"
                      >
                        Reject
                      </button>
                      <button 
                        onClick={async () => {
                          const res = await handleRespond(selectedSettlement._id, 'accept');
                          if (res !== false) setSelectedSettlement(null);
                        }}
                        className="flex-1 py-3 px-4 rounded-xl font-bold bg-primary-600 text-white shadow-lg shadow-primary-500/20 hover:bg-primary-700 transition-colors text-sm cursor-pointer"
                      >
                        Accept & Verify
                      </button>
                    </>
                  )}
                  {String(selectedSettlement.payerId?._id || selectedSettlement.payerId || '') === String(currentUser?._id || currentUser?.id || '') && (
                    <button 
                      onClick={async () => {
                        const res = await handleRespond(selectedSettlement._id, 'dispute');
                        if (res !== false) setSelectedSettlement(null);
                      }}
                      className="w-full py-3 px-4 rounded-xl font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 transition-colors text-sm cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {removingMember && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setRemovingMember(null)}>
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] overflow-hidden shadow-2xl p-8 text-center"
            >
              <div className="w-16 h-16 bg-rose-50 dark:bg-rose-950/30 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <UserPlus size={32} className="rotate-45" />
              </div>
              <h3 className="text-xl font-bold mb-2">Remove Member?</h3>
              <p className="text-slate-500 text-sm mb-8">
                Are you sure you want to remove <span className="font-bold text-slate-900 dark:text-slate-100">{removingMember.name}</span> from the group?
                Their expenses and settlements will remain, but they won't be able to participate in new ones.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setRemovingMember(null)}
                  className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button 
                  onClick={async () => {
                    const success = await removeMember(activeGroup._id, removingMember.id);
                    if (success) {
                      setRemovingMember(null);
                    }
                  }}
                  className="flex-1 py-3 bg-rose-600 text-white rounded-xl font-bold shadow-lg shadow-rose-200 dark:shadow-none"
                >
                  Remove
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Group Modal */}
      <AnimatePresence>
        {showEditModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowEditModal(false)}>
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl p-8"
            >
              <div className="flex justify-between items-center mb-8">
                <h3 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">Edit Group</h3>
                <button onClick={() => setShowEditModal(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleUpdateGroup} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Group Name<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span></label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800/50 border-none rounded-2xl px-6 py-4 font-bold text-slate-900 dark:text-white focus:ring-4 focus:ring-primary-500/10 transition-all"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Description</label>
                  <textarea
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800/50 border-none rounded-2xl px-6 py-4 font-bold text-slate-900 dark:text-white focus:ring-4 focus:ring-primary-500/10 transition-all resize-none h-32"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Category</label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-800/50 border-none rounded-2xl px-6 py-4 font-bold text-slate-900 dark:text-white focus:ring-4 focus:ring-primary-500/10 transition-all appearance-none"
                  >
                    <option value="Trip">Trip</option>
                    <option value="Home">Home</option>
                    <option value="Office">Office</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl font-black uppercase tracking-widest text-[11px] shadow-xl shadow-primary-500/20 transition-all disabled:opacity-50"
                >
                  {loading ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Expense Modal */}
      <AnimatePresence>
        {showEditExpenseModal && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 px-4 py-8 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 p-6 rounded-3xl w-full max-w-xl shadow-2xl max-h-[calc(100vh-4rem)] overflow-hidden mx-auto"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold">Edit Expense</h2>
                <button onClick={() => setShowEditExpenseModal(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveEditExpense} className="space-y-4 overflow-y-auto pr-1 max-h-[calc(100vh-14rem)]">
                <div>
                  <label className="block text-sm font-medium mb-1 flex items-center gap-1">
                    Description<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span> <Info size={14} className="text-slate-300" />
                  </label>
                  <input
                    type="text"
                    value={editExpenseForm.description}
                    onChange={(e) => setEditExpenseForm({ ...editExpenseForm, description: e.target.value })}
                    className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    placeholder="e.g. Pizza Night"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Paid By<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span></label>
                  <select
                    value={editExpenseForm.paidBy}
                    onChange={(e) => setEditExpenseForm({ ...editExpenseForm, paidBy: e.target.value })}
                    className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    required
                  >
                    <option value="" disabled>Select who paid</option>
                    {activeGroup.members.map((member) => (
                      <option key={member.user._id} value={member.user._id}>
                        {member.user.name} {member.user._id === currentUser?._id ? '(You)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Amount (Rs.)<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span></label>
                    <input
                      type="number"
                      step="0.01"
                      value={editExpenseForm.amount}
                      onChange={(e) => setEditExpenseForm({ ...editExpenseForm, amount: e.target.value })}
                      className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                      placeholder="0.00"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Split type</label>
                    <select
                      value={editExpenseForm.splitType}
                      onChange={(e) => setEditExpenseForm({ ...editExpenseForm, splitType: e.target.value })}
                      className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                    >
                      <option value="equal">Equal</option>
                      <option value="unequal">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Payment Method</label>
                    <select
                      value={editExpenseForm.paymentMethod}
                      onChange={(e) => setEditExpenseForm({ ...editExpenseForm, paymentMethod: e.target.value })}
                      className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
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
                      onChange={(e) => setEditExpenseForm({ ...editExpenseForm, category: e.target.value })}
                      className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500"
                      placeholder="Category (e.g. Food, Travel)"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Expense Date<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span></label>
                    <input
                      type="date"
                      value={editExpenseForm.date}
                      onChange={(e) => setEditExpenseForm({ ...editExpenseForm, date: e.target.value })}
                      className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500 font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1 flex items-center justify-between gap-2">
                      <span>Expense Time<span className="text-rose-500 ml-0.5" aria-hidden="true">*</span></span>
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
                      value={editExpenseForm.time}
                      onChange={(e) => setEditExpenseForm({ ...editExpenseForm, time: e.target.value })}
                      className="w-full p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none border focus:border-primary-500 font-bold"
                      required
                    />
                  </div>
                </div>

                <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center hover:border-primary-500 transition-colors relative overflow-hidden group">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEditReceiptUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  />
                  <div className="flex flex-col items-center justify-center pointer-events-none">
                    {editExpenseForm.receipt ? (
                      <>
                        <div className="relative w-16 h-16 rounded-xl overflow-hidden mb-2 border">
                          <img src={editExpenseForm.receipt} alt="Receipt preview" className="w-full h-full object-cover" />
                        </div>
                        <p className="text-sm font-semibold text-primary-600">Proof attached</p>
                        <p className="text-xs text-slate-500 mt-1">Click to change</p>
                      </>
                    ) : (
                      <>
                        <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-2 group-hover:bg-primary-50 dark:group-hover:bg-primary-900/30 transition-colors">
                          <UploadCloud size={24} className="text-slate-400 group-hover:text-primary-500" />
                        </div>
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Upload payment proof</p>
                        <p className="text-xs text-slate-500 mt-1">Optional (Image max 5MB)</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-4 border">
                  <p className="text-sm font-semibold mb-3">Participants</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeGroup.members.map((member) => {
                      const checked = editSelectedParticipants.includes(member.user._id);
                      return (
                        <label key={member.user._id} className="flex items-center gap-3 p-3 rounded-2xl border cursor-pointer hover:border-primary-500 font-medium text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleEditParticipant(member.user._id)}
                            className="h-4 w-4 accent-primary-600"
                          />
                          <span className="text-sm font-medium">{member.user.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {editExpenseForm.splitType === 'unequal' && (
                  <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-4 border">
                    <p className="text-sm font-semibold mb-3">Custom share amounts</p>
                    <div className="space-y-3">
                      {activeGroup.members
                        .filter((member) => editSelectedParticipants.includes(member.user._id))
                        .map((member) => (
                          <div key={member.user._id} className="flex items-center gap-3">
                            <img src={member.user.avatar} className="w-10 h-10 rounded-full" />
                            <div className="flex-1">
                              <p className="text-sm font-semibold">{member.user.name}</p>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={editCustomShares[member.user._id] ?? ''}
                                onChange={(e) => updateEditCustomShare(member.user._id, e.target.value)}
                                className="w-full p-3 bg-white dark:bg-slate-900 rounded-2xl border focus:border-primary-500 outline-none"
                                placeholder="Share amount"
                              />
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {editExpenseError && (
                  <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-600 p-4 text-sm text-rose-700 dark:text-rose-200 font-bold">
                    {editExpenseError}
                  </div>
                )}

                <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 p-5 border">
                  <p className="text-sm font-semibold mb-3">Preview</p>
                  <div className="grid grid-cols-1 gap-3">
                    {editPreviewShares.map((item) => (
                      <div key={item.userId} className="flex items-center justify-between rounded-2xl bg-white dark:bg-slate-900 p-3 border text-slate-700 dark:text-slate-300">
                        <span className="text-sm">{item.name}</span>
                        <span className="font-semibold">₹{item.amount.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
                  <button
                    type="button"
                    onClick={() => setShowEditExpenseModal(false)}
                    className="w-full px-4 py-4 rounded-2xl border font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingEditExpense}
                    className="w-full px-4 py-4 rounded-2xl bg-primary-600 text-white font-bold shadow-lg shadow-primary-200 dark:shadow-none disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmittingEditExpense ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* End of Modals */}

      {/* Report Settlement Issue Modal */}
      <AnimatePresence>
        {disputingSettlementId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden"
            >
              <div className="p-6 text-center border-b border-slate-100 dark:border-slate-800">
                <div className="mx-auto w-16 h-16 bg-orange-100 dark:bg-orange-900/30 rounded-full flex items-center justify-center mb-4">
                  <Info className="w-8 h-8 text-orange-600 dark:text-orange-500" />
                </div>
                <h3 className="text-xl font-bold mb-2">Report Issue</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Please provide a reason for disputing this settlement. Admin will review the dispute.
                </p>
              </div>
              <div className="p-6">
                <textarea
                  placeholder="E.g., Invalid screenshot, incorrect amount..."
                  value={disputeSettlementReason}
                  onChange={(e) => setDisputeSettlementReason(e.target.value)}
                  className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:ring-2 focus:ring-primary-500 min-h-[120px] outline-none"
                ></textarea>
              </div>
              <div className="p-6 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex gap-3">
                <button
                  onClick={() => {
                    setDisputingSettlementId(null);
                    setDisputeSettlementReason('');
                  }}
                  className="flex-1 py-3 bg-white dark:bg-slate-800 border rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    handleRespond(disputingSettlementId, 'dispute', disputeSettlementReason);
                    setDisputingSettlementId(null);
                    setDisputeSettlementReason('');
                  }}
                  disabled={!disputeSettlementReason.trim() || processingSettlementId === disputingSettlementId}
                  className="flex-1 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-bold disabled:opacity-50"
                >
                  Submit Dispute
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ChatDrawer
        groupId={activeGroup._id}
        groupName={activeGroup.name}
        isOpen={showChat}
        onClose={() => setShowChat(false)}
      />

      <EmailReportModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        group={activeGroup}
        expenses={expenses || []}
        settlements={settlements || []}
        summary={activeGroup.summary || {}}
        currentUser={currentUser}
      />
    </div>
  );
};

export default GroupDetails;
