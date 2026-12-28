const toCents = (value) => Math.round((Number(value) || 0) * 100);
const fromCents = (value) => Number((value / 100).toFixed(2));

const extractId = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value._id) return String(value._id);
  if (value.id) return String(value.id);
  return String(value);
};

const getExpenseParticipantIds = (expense) => {
  if (Array.isArray(expense?.participants) && expense.participants.length > 0) {
    return [...new Set(expense.participants.map(extractId).filter(Boolean))];
  }
  if (Array.isArray(expense?.splitDetails) && expense.splitDetails.length > 0) {
    return [...new Set(expense.splitDetails.map((s) => extractId(s.user || s.memberId)).filter(Boolean))];
  }
  return [];
};

const getExpenseSharesCents = (expense) => {
  if (!expense) return {};
  if (
    (expense.splitType === 'unequal' || expense.splitType === 'exact') &&
    Array.isArray(expense.splitDetails) &&
    expense.splitDetails.length > 0
  ) {
    return expense.splitDetails.reduce((acc, split) => {
      const uid = extractId(split.user || split.memberId);
      if (!uid) return acc;
      acc[uid] = (acc[uid] || 0) + toCents(split.amount);
      return acc;
    }, {});
  }

  const participantIds = getExpenseParticipantIds(expense);
  if (participantIds.length === 0) return {};

  const totalCents = toCents(expense.amount);
  const baseShare = Math.floor(totalCents / participantIds.length);
  const remainder = totalCents - baseShare * participantIds.length;

  return participantIds.reduce((acc, uid, idx) => {
    acc[uid] = baseShare + (idx === participantIds.length - 1 ? remainder : 0);
    return acc;
  }, {});
};

/**
 * Exact client-side mirror of Backend/src/services/balanceService.js calculateDirectNet.
 * Positive result => fromUserId owes toUserId.
 * Negative result => toUserId owes fromUserId.
 */
export const calculateDirectPairNet = (expenses = [], settlements = [], fromUserId, toUserId) => {
  const fromId = extractId(fromUserId);
  const toId = extractId(toUserId);
  if (!fromId || !toId || fromId === toId) return 0;

  let netCents = 0;

  expenses.forEach((expense) => {
    const paidBy = extractId(expense.paidBy);
    const shares = getExpenseSharesCents(expense);

    if (paidBy === toId && shares[fromId]) {
      netCents += shares[fromId];
    }
    if (paidBy === fromId && shares[toId]) {
      netCents -= shares[toId];
    }
  });

  settlements
    .filter((s) => s.status === 'completed' || s.status === 'admin_approved')
    .forEach((s) => {
      const payer = extractId(s.payerId || s.fromId);
      const receiver = extractId(s.receiverId || s.toId);
      const amountCents = toCents(s.amount);

      if (payer === fromId && receiver === toId) {
        netCents -= amountCents;
      }
      if (payer === toId && receiver === fromId) {
        netCents += amountCents;
      }
    });

  return fromCents(netCents);
};

/**
 * Greedy minimum-transaction settlement plan from member net balances.
 */
export const computeOptimalTransfers = (memberBalances = []) => {
  const creditors = [];
  const debtors = [];

  memberBalances.forEach((m) => {
    const id = extractId(m.user || m.memberId || m.id);
    const name = m.user?.name || m.name || 'Member';
    const cents = toCents(m.netBalance);
    if (!id) return;
    if (cents > 1) creditors.push({ id, name, cents });
    else if (cents < -1) debtors.push({ id, name, cents: Math.abs(cents) });
  });

  creditors.sort((a, b) => b.cents - a.cents);
  debtors.sort((a, b) => b.cents - a.cents);

  const transfers = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amountCents = Math.min(debtor.cents, creditor.cents);
    if (amountCents > 1) {
      transfers.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount: fromCents(amountCents)
      });
    }
    debtor.cents -= amountCents;
    creditor.cents -= amountCents;
    if (debtor.cents <= 1) i += 1;
    if (creditor.cents <= 1) j += 1;
  }

  return transfers;
};

export const computePendingBetween = (settlements = [], payerId, receiverId) => {
  const pId = extractId(payerId);
  const rId = extractId(receiverId);
  if (!pId || !rId || pId === rId) return 0;

  const totalCents = settlements
    .filter(
      (s) =>
        s.status === 'pending' &&
        extractId(s.payerId || s.fromId) === pId &&
        extractId(s.receiverId || s.toId) === rId
    )
    .reduce((sum, s) => sum + toCents(s.amount), 0);

  return fromCents(totalCents);
};

export const getAutoSettlementSuggestion = ({
  memberBalances = [],
  expenses = [],
  settlements = [],
  payerId,
  receiverId
}) => {
  const pId = extractId(payerId);
  const rId = extractId(receiverId);
  const optimalTransfers = computeOptimalTransfers(memberBalances);

  if (!pId || !rId || pId === rId) {
    return {
      optimalTransfers,
      suggestedAmount: 0,
      optimalAmount: 0,
      directAmount: 0,
      reverseAmount: 0,
      source: 'none',
      pendingRequestAmount: 0,
      remainingAfterPending: 0
    };
  }

  const optimalMatch = optimalTransfers.find((t) => t.fromId === pId && t.toId === rId);
  const reverseOptimalMatch = optimalTransfers.find((t) => t.fromId === rId && t.toId === pId);
  const directNet = calculateDirectPairNet(expenses, settlements, pId, rId);
  const pendingRequestAmount = computePendingBetween(settlements, pId, rId);

  const optimalAmount = optimalMatch ? optimalMatch.amount : 0;
  const directAmount = directNet > 0.01 ? directNet : 0;
  const reverseAmount = reverseOptimalMatch
    ? reverseOptimalMatch.amount
    : directNet < -0.01
      ? Math.abs(directNet)
      : 0;

  let suggestedAmount = 0;
  let source = 'none';

  if (optimalAmount > 0.01) {
    suggestedAmount = optimalAmount;
    source = 'optimal';
  } else if (directAmount > 0.01) {
    suggestedAmount = directAmount;
    source = 'direct';
  } else if (reverseAmount > 0.01) {
    source = 'reverse';
  }

  const remainingAfterPending =
    suggestedAmount > 0
      ? Math.max(0, fromCents(toCents(suggestedAmount) - toCents(pendingRequestAmount)))
      : 0;

  return {
    optimalTransfers,
    suggestedAmount,
    optimalAmount,
    directAmount,
    reverseAmount,
    source,
    pendingRequestAmount,
    remainingAfterPending
  };
};
