import React, { useState, useEffect, useMemo, useCallback } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  AlertTriangle,
  Landmark,
  RotateCcw,
  Plus,
  Download,
  RefreshCw,
  CheckSquare,
  Square,
  X,
  FileText,
  Scale,
} from 'lucide-react';
import LoadingScreen from './LoadingScreen';
import ConfirmDialog from './ConfirmDialog';
import Pagination from './Pagination';

const round2 = (n) => {
  const val = Math.round((Number(n) || 0) * 100) / 100;
  return Object.is(val, -0) ? 0 : val;
};

const BankReconciliationPanel = ({
  bankAccounts = [],
  allAccounts = [],
  initialBankId = '',
  isDarkMode = true,
  balancesHidden = false,
  onDataChanged,
  onOpenVoucher,
}) => {
  const [selectedBankId, setSelectedBankId] = useState(initialBankId || bankAccounts[0]?._id || '');
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Reconciliation Form State
  const [statementDate, setStatementDate] = useState(new Date().toISOString().split('T')[0]);
  const [statementEndingBalance, setStatementEndingBalance] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Quick Bank Adjustment Modal State
  const [adjModalOpen, setAdjModalOpen] = useState(false);
  const [adjType, setAdjType] = useState('charge'); // 'charge' | 'interest'
  const [adjOffsetAccountId, setAdjOffsetAccountId] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDesc, setAdjDesc] = useState('');
  const [adjDate, setAdjDate] = useState(new Date().toISOString().split('T')[0]);

  // Custom ConfirmDialog state
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    note: '',
    confirmText: 'Confirm',
    variant: 'info',
    onConfirm: null,
  });

  const formatNaira = (val, showSign = false) => {
    if (balancesHidden) return '₦ ••••••';
    const num = Number(val) || 0;
    const abs = Math.abs(num).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    if (Math.abs(num) < 0.005) return '₦0.00';
    if (num < 0) return `-₦${abs}`;
    return showSign ? `+₦${abs}` : `₦${abs}`;
  };

  useEffect(() => {
    if (initialBankId) {
      setSelectedBankId(initialBankId);
    } else if (!selectedBankId && bankAccounts.length > 0) {
      setSelectedBankId(bankAccounts[0]._id);
    }
  }, [initialBankId, bankAccounts, selectedBankId]);

  const fetchWorkspace = useCallback(async (bankId, showFullLoader = false) => {
    if (!bankId) return;
    setLoading(true);
    if (showFullLoader) {
      setActionLoading({
        message: 'Loading Bank Reconciliation Workspace...',
        submessage: 'Pulling unreconciled ledger items and checkpoint history...',
      });
    }
    try {
      const { data } = await API.get(`/reconciliation/${bankId}`);
      setWorkspace(data);
      setSelectedKeys([]);
      setCurrentPage(1);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load reconciliation workspace.',
      });
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  }, []);

  useEffect(() => {
    if (selectedBankId) {
      setFeedback(null);
      setStatementEndingBalance('');
      setNotes('');
      fetchWorkspace(selectedBankId, false);
    }
  }, [selectedBankId, fetchWorkspace]);

  // Expense & Revenue options for Bank Adjustment Modal
  const expenseAccounts = useMemo(
    () => allAccounts.filter((a) => a.category === 'Expense' || String(a.accountCode).startsWith('5')),
    [allAccounts]
  );
  const revenueAccounts = useMemo(
    () => allAccounts.filter((a) => a.category === 'Revenue' || String(a.accountCode).startsWith('4')),
    [allAccounts]
  );

  // Filter unreconciled items up to statementDate (or show all with indicator if dated after)
  const unreconciledItems = useMemo(() => workspace?.unreconciledItems || [], [workspace]);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  // Live IFRS/GAAP Reconciliation Proof Calculation
  const stats = useMemo(() => {
    const opening = round2(workspace?.openingReconciledBalance || 0);
    let clearedDeposits = 0;
    let clearedPayments = 0;
    let unclearedCount = 0;
    let unclearedNet = 0;

    for (const item of unreconciledItems) {
      if (selectedSet.has(item.itemKey)) {
        clearedDeposits = round2(clearedDeposits + (Number(item.debit) || 0));
        clearedPayments = round2(clearedPayments + (Number(item.credit) || 0));
      } else {
        unclearedCount += 1;
        unclearedNet = round2(unclearedNet + (Number(item.net) || 0));
      }
    }

    const clearedEnding = round2(opening + clearedDeposits - clearedPayments);
    const hasStmtInput = statementEndingBalance !== '' && !Number.isNaN(Number(statementEndingBalance));
    const stmtBal = hasStmtInput ? round2(Number(statementEndingBalance)) : null;
    const difference = stmtBal !== null ? round2(stmtBal - clearedEnding) : null;
    const isBalanced = difference !== null && Math.abs(difference) < 0.01;

    return {
      opening,
      clearedDeposits,
      clearedPayments,
      clearedEnding,
      clearedCount: selectedKeys.length,
      unclearedCount,
      unclearedNet,
      stmtBal,
      difference,
      isBalanced,
    };
  }, [workspace, unreconciledItems, selectedSet, selectedKeys.length, statementEndingBalance]);

  const toggleItem = (key) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSelectAll = () => {
    if (selectedKeys.length === unreconciledItems.length) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(unreconciledItems.map((i) => i.itemKey));
    }
  };

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return unreconciledItems.slice(start, start + pageSize);
  }, [unreconciledItems, currentPage, pageSize]);

  const closeConfirm = () => setConfirmState((p) => ({ ...p, open: false, onConfirm: null }));

  const requestFinalize = () => {
    if (!workspace || !stats.isBalanced) return;
    setConfirmState({
      open: true,
      title: 'Finalize Bank Reconciliation',
      message: `Confirm reconciliation of ${workspace.bankAccount.accountName} as of ${new Date(statementDate).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })} with Statement Balance ${formatNaira(stats.stmtBal)}?`,
      note: `${stats.clearedCount} transaction(s) will be marked as Reconciled. ${stats.unclearedCount} uncleared item(s) will carry forward to your next reconciliation.`,
      confirmText: 'Finalize Reconciliation',
      variant: 'success',
      onConfirm: async () => {
        closeConfirm();
        setActionLoading({
          message: 'Finalizing Bank Reconciliation...',
          submessage: 'Verifying ₦0.00 variance and recording audit checkpoint...',
        });
        setFeedback(null);
        try {
          const { data } = await API.post(`/reconciliation/${selectedBankId}/finalize`, {
            statementDate,
            statementEndingBalance: stats.stmtBal,
            selectedItemKeys: selectedKeys,
            notes,
          });
          setFeedback({ type: 'success', text: data.message });
          setStatementEndingBalance('');
          setNotes('');
          await fetchWorkspace(selectedBankId, false);
        } catch (err) {
          setFeedback({
            type: 'error',
            text: err.response?.data?.message || 'Failed to finalize reconciliation.',
          });
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const requestUndoLast = () => {
    const latest = workspace?.history?.[0];
    if (!latest) return;
    setConfirmState({
      open: true,
      title: 'Undo Last Bank Reconciliation',
      message: `Reopen the most recent reconciliation for ${workspace.bankAccount.accountName} (${new Date(latest.statementDate).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })})?`,
      note: `This will unmark its ${latest.clearedCount} cleared transaction(s) so you can re-match them. Your posted journal entries and balances are not altered.`,
      confirmText: 'Undo Reconciliation',
      variant: 'warning',
      onConfirm: async () => {
        closeConfirm();
        setActionLoading({
          message: 'Reopening Last Reconciliation...',
          submessage: 'Returning cleared items to the unreconciled queue...',
        });
        setFeedback(null);
        try {
          const { data } = await API.delete(`/reconciliation/${selectedBankId}/last`);
          setFeedback({ type: 'success', text: data.message });
          await fetchWorkspace(selectedBankId, false);
        } catch (err) {
          setFeedback({
            type: 'error',
            text: err.response?.data?.message || 'Failed to undo last reconciliation.',
          });
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const defaultBankChargeAccountId = useMemo(() => {
    const exact = expenseAccounts.find(
      (a) => a.accountCode === '510100' || /bank charge/i.test(a.accountName || '')
    );
    return exact?._id || expenseAccounts[0]?._id || '';
  }, [expenseAccounts]);

  const openAdjustmentModal = () => {
    // Auto-suggest type & absolute difference amount when there is a non-zero difference
    const suggestedType = stats.difference !== null && stats.difference > 0 ? 'interest' : 'charge';
    setAdjType(suggestedType);
    setAdjOffsetAccountId(
      suggestedType === 'charge' ? defaultBankChargeAccountId : (revenueAccounts[0]?._id || '')
    );
    setAdjAmount(
      stats.difference !== null && Math.abs(stats.difference) >= 0.01
        ? String(Math.abs(stats.difference))
        : ''
    );
    setAdjDesc(
      suggestedType === 'charge'
        ? `Bank charges / SMS / Stamp duty — ${workspace?.bankAccount?.accountName || ''}`
        : `Bank interest / credit — ${workspace?.bankAccount?.accountName || ''}`
    );
    setAdjDate(statementDate || new Date().toISOString().split('T')[0]);
    setAdjModalOpen(true);
  };

  const handlePostAdjustment = async (e) => {
    e.preventDefault();
    setActionLoading({
      message: 'Posting Bank Adjustment Voucher...',
      submessage: 'Recording balanced double-entry BKR voucher and updating live ledger...',
    });
    setFeedback(null);
    try {
      const { data } = await API.post(`/reconciliation/${selectedBankId}/adjustment`, {
        type: adjType,
        offsetAccountId: adjOffsetAccountId,
        amount: parseFloat(adjAmount),
        description: adjDesc,
        entryDate: adjDate,
      });
      setAdjModalOpen(false);
      setFeedback({ type: 'success', text: data.message });
      await fetchWorkspace(selectedBankId, false);
      if (data.newItemKey) {
        setSelectedKeys((prev) => (prev.includes(data.newItemKey) ? prev : [...prev, data.newItemKey]));
      }
      onDataChanged?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to post bank adjustment.',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const exportHistoryExcel = () => {
    if (!workspace?.history?.length) return;
    const rows = workspace.history.map((h) => ({
      Bank: h.bankAccountName,
      'Statement Date': new Date(h.statementDate).toLocaleDateString('en-NG'),
      'Opening Reconciled (NGN)': h.openingReconciledBalance,
      'Cleared Inflows (NGN)': h.clearedDeposits,
      'Cleared Outflows (NGN)': h.clearedPayments,
      'Statement Ending Balance (NGN)': h.statementEndingBalance,
      'Book Balance (NGN)': h.bookBalanceAtReconcile,
      'Items Cleared': h.clearedCount,
      'Uncleared Carried Forward': h.unclearedCount,
      'Reconciled By': h.reconciledBy,
      Notes: h.notes || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Reconciliation History');
    XLSX.writeFile(wb, `Bank_Reconciliation_${workspace.bankAccount.accountName.replace(/\s+/g, '_')}.xlsx`);
  };

  const cardBg = isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm';
  const subText = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const borderCol = isDarkMode ? 'border-slate-800' : 'border-slate-200';
  const inputCls = isDarkMode
    ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-blue-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600';
  const btnSecondary = isDarkMode
    ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-200'
    : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700';

  if (bankAccounts.length === 0) {
    return (
      <div className={`p-10 rounded-2xl border text-center text-sm ${cardBg} ${subText}`}>
        Add a bank account first to begin bank reconciliation.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {actionLoading && (
        <LoadingScreen message={actionLoading.message} submessage={actionLoading.submessage} />
      )}

      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-[10px] uppercase font-bold opacity-80 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* STEP 1: RECONCILIATION SETUP BAR */}
      <div className={`p-5 rounded-2xl border space-y-4 ${cardBg}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold tracking-tight flex items-center gap-2">
              <Scale size={16} className="text-slate-400" />
              Bank Statement Reconciliation
            </h3>
            <p className={`text-[11px] mt-0.5 ${subText}`}>
              Match cleared ledger entries against your real bank statement until Difference equals ₦0.00.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={openAdjustmentModal}
              disabled={!workspace}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-40 ${btnSecondary}`}
            >
              <Plus size={13} />
              Record Bank Adjustment
            </button>

            <button
              type="button"
              onClick={() => fetchWorkspace(selectedBankId, true)}
              className={`p-2 rounded-xl border transition-all ${btnSecondary}`}
              title="Refresh workspace"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-blue-500' : ''} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Bank Account</label>
            <select
              value={selectedBankId}
              onChange={(e) => setSelectedBankId(e.target.value)}
              className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
            >
              {bankAccounts.map((b) => (
                <option key={b._id} value={b._id}>
                  [{b.accountCode}] {b.accountName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Statement Date</label>
            <input
              type="date"
              value={statementDate}
              onChange={(e) => setStatementDate(e.target.value)}
              className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
            />
          </div>

          <div>
            <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>
              Actual Bank Statement Balance (₦) *
            </label>
            <input
              type="number"
              step="any"
              value={statementEndingBalance}
              onChange={(e) => setStatementEndingBalance(e.target.value)}
              placeholder="Enter ending balance from bank"
              className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs font-mono font-bold outline-none ${inputCls}`}
            />
          </div>

          <div>
            <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Dec 2026 GTB statement"
              className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs outline-none ${inputCls}`}
            />
          </div>
        </div>
      </div>

      {/* STEP 2: LIVE RECONCILIATION PROOF STRIP */}
      {workspace && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <div className={`p-4 rounded-2xl border ${cardBg}`}>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Opening Reconciled</p>
            <p className="text-base font-bold font-mono mt-1">{formatNaira(stats.opening)}</p>
            <p className={`text-[10px] mt-1 ${subText}`}>
              {workspace.lastReconciliationDate
                ? `Last: ${new Date(workspace.lastReconciliationDate).toLocaleDateString('en-NG', { day: '2-digit', month: 'short' })}`
                : 'Initial ledger opening'}
            </p>
          </div>

          <div className={`p-4 rounded-2xl border ${cardBg}`}>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Cleared Movements</p>
            <p className="text-base font-bold font-mono mt-1">
              {formatNaira(round2(stats.clearedDeposits - stats.clearedPayments), true)}
            </p>
            <p className={`text-[10px] mt-1 ${subText}`}>
              {stats.clearedCount} ticked · In {formatNaira(stats.clearedDeposits)} / Out {formatNaira(stats.clearedPayments)}
            </p>
          </div>

          <div className={`p-4 rounded-2xl border ${cardBg}`}>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Cleared Ledger Bal</p>
            <p className="text-base font-bold font-mono mt-1">{formatNaira(stats.clearedEnding)}</p>
            <p className={`text-[10px] mt-1 ${subText}`}>
              Book Bal: {formatNaira(workspace.bookBalance)}
            </p>
          </div>

          <div className={`p-4 rounded-2xl border ${cardBg}`}>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Uncleared Items</p>
            <p className="text-base font-bold font-mono mt-1">{stats.unclearedCount} item(s)</p>
            <p className={`text-[10px] mt-1 ${subText}`}>
              Net in transit: {formatNaira(stats.unclearedNet, true)}
            </p>
          </div>

          <div className={`p-4 rounded-2xl border ${cardBg}`}>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Difference</p>
            <p
              className={`text-base font-bold font-mono mt-1 ${
                stats.difference === null
                  ? subText
                  : stats.isBalanced
                  ? 'text-emerald-500'
                  : 'text-rose-500'
              }`}
            >
              {stats.difference === null ? 'Enter statement bal.' : formatNaira(stats.difference, true)}
            </p>
            <p className={`text-[10px] mt-1 font-semibold ${stats.isBalanced ? 'text-emerald-500' : subText}`}>
              {stats.difference === null
                ? 'Waiting for statement balance'
                : stats.isBalanced
                ? 'Reconciled — Ready to finalize'
                : 'Must equal ₦0.00 to finalize'}
            </p>
          </div>
        </div>
      )}

      {/* STEP 3: UNRECONCILED LEDGER TRANSACTIONS TABLE */}
      <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
        <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-3 ${borderCol}`}>
          <div className="flex items-center gap-3">
            <h4 className="text-xs font-bold uppercase tracking-wider">
              Unreconciled Transactions ({unreconciledItems.length})
            </h4>
            {unreconciledItems.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAll}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-all ${btnSecondary}`}
              >
                {selectedKeys.length === unreconciledItems.length ? <CheckSquare size={12} /> : <Square size={12} />}
                {selectedKeys.length === unreconciledItems.length ? 'Unselect All' : 'Select All'}
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!stats.isBalanced || !workspace}
            onClick={requestFinalize}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            title={stats.isBalanced ? 'Finalize reconciliation checkpoint' : 'Difference must be ₦0.00 before finalizing'}
          >
            <CheckCircle2 size={14} />
            Finalize Reconciliation
          </button>
        </div>

        {loading && !workspace ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading unreconciled items...</div>
        ) : unreconciledItems.length === 0 ? (
          <div className={`p-10 text-center text-xs ${subText}`}>
            <CheckCircle2 size={24} className="mx-auto mb-2 text-emerald-500" />
            All posted ledger transactions for this bank have been reconciled.
            {stats.isBalanced && (
              <p className="mt-1">Your statement balance matches the reconciled balance — you can still record a zero-movement checkpoint above.</p>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b text-[10px] font-semibold uppercase tracking-wider ${borderCol} ${subText}`}>
                    <th className="py-3 px-4 w-10 text-center">Clear</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Voucher</th>
                    <th className="py-3 px-4">Description / Counterparty</th>
                    <th className="py-3 px-4 text-right">Inflow (Dr)</th>
                    <th className="py-3 px-4 text-right">Outflow (Cr)</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                  {paginatedItems.map((item) => {
                    const checked = selectedSet.has(item.itemKey);
                    return (
                      <tr
                        key={item.itemKey}
                        onClick={() => toggleItem(item.itemKey)}
                        className={`cursor-pointer transition-colors ${
                          checked
                            ? isDarkMode
                              ? 'bg-blue-600/10'
                              : 'bg-blue-50/70'
                            : isDarkMode
                            ? 'hover:bg-slate-800/40'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                          />
                        </td>
                        <td className={`py-3 px-4 font-mono text-[11px] whitespace-nowrap ${subText}`}>
                          {new Date(item.date).toLocaleDateString('en-NG', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenVoucher?.(item.entryId);
                            }}
                            className="text-blue-500 font-semibold hover:underline"
                            title="Inspect double-entry voucher"
                          >
                            {item.voucherNumber}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium truncate max-w-xs">{item.description}</p>
                          <p className={`text-[10px] ${subText}`}>
                            {item.counterpartyCode ? `[${item.counterpartyCode}] ` : ''}
                            {item.counterpartyName}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-500 whitespace-nowrap">
                          {item.debit > 0 ? formatNaira(item.debit) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-rose-500 whitespace-nowrap">
                          {item.credit > 0 ? formatNaira(item.credit) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalItems={unreconciledItems.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[5, 10, 25]}
              itemLabel="unreconciled items"
              isDarkMode={isDarkMode}
            />
          </>
        )}
      </div>

      {/* STEP 4: RECONCILIATION AUDIT HISTORY */}
      {workspace?.history?.length > 0 && (
        <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
          <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-3 ${borderCol}`}>
            <h4 className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
              <FileText size={14} className="text-slate-400" />
              Reconciliation Audit History ({workspace.history.length})
            </h4>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestUndoLast}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition-all ${btnSecondary}`}
                title="Reopen the most recent reconciliation checkpoint"
              >
                <RotateCcw size={12} />
                Undo Last Reconciliation
              </button>

              <button
                type="button"
                onClick={exportHistoryExcel}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition-all ${btnSecondary}`}
              >
                <Download size={12} />
                Export .xlsx
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-semibold uppercase tracking-wider ${borderCol} ${subText}`}>
                  <th className="py-3 px-4">Statement Date</th>
                  <th className="py-3 px-4 text-right">Opening</th>
                  <th className="py-3 px-4 text-right">Cleared Ending</th>
                  <th className="py-3 px-4 text-center">Items Cleared</th>
                  <th className="py-3 px-4">Reconciled By / Notes</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
                {workspace.history.map((h, idx) => (
                  <tr key={h._id} className={isDarkMode ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                    <td className="py-3 px-4 font-mono text-[11px] font-semibold whitespace-nowrap">
                      {new Date(h.statementDate).toLocaleDateString('en-NG', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                      {idx === 0 && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 text-[9px] font-bold uppercase">
                          Latest
                        </span>
                      )}
                    </td>
                    <td className={`py-3 px-4 text-right font-mono text-[11px] ${subText}`}>
                      {formatNaira(h.openingReconciledBalance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[11px] font-bold">
                      {formatNaira(h.statementEndingBalance)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-[11px]">
                      {h.clearedCount} cleared · {h.unclearedCount} carried
                    </td>
                    <td className={`py-3 px-4 text-[11px] ${subText}`}>
                      <span className={isDarkMode ? 'text-slate-300 font-medium' : 'text-slate-700 font-medium'}>
                        {h.reconciledBy}
                      </span>
                      {h.notes ? ` — ${h.notes}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* QUICK BANK ADJUSTMENT MODAL */}
      {adjModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setAdjModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`px-6 py-4 border-b flex items-center justify-between ${borderCol}`}>
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                  isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'
                }`}>
                  <Landmark size={16} />
                </div>
                <div>
                  <h4 className="text-sm font-bold">Record Bank Adjustment</h4>
                  <p className={`text-[11px] ${subText}`}>{workspace?.bankAccount?.accountName}</p>
                </div>
              </div>
              <button type="button" onClick={() => setAdjModalOpen(false)} className="p-1.5 text-slate-400 hover:text-white">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handlePostAdjustment} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdjType('charge');
                    setAdjOffsetAccountId(defaultBankChargeAccountId);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    adjType === 'charge' ? 'bg-blue-600 border-blue-500 text-white' : btnSecondary
                  }`}
                >
                  Bank Fee / Charge
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdjType('interest');
                    setAdjOffsetAccountId(revenueAccounts[0]?._id || '');
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    adjType === 'interest' ? 'bg-blue-600 border-blue-500 text-white' : btnSecondary
                  }`}
                >
                  Bank Interest / Credit
                </button>
              </div>

              <div>
                <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>
                  {adjType === 'charge' ? 'Expense Account (Debit)' : 'Revenue Account (Credit)'}
                </label>
                <select
                  required
                  value={adjOffsetAccountId}
                  onChange={(e) => setAdjOffsetAccountId(e.target.value)}
                  className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
                >
                  {(adjType === 'charge' ? expenseAccounts : revenueAccounts).map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      [{acc.accountCode}] {acc.accountName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Amount (₦)</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    placeholder="0.00"
                    className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs font-mono font-bold outline-none ${inputCls}`}
                  />
                </div>
                <div>
                  <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Entry Date</label>
                  <input
                    type="date"
                    required
                    value={adjDate}
                    onChange={(e) => setAdjDate(e.target.value)}
                    className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
                  />
                </div>
              </div>

              <div>
                <label className={`text-[10px] font-bold uppercase tracking-wider ${subText}`}>Description</label>
                <input
                  type="text"
                  required
                  value={adjDesc}
                  onChange={(e) => setAdjDesc(e.target.value)}
                  className={`w-full mt-1 px-3 py-2.5 rounded-xl border text-xs outline-none ${inputCls}`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAdjModalOpen(false)} className={`px-4 py-2 rounded-xl border text-xs font-bold ${btnSecondary}`}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!adjOffsetAccountId || !(parseFloat(adjAmount) > 0)}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-40 transition-all"
                >
                  Post Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        note={confirmState.note}
        confirmText={confirmState.confirmText}
        variant={confirmState.variant}
        isDarkMode={isDarkMode}
        onConfirm={confirmState.onConfirm}
        onCancel={closeConfirm}
      />
    </div>
  );
};

export default BankReconciliationPanel;
