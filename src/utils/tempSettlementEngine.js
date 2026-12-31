import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';

export const toCents = (value) => Math.round((Number(value) || 0) * 100);
export const fromCents = (value) => Number((value / 100).toFixed(2));

export const formatInr = (amount) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

export const formatPdfCurrency = (amount) =>
  `Rs. ${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

export const formatExpenseDateTime = (isoOrLocal) => {
  if (!isoOrLocal) return '-';
  const dt = new Date(isoOrLocal);
  if (Number.isNaN(dt.getTime())) return String(isoOrLocal);
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

export const formatShortDate = (isoOrLocal) => {
  if (!isoOrLocal) return '-';
  const dt = new Date(isoOrLocal);
  if (Number.isNaN(dt.getTime())) return String(isoOrLocal);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export const getCurrentDateTimeLocal = () => {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
};

export const getTempTripReportId = (trip) => {
  if (trip?.reportId) return trip.reportId;
  const dateSource = trip?.createdAt ? new Date(trip.createdAt) : new Date();
  const dateStr = Number.isNaN(dateSource.getTime())
    ? new Date().toISOString().slice(0, 10).replace(/-/g, '')
    : dateSource.toISOString().slice(0, 10).replace(/-/g, '');
  const hash = String(trip?._id || trip?.id || '0000').slice(-4).toUpperCase();
  return `SST-${dateStr}-${hash}`;
};

export const getExpenseSharesMap = (expense, memberIds) => {
  const validParticipants = (expense.participants || []).filter((id) => memberIds.includes(id));

  if (expense.splitType === 'exact' && Array.isArray(expense.splitDetails) && expense.splitDetails.length > 0) {
    return expense.splitDetails.reduce((acc, item) => {
      if (memberIds.includes(item.memberId)) {
        acc[item.memberId] = (acc[item.memberId] || 0) + toCents(item.amount);
      }
      return acc;
    }, {});
  }

  if (validParticipants.length === 0) return {};

  const totalCents = toCents(expense.amount);
  const baseShare = Math.floor(totalCents / validParticipants.length);
  const remainder = totalCents - baseShare * validParticipants.length;

  return validParticipants.reduce((acc, memberId, idx) => {
    acc[memberId] = baseShare + (idx === validParticipants.length - 1 ? remainder : 0);
    return acc;
  }, {});
};

export const calculateTempTripSummary = (trip) => {
  const members = trip?.members || [];
  const expenses = trip?.expenses || [];
  const recordedSettlements = trip?.settlements || [];
  const memberIds = members.map((m) => m.id);
  const memberMap = members.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {});

  const ledger = members.reduce((acc, m) => {
    acc[m.id] = {
      memberId: m.id,
      name: m.name,
      totalPaidCents: 0,
      totalShareCents: 0,
      settledPaidCents: 0,
      settledReceivedCents: 0
    };
    return acc;
  }, {});

  const categoryTotalsCents = {};
  let totalSpentCents = 0;

  expenses.forEach((expense) => {
    const amountCents = toCents(expense.amount);
    if (amountCents <= 0) return;

    totalSpentCents += amountCents;

    const cat = expense.category || 'General';
    categoryTotalsCents[cat] = (categoryTotalsCents[cat] || 0) + amountCents;

    if (expense.paidBy && ledger[expense.paidBy]) {
      ledger[expense.paidBy].totalPaidCents += amountCents;
    }

    const shares = getExpenseSharesMap(expense, memberIds);
    Object.entries(shares).forEach(([memberId, shareCents]) => {
      if (ledger[memberId]) {
        ledger[memberId].totalShareCents += shareCents;
      }
    });
  });

  let totalSettledCents = 0;
  recordedSettlements.forEach((s) => {
    const amountCents = toCents(s.amount);
    if (amountCents <= 0) return;
    totalSettledCents += amountCents;
    if (s.fromId && ledger[s.fromId]) {
      ledger[s.fromId].settledPaidCents += amountCents;
    }
    if (s.toId && ledger[s.toId]) {
      ledger[s.toId].settledReceivedCents += amountCents;
    }
  });

  const memberBalances = Object.values(ledger).map((entry) => {
    const netBalanceCents =
      (entry.totalPaidCents - entry.totalShareCents) +
      (entry.settledPaidCents - entry.settledReceivedCents);
    return {
      memberId: entry.memberId,
      name: entry.name,
      totalPaid: fromCents(entry.totalPaidCents),
      totalShare: fromCents(entry.totalShareCents),
      settledPaid: fromCents(entry.settledPaidCents),
      settledReceived: fromCents(entry.settledReceivedCents),
      netBalance: fromCents(netBalanceCents),
      netBalanceCents
    };
  });

  // Greedy minimum-transaction settlement algorithm for remaining dues
  const creditors = [];
  const debtors = [];

  memberBalances.forEach((entry) => {
    if (entry.netBalanceCents > 1) {
      creditors.push({ memberId: entry.memberId, amount: entry.netBalanceCents });
    } else if (entry.netBalanceCents < -1) {
      debtors.push({ memberId: entry.memberId, amount: Math.abs(entry.netBalanceCents) });
    }
  });

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const settlements = [];
  let i = 0;
  let j = 0;

  while (i < creditors.length && j < debtors.length) {
    const credit = creditors[i];
    const debt = debtors[j];
    const settleAmount = Math.min(credit.amount, debt.amount);

    settlements.push({
      fromId: debt.memberId,
      fromName: memberMap[debt.memberId]?.name || 'Member',
      toId: credit.memberId,
      toName: memberMap[credit.memberId]?.name || 'Member',
      amount: fromCents(settleAmount)
    });

    credit.amount -= settleAmount;
    debt.amount -= settleAmount;

    if (credit.amount < 1) i += 1;
    if (debt.amount < 1) j += 1;
  }

  const totalSpent = fromCents(totalSpentCents);
  const totalSettled = fromCents(totalSettledCents);
  const perPersonAvg = members.length > 0 ? fromCents(Math.round(totalSpentCents / members.length)) : 0;

  const categoryBreakdown = Object.entries(categoryTotalsCents)
    .map(([category, cents]) => ({
      category,
      amount: fromCents(cents),
      percent: totalSpentCents > 0 ? Number(((cents / totalSpentCents) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.amount - a.amount);

  const totalToSettle = fromCents(
    settlements.reduce((sum, s) => sum + toCents(s.amount), 0)
  );

  return {
    totalSpent,
    totalSettled,
    totalToSettle,
    expenseCount: expenses.length,
    recordedSettlementCount: recordedSettlements.length,
    memberCount: members.length,
    perPersonAvg,
    transferCount: settlements.length,
    memberBalances,
    settlements,
    categoryBreakdown
  };
};

export const buildWhatsAppSummaryText = (trip, summary) => {
  const reportId = getTempTripReportId(trip);
  const memberNameById = (trip.members || []).reduce((acc, m) => {
    acc[m.id] = m.name;
    return acc;
  }, {});

  const lines = [
    `*SMARTSPLIT ENTERPRISE — SETTLEMENT REPORT*`,
    `━━━━━━━━━━━━━━━━━━━━━━`,
    `*Trip:* ${trip.name}`,
    `*Report ID:* ${reportId}`,
    `*Status:* ${(trip.status || 'active').toUpperCase()}`,
    `*Generated:* ${formatExpenseDateTime(new Date().toISOString())}`,
    `━━━━━━━━━━━━━━━━━━━━━━`,
    `*EXECUTIVE SUMMARY*`,
    `• Total Expenses: ${formatPdfCurrency(summary.totalSpent)}`,
    `• Total Settled: ${formatPdfCurrency(summary.totalSettled || 0)}`,
    `• Pending Dues: ${formatPdfCurrency(summary.totalToSettle || 0)}`,
    `• Members (${trip.members.length}): ${trip.members.map((m) => m.name).join(', ')}`,
    '',
    '*1. PENDING SETTLEMENTS (WHO PAYS WHOM)*'
  ];

  if (summary.settlements.length === 0) {
    lines.push('  ✓ All members are evenly settled.');
  } else {
    summary.settlements.forEach((s, idx) => {
      lines.push(`  ${idx + 1}. *${s.fromName}* → *${s.toName}* : ${formatPdfCurrency(s.amount)}`);
    });
  }

  if ((trip.settlements || []).length > 0) {
    lines.push('', `*RECORDED PAYMENTS (${trip.settlements.length})*`);
    trip.settlements.forEach((s, idx) => {
      lines.push(
        `  ${idx + 1}. ${memberNameById[s.fromId] || 'Member'} paid ${memberNameById[s.toId] || 'Member'} ${formatPdfCurrency(s.amount)} (${s.paymentMethod || 'UPI'})`
      );
    });
  }

  lines.push('', '*2. MEMBER FINANCIAL STANDING*');
  summary.memberBalances.forEach((m) => {
    const status =
      m.netBalance > 0.01
        ? `Gets back ${formatPdfCurrency(m.netBalance)}`
        : m.netBalance < -0.01
          ? `Owes ${formatPdfCurrency(Math.abs(m.netBalance))}`
          : 'Settled';
    const paidAndSettled = (Math.round(Number(m.totalPaid || 0) * 100) + Math.round(Number(m.settledPaid || 0) * 100)) / 100;
    const shareAndRecd = (Math.round(Number(m.totalShare || 0) * 100) + Math.round(Number(m.settledReceived || 0) * 100)) / 100;
    lines.push(
      `  • *${m.name}* — Paid & Settled: ${formatPdfCurrency(paidAndSettled)} | Share & Recd: ${formatPdfCurrency(shareAndRecd)} | _${status}_`
    );
  });

  if (trip.expenses?.length > 0) {
    lines.push('', `*3. ITEMIZED EXPENSES (${trip.expenses.length})*`);
    const sorted = [...trip.expenses].sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
    sorted.forEach((exp, idx) => {
      const payer = memberNameById[exp.paidBy] || 'Unknown';
      const participants = (exp.participants || []).map((id) => memberNameById[id] || 'Unknown').join(', ');
      const placeLabel = exp.location ? ` (${exp.location})` : '';
      lines.push(
        `  ${idx + 1}. *${exp.description}*${placeLabel} [${exp.category || 'General'}]`
      );
      lines.push(
        `     ${formatPdfCurrency(exp.amount)} • Paid by ${payer} • ${formatExpenseDateTime(exp.dateTime)}`
      );
      lines.push(`     Included: ${participants}`);
    });
  }

  lines.push(
    '',
    'View Report Online (No Login):',
    `https://smartsplitakhlaque.vercel.app/report/${encodeURIComponent(reportId)}`,
    '',
    '━━━━━━━━━━━━━━━━━━━━━━',
    '_Electronically generated via SmartSplit Enterprise_'
  );
  return lines.join('\n');
};

/**
 * Enterprise Multi-Sheet Excel Workbook Export (.xlsx)
 */
export const exportTempTripToExcel = (trip, summary) => {
  if (!trip) return;
  const computed = summary || calculateTempTripSummary(trip);
  const reportId = getTempTripReportId(trip);
  const memberNameById = (trip.members || []).reduce((acc, m) => {
    acc[m.id] = m.name;
    return acc;
  }, {});

  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary
  const summaryRows = [
    ['SMARTSPLIT ENTERPRISE — TEMPORARY SETTLEMENT REPORT'],
    ['Report ID', reportId],
    ['Trip / Event Name', trip.name],
    ['Status', (trip.status || 'active').toUpperCase()],
    ['Created On', formatExpenseDateTime(trip.createdAt)],
    ['Exported On', formatExpenseDateTime(new Date().toISOString())],
    ['Currency', 'INR (₹)'],
    [],
    ['KEY PERFORMANCE INDICATORS (KPIs)'],
    ['Total Trip Spend (INR)', computed.totalSpent],
    ['Total Settled Amount (INR)', computed.totalSettled || 0],
    ['Pending Dues (INR)', computed.totalToSettle || 0],
    ['Total Members', computed.memberCount],
    ['Total Expenses Logged', computed.expenseCount],
    ['Recorded Settlement Payments', (trip.settlements || []).length],
    ['Average Spend Per Member (INR)', computed.perPersonAvg]
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 34 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

  // Sheet 2: Pending Settlement Plan
  const settlementRows =
    computed.settlements.length > 0
      ? computed.settlements.map((s, idx) => ({
          '#': idx + 1,
          'From (Payer)': s.fromName,
          'To (Receiver)': s.toName,
          'Amount (INR)': s.amount,
          'Status': 'PENDING TRANSFER'
        }))
      : [{ '#': 1, 'From (Payer)': 'All members settled', 'To (Receiver)': '-', 'Amount (INR)': 0, 'Status': 'SETTLED' }];
  const wsSettlements = XLSX.utils.json_to_sheet(settlementRows);
  wsSettlements['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 24 }, { wch: 16 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSettlements, 'Pending Plan');

  // Sheet 3: Recorded Settlements History
  const recordedRows = (trip.settlements || []).map((s, idx) => ({
    '#': idx + 1,
    'Date & Time': formatExpenseDateTime(s.dateTime || s.createdAt),
    'From (Paid By)': memberNameById[s.fromId] || 'Unknown',
    'To (Received By)': memberNameById[s.toId] || 'Unknown',
    'Method': s.paymentMethod || 'UPI',
    'Note': s.note || '-',
    'Amount (INR)': Number(s.amount || 0)
  }));
  const wsRecorded = XLSX.utils.json_to_sheet(
    recordedRows.length > 0
      ? recordedRows
      : [{ '#': '-', 'Date & Time': '-', 'From (Paid By)': 'No payments recorded', 'To (Received By)': '-', 'Method': '-', 'Note': '-', 'Amount (INR)': 0 }]
  );
  wsRecorded['!cols'] = [{ wch: 6 }, { wch: 22 }, { wch: 20 }, { wch: 20 }, { wch: 12 }, { wch: 26 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsRecorded, 'Recorded Payments');

  // Sheet 4: Member Balances
  const memberRows = computed.memberBalances.map((m, idx) => ({
    '#': idx + 1,
    'Member Name': m.name,
    'Total Paid (INR)': m.totalPaid,
    'Total Share (INR)': m.totalShare,
    'Settled Paid (INR)': m.settledPaid || 0,
    'Settled Received (INR)': m.settledReceived || 0,
    'Net Balance (INR)': m.netBalance,
    'Standing':
      m.netBalance > 0.01
        ? `Gets back ₹${m.netBalance.toFixed(2)}`
        : m.netBalance < -0.01
          ? `Needs to pay ₹${Math.abs(m.netBalance).toFixed(2)}`
          : 'Settled'
  }));
  const wsMembers = XLSX.utils.json_to_sheet(memberRows);
  wsMembers['!cols'] = [{ wch: 6 }, { wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsMembers, 'Member Balances');

  // Sheet 5: Itemized Expenses
  const sortedExpenses = [...(trip.expenses || [])].sort(
    (a, b) => new Date(a.dateTime) - new Date(b.dateTime)
  );
  const expenseRows = sortedExpenses.map((exp, idx) => ({
    '#': idx + 1,
    'Date & Time': formatExpenseDateTime(exp.dateTime),
    'Category': exp.category || 'General',
    'Description': exp.description,
    'Location / Place': exp.location || '-',
    'Paid By': memberNameById[exp.paidBy] || 'Unknown',
    'Split Type': exp.splitType === 'exact' ? 'Exact' : 'Equal',
    'Included Members': (exp.participants || []).map((id) => memberNameById[id] || 'Unknown').join(', '),
    'Amount (INR)': Number(exp.amount || 0)
  }));
  const wsExpenses = XLSX.utils.json_to_sheet(expenseRows);
  wsExpenses['!cols'] = [
    { wch: 6 },
    { wch: 22 },
    { wch: 16 },
    { wch: 28 },
    { wch: 22 },
    { wch: 20 },
    { wch: 12 },
    { wch: 34 },
    { wch: 16 }
  ];
  XLSX.utils.book_append_sheet(wb, wsExpenses, 'Itemized Expenses');

  const safeName = (trip.name || 'Temp_Trip').trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `SmartSplit_${safeName}_Settlement_Statement.xlsx`);
};

const PDF_AVATAR_COLORS = [
  [37, 99, 235],
  [5, 150, 105],
  [79, 70, 229],
  [217, 119, 6],
  [225, 29, 72],
  [8, 145, 178]
];

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'M';

/**
 * Generates an Enterprise A4 PDF matching the EXACT on-page TempSettlementReport visual UI.
 * Used for Email PDF attachment & Admin PDF downloads.
 */
export const buildTempSettlementPdfDoc = (trip, summary, ownerName) => {
  const computed = summary || calculateTempTripSummary(trip);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 32;
  const contentW = pageWidth - marginX * 2;
  const reportId = getTempTripReportId(trip);
  const status = (trip.status || 'active').toUpperCase();
  const members = trip.members || [];
  const memberNameById = members.reduce((acc, m) => {
    acc[m.id] = m.name;
    return acc;
  }, {});
  const memberColorById = members.reduce((acc, m, idx) => {
    acc[m.id] = PDF_AVATAR_COLORS[idx % PDF_AVATAR_COLORS.length];
    return acc;
  }, {});

  const drawPageFrame = () => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    doc.setFillColor(37, 99, 235);
    doc.rect(0, 0, pageWidth, 8, 'F');
  };

  const ensureSpace = (y, needed) => {
    if (y + needed > pageHeight - 62) {
      doc.addPage();
      drawPageFrame();
      return 34;
    }
    return y;
  };

  drawPageFrame();
  let y = 26;

  // 1. HEADER ROW (Brand Left | Title Center | Report ID Badge Right)
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(marginX, y, 36, 36, 8, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(37, 99, 235);
  doc.text('SS', marginX + 18, y + 23, { align: 'center' });

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('SmartSplit', marginX + 46, y + 16);

  doc.setFillColor(219, 234, 254);
  doc.roundedRect(marginX + 128, y + 4, 54, 13, 6, 6, 'F');
  doc.setFontSize(6.5);
  doc.setTextColor(29, 78, 216);
  doc.text('ENTERPRISE', marginX + 155, y + 13, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('OFFICIAL TEMP SETTLEMENT STATEMENT', marginX + 46, y + 29);

  // Center Title & Pill
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('TEMP SETTLEMENT REPORT', pageWidth / 2 + 25, y + 14, { align: 'center' });

  const badgeText = status === 'SETTLED' ? 'SETTLED AUDIT' : status === 'ARCHIVED' ? 'ARCHIVED RECORD' : 'VERIFIED AUDIT';
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(pageWidth / 2 - 22, y + 21, 94, 14, 7, 7, 'FD');
  doc.setFontSize(7);
  doc.setTextColor(5, 150, 105);
  doc.text(badgeText, pageWidth / 2 + 25, y + 30.5, { align: 'center' });

  // Right Report ID Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(pageWidth - marginX - 92, y + 2, 92, 32, 7, 7, 'FD');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  doc.text('REPORT ID', pageWidth - marginX - 46, y + 13, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text(reportId, pageWidth - marginX - 46, y + 26, { align: 'center' });

  y += 50;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 12;

  // 2. METADATA BAR
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentW, 28, 8, 8, 'FD');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Trip:', marginX + 12, y + 17);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  const safeName = (trip.name || 'Temp Trip').slice(0, 24);
  doc.text(safeName, marginX + 34, y + 17);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Created:', marginX + 205, y + 17);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatShortDate(trip.createdAt), marginX + 242, y + 17);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Date:', marginX + 322, y + 17);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatShortDate(new Date().toISOString()), marginX + 346, y + 17);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Status:', pageWidth - marginX - 78, y + 17);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 150, 105);
  doc.text(status, pageWidth - marginX - 46, y + 17);

  y += 42;

  // 3. 4 KPI CARDS (Matching Page)
  const kpiGap = 10;
  const kpiW = (contentW - kpiGap * 3) / 4;
  const kpiH = 52;
  const kpis = [
    { label: 'TOTAL EXPENSES', value: formatPdfCurrency(computed.totalSpent), color: [37, 99, 235], valColor: [15, 23, 42] },
    { label: 'TOTAL MEMBERS', value: `${computed.memberCount}`, color: [99, 102, 241], valColor: [15, 23, 42] },
    { label: 'SETTLED AMOUNT', value: formatPdfCurrency(computed.totalSettled || 0), color: [5, 150, 105], valColor: [5, 150, 105] },
    { label: 'PENDING DUES', value: formatPdfCurrency(computed.totalToSettle || 0), color: [217, 119, 6], valColor: [217, 119, 6] }
  ];

  kpis.forEach((k, idx) => {
    const x = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, kpiW, kpiH, 8, 8, 'FD');
    doc.setFillColor(...k.color);
    doc.rect(x + 6, y, kpiW - 12, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text(k.label, x + 10, y + 19);
    doc.setFontSize(11.5);
    doc.setTextColor(...k.valColor);
    doc.text(k.value, x + 10, y + 38);
  });

  y += kpiH + 14;

  // 4. SETTLEMENT STANDING BANNER
  const allSettled = computed.settlements.length === 0;
  doc.setFillColor(...(allSettled ? [236, 253, 245] : [239, 246, 255]));
  doc.setDrawColor(...(allSettled ? [167, 243, 208] : [191, 219, 254]));
  doc.roundedRect(marginX, y, contentW, 38, 8, 8, 'FD');
  doc.setFillColor(...(allSettled ? [5, 150, 105] : [37, 99, 235]));
  doc.roundedRect(marginX + 10, y + 8, 22, 22, 6, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(allSettled ? 'OK' : 'Rs', marginX + 21, y + 22.5, { align: 'center' });
  doc.setFontSize(7);
  doc.setTextColor(...(allSettled ? [6, 95, 70] : [30, 64, 175]));
  doc.text('SETTLEMENT STANDING', marginX + 40, y + 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const standingText = allSettled
    ? (computed.expenseCount === 0 ? 'No expenses recorded yet.' : 'All members are completely settled up!')
    : `${computed.settlements.length} optimal transfer(s) (${formatPdfCurrency(computed.totalToSettle || 0)}) remaining to clear all balances.`;
  doc.text(standingText, marginX + 40, y + 28.5);

  y += 54;

  // 5. MEMBER FINANCIAL SUMMARY (Rounded clean card table with avatars & pills)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Member Financial Summary', marginX, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(`${members.length} Total Members`, pageWidth - marginX, y, { align: 'right' });
  y += 8;

  const rowH = 30;
  const headerH = 22;
  const tableH = headerH + computed.memberBalances.length * rowH;
  y = ensureSpace(y, tableH + 10);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentW, tableH, 8, 8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('#', marginX + 18, y + 14, { align: 'center' });
  doc.text('MEMBER NAME', marginX + 42, y + 14);
  doc.text('PAID & SETTLED', marginX + 315, y + 14, { align: 'right' });
  doc.text('SHARE & RECD', marginX + 405, y + 14, { align: 'right' });
  doc.text('BALANCE', pageWidth - marginX - 14, y + 14, { align: 'right' });
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y + headerH, pageWidth - marginX, y + headerH);

  computed.memberBalances.forEach((m, idx) => {
    const ry = y + headerH + idx * rowH;
    if (idx > 0) {
      doc.setDrawColor(241, 245, 249);
      doc.line(marginX, ry, pageWidth - marginX, ry);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`${idx + 1}`, marginX + 18, ry + 18, { align: 'center' });

    const color = memberColorById[m.memberId] || [37, 99, 235];
    doc.setFillColor(...color);
    doc.circle(marginX + 50, ry + 15, 9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
    doc.text(getInitials(m.name), marginX + 50, ry + 17.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(m.name.slice(0, 26), marginX + 66, ry + 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const paidAndSettled = (Math.round(Number(m.totalPaid || 0) * 100) + Math.round(Number(m.settledPaid || 0) * 100)) / 100;
    const shareAndRecd = (Math.round(Number(m.totalShare || 0) * 100) + Math.round(Number(m.settledReceived || 0) * 100)) / 100;
    doc.text(formatPdfCurrency(paidAndSettled), marginX + 315, ry + 18, { align: 'right' });
    doc.text(formatPdfCurrency(shareAndRecd), marginX + 405, ry + 18, { align: 'right' });

    const isPos = m.netBalance > 0.01;
    const isNeg = m.netBalance < -0.01;
    const pillText = isPos
      ? `+${formatPdfCurrency(m.netBalance)}`
      : isNeg
        ? `-${formatPdfCurrency(Math.abs(m.netBalance))}`
        : 'SETTLED';
    const pillW = Math.max(54, pillText.length * 4.7 + 12);
    const pillX = pageWidth - marginX - 12 - pillW;

    doc.setFillColor(...(isPos ? [236, 253, 245] : isNeg ? [255, 241, 242] : [241, 245, 249]));
    doc.roundedRect(pillX, ry + 7, pillW, 16, 8, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...(isPos ? [5, 150, 105] : isNeg ? [225, 29, 72] : [100, 116, 139]));
    doc.text(pillText, pillX + pillW / 2, ry + 17.5, { align: 'center' });
  });

  y += tableH + 20;

  // 6. PENDING TRANSFERS (3-COLUMN CARDS MATCHING PAGE)
  y = ensureSpace(y, 68);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Settlement Plan (Who Pays Whom)', marginX, y);
  doc.setFontSize(8);
  doc.setTextColor(5, 150, 105);
  doc.text(`${computed.settlements.length} Pending`, pageWidth - marginX, y, { align: 'right' });
  y += 10;

  if (computed.settlements.length === 0) {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(marginX, y, contentW, 28, 7, 7, 'FD');
    doc.setFontSize(8.5);
    doc.setTextColor(6, 95, 70);
    doc.text('All members are evenly settled! No pending transfers.', marginX + 12, y + 17.5);
    y += 42;
  } else {
    const colGap = 8;
    const colW = (contentW - colGap * 2) / 3;
    const cardH = 38;
    for (let idx = 0; idx < computed.settlements.length; idx += 3) {
      y = ensureSpace(y, cardH + 8);
      for (let c = 0; c < 3 && idx + c < computed.settlements.length; c += 1) {
        const s = computed.settlements[idx + c];
        const x = marginX + c * (colW + colGap);
        doc.setFillColor(240, 253, 250);
        doc.setDrawColor(167, 243, 208);
        doc.roundedRect(x, y, colW, cardH, 7, 7, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(`${s.fromName.slice(0, 10)} -> ${s.toName.slice(0, 10)}`, x + 8, y + 16);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(100, 116, 139);
        doc.text(`TRANSFER #${idx + c + 1} • PENDING`, x + 8, y + 29);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(5, 150, 105);
        doc.text(formatPdfCurrency(s.amount), x + colW - 8, y + 22, { align: 'right' });
      }
      y += cardH + 8;
    }
    y += 10;
  }

  // 7. RECORDED SETTLEMENTS (if any)
  const recorded = trip.settlements || [];
  if (recorded.length > 0) {
    y = ensureSpace(y, 68);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`Recorded Payments (${recorded.length})`, marginX, y);
    y += 10;

    const colGap = 8;
    const colW = (contentW - colGap * 2) / 3;
    const cardH = 38;
    for (let idx = 0; idx < recorded.length; idx += 3) {
      y = ensureSpace(y, cardH + 8);
      for (let c = 0; c < 3 && idx + c < recorded.length; c += 1) {
        const s = recorded[idx + c];
        const x = marginX + c * (colW + colGap);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(x, y, colW, cardH, 7, 7, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        const fName = (memberNameById[s.fromId] || 'Member').slice(0, 10);
        const tName = (memberNameById[s.toId] || 'Member').slice(0, 10);
        doc.text(`${fName} -> ${tName}`, x + 8, y + 15);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(100, 116, 139);
        doc.text(`${s.paymentMethod || 'UPI'} • ${formatShortDate(s.dateTime || s.createdAt)}`, x + 8, y + 28);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(5, 150, 105);
        doc.text(formatPdfCurrency(s.amount), x + colW - 8, y + 22, { align: 'right' });
      }
      y += cardH + 8;
    }
    y += 10;
  }

  // 8. EXPENSES BREAKDOWN (3-COLUMN CARDS MATCHING PAGE)
  y = ensureSpace(y, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Expenses Breakdown (${computed.expenseCount})`, marginX, y);
  y += 10;

  const sortedExpenses = [...(trip.expenses || [])].sort(
    (a, b) => new Date(b.dateTime) - new Date(a.dateTime)
  );

  if (sortedExpenses.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, contentW, 30, 7, 7, 'FD');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No expenses recorded yet.', marginX + 12, y + 19);
    y += 42;
  } else {
    const colGap = 8;
    const colW = (contentW - colGap * 2) / 3;
    const cardH = 54;
    for (let idx = 0; idx < sortedExpenses.length; idx += 3) {
      y = ensureSpace(y, cardH + 8);
      for (let c = 0; c < 3 && idx + c < sortedExpenses.length; c += 1) {
        const exp = sortedExpenses[idx + c];
        const x = marginX + c * (colW + colGap);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, y, colW, cardH, 7, 7, 'FD');

        // Category pill
        const cat = (exp.category || 'General').toUpperCase().slice(0, 10);
        doc.setFillColor(239, 246, 255);
        doc.roundedRect(x + 8, y + 8, Math.max(30, cat.length * 4 + 8), 11, 3, 3, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.5);
        doc.setTextColor(29, 78, 216);
        doc.text(cat, x + 12, y + 15.5);

        // Amount right
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(formatPdfCurrency(exp.amount), x + colW - 8, y + 16, { align: 'right' });

        // Description
        doc.setFontSize(8.2);
        doc.text((exp.description || '').slice(0, 26), x + 8, y + 30);

        // Meta line
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(100, 116, 139);
        const payer = (memberNameById[exp.paidBy] || 'Member').slice(0, 14);
        const place = exp.location ? ` • ${exp.location.slice(0, 12)}` : '';
        doc.text(`By ${payer}${place}`, x + 8, y + 43);
        doc.text(formatShortDate(exp.dateTime), x + colW - 8, y + 43, { align: 'right' });
      }
      y += cardH + 8;
    }
    y += 10;
  }

  // Footer on every page (matching web report footer)
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 48, pageWidth - marginX, pageHeight - 48);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text('PREPARED BY', marginX, pageHeight - 34);
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('SmartSplit Engine', marginX, pageHeight - 23);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Electronically Verified Document', pageWidth / 2, pageHeight - 32, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(148, 163, 184);
    doc.text(`SmartSplit • ${reportId} • Page ${i} of ${totalPages}`, pageWidth / 2, pageHeight - 21, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text('AUTHORIZED BY', pageWidth - marginX, pageHeight - 34, { align: 'right' });
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(9);
    doc.setTextColor(37, 99, 235);
    doc.text(ownerName || 'Trip Organizer', pageWidth - marginX, pageHeight - 22, { align: 'right' });
  }

  return doc;
};

export const downloadTempSettlementPdf = (trip, summary, ownerName) => {
  const doc = buildTempSettlementPdfDoc(trip, summary, ownerName);
  const safeFileName = (trip.name || 'Temp_Trip')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  doc.save(`SmartSplit_${safeFileName || 'Temp_Trip'}_Settlement_Statement.pdf`);
};
