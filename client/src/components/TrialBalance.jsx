import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import {
  AlertCircle,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  Search,
  Scale,
  X,
  ChevronRight,
  EyeOff,
} from 'lucide-react';

const CATEGORIES = ['All', 'Asset', 'Liability', 'Equity', 'Revenue', 'Expense'];

const CATEGORY_BADGE = {
  Asset: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  Liability: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  Equity: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  Revenue: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  Expense: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
};

const formatNaira = (val, hidden = false, showSign = false) => {
  if (hidden) return '••••••';
  const num = Number(val) || 0;
  const absFormatted = Math.abs(num).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (Math.abs(num) < 0.005) return '₦0.00';
  if (num < 0) return `-₦${absFormatted}`;
  return showSign ? `+₦${absFormatted}` : `₦${absFormatted}`;
};

const TrialBalance = ({ isDarkMode = true, balancesHidden = false }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState('');

  // View & Filter state
  const [viewMode, setViewMode] = useState('net'); // 'net' (Debit | Credit | Net) | 'activity' (Opening | Debit | Credit | Net)
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [hideZeroRows, setHideZeroRows] = useState(false);

  // Account Drill-Down Drawer state
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [statement, setStatement] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);

  const fetchTrialBalance = async (isManual = false) => {
    if (isManual) {
      setActionLoading({
        message: 'Compiling Net Trial Balance...',
        submessage: 'Summing debit, credit, and net positions across all ledger accounts...',
      });
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const res = await API.get('/reports/trial-balance');
      setData(res.data);
    } catch (err) {
      console.error('Failed to load Trial Balance:', err);
      setError('Failed to fetch Trial Balance from General Ledger.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchTrialBalance();
  }, []);

  const openAccountStatement = async (row) => {
    setSelectedAccount(row);
    setStatement(null);
    setStatementLoading(true);
    try {
      const res = await API.get(`/reports/statement/${row.id}`);
      setStatement(res.data);
    } catch (err) {
      console.error('Failed to load account statement:', err);
    } finally {
      setStatementLoading(false);
    }
  };

  const exportExcel = () => {
    if (!data) return;

    setActionLoading({
      message: 'Exporting Net Trial Balance to Excel...',
      submessage: 'Formatting Debit, Credit, Opening, and Net Balance columns...',
    });

    setTimeout(() => {
      try {
        const sheetRows = [
          ['Treasury Intelligence — Net General Ledger Trial Balance'],
          [`Exported: ${new Date().toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}`],
          [],
          [
            'Account Code',
            'Account Name',
            'Category',
            'Opening Balance (NGN)',
            'Period Debit (NGN)',
            'Period Credit (NGN)',
            'Closing Debit (NGN)',
            'Closing Credit (NGN)',
            'Net Balance (Dr - Cr) (NGN)',
          ],
        ];

        data.rows.forEach((r) => {
          sheetRows.push([
            r.accountCode,
            r.accountName,
            r.category,
            r.openingBalance || 0,
            r.periodDebit || 0,
            r.periodCredit || 0,
            r.debitBalance || 0,
            r.creditBalance || 0,
            r.closingNet ?? (r.debitBalance || 0) - (r.creditBalance || 0),
          ]);
        });

        sheetRows.push([]);
        sheetRows.push([
          'TOTALS',
          '',
          '',
          data.totals.totalOpening || 0,
          data.totals.totalPeriodDebit || 0,
          data.totals.totalPeriodCredit || 0,
          data.totals.totalDebit || 0,
          data.totals.totalCredit || 0,
          data.totals.totalNet || 0,
        ]);

        const ws = XLSX.utils.aoa_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Net Trial Balance');
        XLSX.writeFile(wb, `Treasury_Net_Trial_Balance_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } catch (err) {
        console.error('Export error:', err);
      } finally {
        setActionLoading(null);
      }
    }, 350);
  };

  const ui = {
    card: isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm',
    cardSoft: isDarkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200',
    title: isDarkMode ? 'text-white' : 'text-slate-900',
    subText: isDarkMode ? 'text-slate-400' : 'text-slate-500',
    border: isDarkMode ? 'border-slate-800' : 'border-slate-200',
    th: isDarkMode ? 'bg-slate-950/80 text-slate-400 border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-200',
    td: isDarkMode ? 'border-slate-800/70 text-slate-200' : 'border-slate-200 text-slate-800',
    hover: isDarkMode ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50',
    input: isDarkMode
      ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-600 focus:border-blue-500'
      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500',
    btnSecondary: isDarkMode
      ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700',
  };

  if (loading && !data) {
    return (
      <LoadingScreen
        message="Compiling Net Trial Balance..."
        submessage="Summing debit, credit, and net values across all General Ledger accounts..."
      />
    );
  }

  // Filter rows
  const filteredRows = (data?.rows || []).filter((r) => {
    if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
    if (hideZeroRows) {
      const hasAnyValue =
        viewMode === 'net'
          ? Math.abs(r.debitBalance || 0) >= 0.01 || Math.abs(r.creditBalance || 0) >= 0.01
          : Math.abs(r.openingBalance || 0) >= 0.01 ||
            Math.abs(r.periodDebit || 0) >= 0.01 ||
            Math.abs(r.periodCredit || 0) >= 0.01 ||
            Math.abs(r.closingNet || 0) >= 0.01;
      if (!hasAnyValue) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        r.accountCode.toLowerCase().includes(q) ||
        r.accountName.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Compute displayed footer totals (reflects active filter if filtered, or full ledger)
  const visibleTotals = filteredRows.reduce(
    (acc, r) => {
      const closingNet = r.closingNet ?? (r.debitBalance || 0) - (r.creditBalance || 0);
      acc.opening += r.openingBalance || 0;
      acc.periodDebit += r.periodDebit || 0;
      acc.periodCredit += r.periodCredit || 0;
      acc.debit += r.debitBalance || 0;
      acc.credit += r.creditBalance || 0;
      acc.net += closingNet;
      return acc;
    },
    { opening: 0, periodDebit: 0, periodCredit: 0, debit: 0, credit: 0, net: 0 }
  );

  const isFiltered = categoryFilter !== 'All' || Boolean(searchQuery.trim()) || hideZeroRows;
  const fullNet = data?.totals?.totalNet ?? (data?.totals?.totalDebit || 0) - (data?.totals?.totalCredit || 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen
          message={actionLoading.message}
          submessage={actionLoading.submessage}
        />
      )}

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            <Scale size={13} />
            <span>General Ledger • Equilibrium Proof</span>
          </div>
          <h1 className={`text-2xl font-black tracking-tight mt-1 ${ui.title}`}>
            Net General Ledger Trial Balance
          </h1>
          <p className={`text-xs mt-1 ${ui.subText}`}>
            Live Debit, Credit, and Net (`Debit − Credit`) verification across all accounts. Click any account to inspect its ledger statement.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* View Mode Switcher */}
          <div className={`p-1 rounded-xl border flex items-center gap-1 ${ui.card}`}>
            <button
              onClick={() => setViewMode('net')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'net' ? 'bg-blue-600 text-white shadow-sm' : ui.subText
              }`}
            >
              Debit / Credit / Net
            </button>
            <button
              onClick={() => setViewMode('activity')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'activity' ? 'bg-blue-600 text-white shadow-sm' : ui.subText
              }`}
            >
              Opening + Activity
            </button>
          </div>

          <button
            onClick={() => fetchTrialBalance(true)}
            title="Refresh Trial Balance"
            className={`p-2 rounded-xl border transition-all ${ui.btnSecondary}`}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={exportExcel}
            disabled={!data}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold tracking-wider uppercase transition-all disabled:opacity-50 ${ui.btnSecondary}`}
          >
            <FileSpreadsheet size={14} />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-8 text-center text-rose-400 border border-rose-500/20 bg-rose-500/5 rounded-2xl text-sm">
          {error}
        </div>
      ) : data ? (
        <>
          {/* KPI Equilibrium Strip */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className={`p-4 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Total Debit</p>
              <p className={`text-xl font-bold font-mono mt-1`}>
                {formatNaira(data.totals.totalDebit, balancesHidden)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>Assets &amp; Expenses</p>
            </div>

            <div className={`p-4 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Total Credit</p>
              <p className={`text-xl font-bold font-mono mt-1`}>
                {formatNaira(data.totals.totalCredit, balancesHidden)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>Liabilities, Equity &amp; Revenue</p>
            </div>

            <div className={`p-4 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Net Value (Dr − Cr)</p>
              <p
                className={`text-xl font-black font-mono mt-1 ${
                  data.totals.isBalanced ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatNaira(fullNet, balancesHidden)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>Must equal ₦0.00</p>
            </div>

            <div
              className={`p-4 rounded-2xl border flex flex-col justify-between ${
                data.totals.isBalanced
                  ? ui.card
                  : isDarkMode
                  ? 'bg-rose-950/30 border-rose-500/30'
                  : 'bg-rose-50 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {data.totals.isBalanced ? (
                  <CheckCircle2 size={16} className="text-emerald-600" />
                ) : (
                  <AlertCircle size={16} className="text-rose-500" />
                )}
                <span className={`text-[10px] font-bold uppercase tracking-widest ${data.totals.isBalanced ? ui.title : 'text-rose-500'}`}>
                  {data.totals.isBalanced ? 'Balanced' : 'Out of Balance'}
                </span>
              </div>
              <p className={`text-xs font-medium mt-2 ${data.totals.isBalanced ? ui.subText : 'text-rose-500'}`}>
                {data.totals.isBalanced
                  ? 'Total Debits equal Total Credits across all posted vouchers.'
                  : `Variance of ${formatNaira(data.totals.difference, balancesHidden)} detected.`}
              </p>
            </div>
          </div>

          {/* Filter & Table Card */}
          <div className={`rounded-2xl border overflow-hidden ${ui.card}`}>
            {/* Filter Toolbar */}
            <div className={`px-5 py-3.5 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${ui.border}`}>
              <div className="flex items-center gap-1.5 flex-wrap">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      categoryFilter === cat
                        ? 'bg-blue-600 text-white shadow-sm'
                        : `${ui.subText} hover:bg-slate-500/10`
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <button
                  onClick={() => setHideZeroRows((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                    hideZeroRows
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : ui.btnSecondary
                  }`}
                >
                  <EyeOff size={13} />
                  <span>Hide Zero</span>
                </button>

                <div className="relative w-full sm:w-56">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search code or account..."
                    className={`w-full pl-9 pr-3 py-1.5 rounded-lg border text-xs outline-none ${ui.input}`}
                  />
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${ui.th}`}>
                    <th className="px-4 py-3 font-mono">Code</th>
                    <th className="px-4 py-3">Account Description</th>
                    <th className="px-4 py-3">Type</th>
                    {viewMode === 'activity' && (
                      <th className="px-4 py-3 font-mono text-right">Opening (₦)</th>
                    )}
                    <th className="px-4 py-3 font-mono text-right">Debit (₦)</th>
                    <th className="px-4 py-3 font-mono text-right">Credit (₦)</th>
                    <th className="px-4 py-3 font-mono text-right">Net (Dr − Cr)</th>
                    <th className="w-8 px-2 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={viewMode === 'activity' ? 8 : 7} className={`py-12 text-center ${ui.subText}`}>
                        No accounts match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const closingNet = row.closingNet ?? (row.debitBalance || 0) - (row.creditBalance || 0);
                      const displayDebit = viewMode === 'net' ? row.debitBalance : row.periodDebit;
                      const displayCredit = viewMode === 'net' ? row.creditBalance : row.periodCredit;

                      return (
                        <tr
                          key={row.id}
                          onClick={() => openAccountStatement(row)}
                          className={`border-b last:border-0 cursor-pointer transition-colors group ${ui.td} ${ui.hover}`}
                        >
                          <td className="px-4 py-3 font-mono text-slate-400 font-semibold whitespace-nowrap">
                            {row.accountCode}
                          </td>
                          <td className="px-4 py-3 font-semibold">{row.accountName}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${
                                CATEGORY_BADGE[row.category] || ''
                              }`}
                            >
                              {row.category}
                            </span>
                          </td>

                          {viewMode === 'activity' && (
                            <td className={`px-4 py-3 font-mono text-right whitespace-nowrap ${ui.subText}`}>
                              {Math.abs(row.openingBalance || 0) >= 0.01
                                ? formatNaira(row.openingBalance, balancesHidden)
                                : '—'}
                            </td>
                          )}

                          <td className="px-4 py-3 font-mono text-right font-medium whitespace-nowrap">
                            {displayDebit > 0 ? formatNaira(displayDebit, balancesHidden) : '—'}
                          </td>

                          <td className="px-4 py-3 font-mono text-right font-medium whitespace-nowrap">
                            {displayCredit > 0 ? formatNaira(displayCredit, balancesHidden) : '—'}
                          </td>

                          <td
                            className={`px-4 py-3 font-mono text-right font-bold whitespace-nowrap ${
                              closingNet > 0.005
                                ? ''
                                : closingNet < -0.005
                                ? 'text-slate-400'
                                : ui.subText
                            }`}
                          >
                            {formatNaira(closingNet, balancesHidden)}
                          </td>

                          <td className="px-2 py-3 text-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <ChevronRight size={14} className="text-slate-400 mx-auto" />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr
                    className={`border-t-2 font-black ${
                      isDarkMode
                        ? 'border-blue-500/40 bg-slate-950 text-white'
                        : 'border-blue-500 bg-slate-100 text-slate-900'
                    }`}
                  >
                    <td colSpan={3} className="px-4 py-4 text-xs uppercase tracking-widest text-slate-400">
                      {isFiltered ? `Filtered Subtotal (${filteredRows.length} accounts)` : 'Total General Ledger Balance'}
                    </td>

                    {viewMode === 'activity' && (
                      <td className="px-4 py-4 font-mono text-right text-xs">
                        {formatNaira(visibleTotals.opening, balancesHidden)}
                      </td>
                    )}

                    <td className="px-4 py-4 font-mono text-right text-sm">
                      {formatNaira(
                        viewMode === 'net' ? visibleTotals.debit : visibleTotals.periodDebit,
                        balancesHidden
                      )}
                    </td>

                    <td className="px-4 py-4 font-mono text-right text-sm">
                      {formatNaira(
                        viewMode === 'net' ? visibleTotals.credit : visibleTotals.periodCredit,
                        balancesHidden
                      )}
                    </td>

                    <td
                      className={`px-4 py-4 font-mono text-right text-sm ${
                        Math.abs(visibleTotals.net) < 0.01 ? 'text-emerald-500' : ''
                      }`}
                    >
                      {formatNaira(visibleTotals.net, balancesHidden)}
                    </td>

                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* Account Statement Drill-Down Modal / Drawer */}
      {selectedAccount && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end animate-in fade-in duration-200"
          onClick={() => setSelectedAccount(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl h-full border-l flex flex-col ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {/* Drawer Header */}
            <div className={`px-6 py-5 border-b flex items-start justify-between gap-4 ${ui.border}`}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-400">
                    {selectedAccount.accountCode}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                      CATEGORY_BADGE[selectedAccount.category] || ''
                    }`}
                  >
                    {selectedAccount.category}
                  </span>
                </div>
                <h3 className="text-lg font-black mt-1">{selectedAccount.accountName}</h3>
                <p className={`text-xs mt-0.5 ${ui.subText}`}>
                  Opening: {formatNaira(selectedAccount.openingBalance, balancesHidden)} • Closing Net:{' '}
                  <strong className={ui.title}>{formatNaira(selectedAccount.closingNet, balancesHidden)}</strong>
                </p>
              </div>
              <button
                onClick={() => setSelectedAccount(null)}
                className={`p-2 rounded-xl border ${ui.btnSecondary}`}
              >
                <X size={16} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {statementLoading ? (
                <div className={`py-16 text-center text-xs ${ui.subText}`}>
                  Loading posted ledger lines...
                </div>
              ) : !statement || (statement.transactions || statement.lines || []).length === 0 ? (
                <div className={`py-16 text-center rounded-2xl border border-dashed ${ui.border} ${ui.subText}`}>
                  <p className="text-sm font-semibold">No posted journal movements yet.</p>
                  <p className="text-xs mt-1">
                    Current balance reflects the opening balance registered at setup.
                  </p>
                </div>
              ) : (
                <div className={`rounded-xl border overflow-hidden ${ui.border}`}>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${ui.th}`}>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Batch</th>
                        <th className="px-3 py-2.5">Description</th>
                        <th className="px-3 py-2.5 text-right">Debit</th>
                        <th className="px-3 py-2.5 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(statement.transactions || statement.lines || []).map((line, i) => (
                        <tr key={i} className={`border-b last:border-0 ${ui.td}`}>
                          <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                            {new Date(line.date).toLocaleDateString('en-NG', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </td>
                          <td className="px-3 py-2.5 font-mono font-semibold text-slate-400 whitespace-nowrap">
                            {line.batchId || line.voucherNumber}
                          </td>
                          <td className="px-3 py-2.5">{line.description}</td>
                          <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                            {line.debit > 0 ? formatNaira(line.debit, balancesHidden) : '—'}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                            {line.credit > 0 ? formatNaira(line.credit, balancesHidden) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TrialBalance;
