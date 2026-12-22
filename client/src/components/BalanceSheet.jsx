import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import {
  Scale,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Landmark,
  Users,
  Briefcase,
  Truck,
  ShieldAlert,
  TrendingUp,
  EyeOff,
} from 'lucide-react';

const formatNaira = (val, hidden = false) => {
  if (hidden) return '••••••';
  const num = Number(val) || 0;
  const formatted = Math.abs(num).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < -0.005 ? `-₦${formatted}` : `₦${formatted}`;
};

const BalanceSheet = ({ isDarkMode = true, balancesHidden = false }) => {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [hideZero, setHideZero] = useState(true);
  const [error, setError] = useState('');

  const fetchBalanceSheet = async (isManual = false) => {
    if (isManual) {
      setActionLoading({
        message: 'Compiling Statement of Financial Position...',
        submessage: 'Verifying Assets = Liabilities + Equity across live General Ledger balances...',
      });
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const { data } = await API.get('/reports/balance-sheet');
      setReport(data);
    } catch (err) {
      console.error('Balance Sheet load failed:', err);
      setError(err.response?.data?.message || 'Failed to compile Balance Sheet.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchBalanceSheet();
  }, []);

  const exportExcel = () => {
    if (!report) return;
    setActionLoading({
      message: 'Exporting Balance Sheet to Excel...',
      submessage: 'Formatting Assets, Liabilities, Equity, and Accounting Equation proof...',
    });

    setTimeout(() => {
      try {
        const rows = [
          ['Treasury Intelligence — Balance Sheet (Statement of Financial Position)'],
          [`As of: ${new Date(report.asOf).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}`],
          [],
          ['SECTION', 'CODE', 'ACCOUNT NAME', 'AMOUNT (NGN)'],
          ['--- ASSETS ---', '', '', ''],
          ...report.assets.cashAndBanks.map((a) => ['Cash & Banks', a.code, a.name, a.balance]),
          ['Subtotal', '', 'Total Cash & Banks', report.assets.totalCashAndBanks],
          ...report.assets.receivables.map((a) => ['Receivables', a.code, a.name, a.balance]),
          ['Subtotal', '', 'Total Receivables', report.assets.totalReceivables],
          ...report.assets.investmentsAndFixed.map((a) => ['Investments & Fixed Assets', a.code, a.name, a.balance]),
          ['Subtotal', '', 'Total Investments & Fixed Assets', report.assets.totalInvestmentsAndFixed],
          ['TOTAL ASSETS', '', '', report.assets.totalAssets],
          [],
          ['--- LIABILITIES ---', '', '', ''],
          ...report.liabilities.tradeVendors.map((a) => ['Trade Vendors', a.code, a.name, a.balance]),
          ['Subtotal', '', 'Total Trade Vendors', report.liabilities.totalTradeVendors],
          ...report.liabilities.loansAndPayables.map((a) => ['Loans & Payables', a.code, a.name, a.balance]),
          ['Subtotal', '', 'Total Loans & Payables', report.liabilities.totalLoansAndPayables],
          ['TOTAL LIABILITIES', '', '', report.liabilities.totalLiabilities],
          [],
          ['--- EQUITY (NET WORTH) ---', '', '', ''],
          ...report.equity.accounts.map((a) => ['Equity', a.code, a.name, a.balance]),
          ['Equity', 'P&L', 'Current Period Net Profit / (Loss)', report.equity.currentPeriodNetIncome],
          ['TOTAL EQUITY', '', '', report.equity.totalEquity],
          [],
          ['TOTAL LIABILITIES & EQUITY', '', '', report.proof.totalLiabilitiesAndEquity],
        ];

        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Balance Sheet');
        XLSX.writeFile(wb, `Treasury_Balance_Sheet_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } finally {
        setActionLoading(null);
      }
    }, 300);
  };

  const ui = {
    card: isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm',
    cardSoft: isDarkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200',
    title: isDarkMode ? 'text-white' : 'text-slate-900',
    subText: isDarkMode ? 'text-slate-400' : 'text-slate-500',
    border: isDarkMode ? 'border-slate-800' : 'border-slate-200',
    btnSecondary: isDarkMode
      ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700',
  };

  if (loading && !report) {
    return (
      <LoadingScreen
        message="Compiling Balance Sheet..."
        submessage="Aggregating Assets, Liabilities, and Equity from live General Ledger..."
      />
    );
  }

  const filterList = (list = []) =>
    hideZero ? list.filter((item) => Math.abs(item.balance) >= 0.01) : list;

  const renderGroup = (title, Icon, colorClass, items, subtotal) => {
    const visible = filterList(items);
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon size={14} className={colorClass} />
            <h4 className="text-[11px] font-black uppercase tracking-widest opacity-80">{title}</h4>
          </div>
          <span className="font-mono text-xs font-bold">{formatNaira(subtotal, balancesHidden)}</span>
        </div>

        <div className={`rounded-xl border divide-y ${ui.border} ${isDarkMode ? 'divide-slate-800/70 bg-slate-950/40' : 'divide-slate-100 bg-slate-50/60'}`}>
          {visible.length === 0 ? (
            <div className={`px-3.5 py-2.5 text-[11px] italic ${ui.subText}`}>No non-zero accounts</div>
          ) : (
            visible.map((acc) => (
              <div key={acc.id || acc.code} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[10px] font-semibold text-slate-400 shrink-0">{acc.code}</span>
                  <span className="font-medium truncate">{acc.name}</span>
                </div>
                <span className="font-mono font-bold shrink-0">{formatNaira(acc.balance, balancesHidden)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen message={actionLoading.message} submessage={actionLoading.submessage} />
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            <Scale size={13} />
            <span>Financial Statement • IAS 1 / GAAP</span>
          </div>
          <h1 className={`text-2xl font-black tracking-tight mt-1 ${ui.title}`}>
            Balance Sheet
          </h1>
          <p className={`text-xs mt-1 ${ui.subText}`}>
            Statement of Financial Position as of{' '}
            <strong className={ui.title}>
              {report?.asOf
                ? new Date(report.asOf).toLocaleDateString('en-NG', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'Today'}
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setHideZero((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
              hideZero ? 'bg-blue-600 border-blue-600 text-white' : ui.btnSecondary
            }`}
          >
            <EyeOff size={13} />
            <span>{hideZero ? 'Hiding Zero' : 'Showing All'}</span>
          </button>

          <button
            onClick={() => fetchBalanceSheet(true)}
            className={`p-2 rounded-xl border ${ui.btnSecondary}`}
            title="Refresh Balance Sheet"
          >
            <RefreshCw size={15} />
          </button>

          <button
            onClick={exportExcel}
            disabled={!report}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider disabled:opacity-40 transition-all ${ui.btnSecondary}`}
          >
            <FileSpreadsheet size={14} />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-bold">
          {error}
        </div>
      ) : report ? (
        <>
          {/* Accounting Equation Proof Banner (Crisp Light & Dark Institutional Card) */}
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              report.proof.isBalanced
                ? ui.card
                : isDarkMode
                ? 'bg-rose-950/30 border-rose-500/30'
                : 'bg-rose-50 border-rose-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  report.proof.isBalanced
                    ? isDarkMode
                      ? 'bg-slate-950 border-slate-800 text-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-emerald-600'
                    : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                }`}
              >
                {report.proof.isBalanced ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              </div>
              <div>
                <p className={`text-xs font-bold uppercase tracking-wider ${report.proof.isBalanced ? ui.title : 'text-rose-500'}`}>
                  {report.proof.isBalanced
                    ? 'Accounting Equation Balanced (Assets = Liabilities + Equity)'
                    : `Balance Sheet Discrepancy: ${formatNaira(report.proof.variance, balancesHidden)}`}
                </p>
                <p className={`text-[11px] font-mono mt-0.5 ${ui.subText}`}>
                  Assets ({formatNaira(report.proof.totalAssets, balancesHidden)}) = Liabilities (
                  {formatNaira(report.proof.totalLiabilities, balancesHidden)}) + Equity (
                  {formatNaira(report.proof.totalEquity, balancesHidden)})
                </p>
              </div>
            </div>
            <span
              className={`font-mono text-xs font-semibold px-3 py-1.5 rounded-xl border self-start sm:self-auto ${
                isDarkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-300'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              Debt / Assets: {report.proof.debtToAssetRatio}
            </span>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Total Assets</p>
              <p className={`text-2xl font-bold font-mono mt-1 ${ui.title}`}>
                {formatNaira(report.assets.totalAssets, balancesHidden)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>
                Cash: {formatNaira(report.assets.totalCashAndBanks, balancesHidden)}
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Total Liabilities</p>
              <p className={`text-2xl font-bold font-mono mt-1 ${ui.title}`}>
                {formatNaira(report.liabilities.totalLiabilities, balancesHidden)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>
                Vendors + Loans owed
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Net Worth (Equity)</p>
              <p className={`text-2xl font-bold font-mono mt-1 ${report.equity.totalEquity >= 0 ? ui.title : 'text-rose-500'}`}>
                {formatNaira(report.equity.totalEquity, balancesHidden)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>
                Includes {formatNaira(report.equity.currentPeriodNetIncome, balancesHidden)} open P&amp;L
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Cash / Debt Coverage</p>
              <p className={`text-2xl font-bold font-mono mt-1 ${ui.title}`}>
                {report.proof.liquidityCoverage ? `${report.proof.liquidityCoverage}x` : 'Debt-Free'}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>
                Liquid bank cash vs. total debt
              </p>
            </div>
          </div>

          {/* 2-Column Formal Balance Sheet */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* LEFT COLUMN: ASSETS */}
            <div className={`rounded-2xl border overflow-hidden ${ui.card}`}>
              <div className={`px-6 py-4 border-b flex items-center justify-between ${ui.border}`}>
                <div>
                  <h2 className={`text-sm font-bold uppercase tracking-wider ${ui.title}`}>Assets</h2>
                  <p className={`text-[11px] ${ui.subText}`}>Resources owned &amp; receivables</p>
                </div>
                <span className={`font-mono text-base font-bold ${ui.title}`}>
                  {formatNaira(report.assets.totalAssets, balancesHidden)}
                </span>
              </div>

              <div className="p-6 space-y-6">
                {renderGroup(
                  'Current Assets — Cash & Banks',
                  Landmark,
                  'text-slate-400',
                  report.assets.cashAndBanks,
                  report.assets.totalCashAndBanks
                )}

                {renderGroup(
                  'Current Assets — Customers / Receivables',
                  Users,
                  'text-slate-400',
                  report.assets.receivables,
                  report.assets.totalReceivables
                )}

                {renderGroup(
                  'Non-Current Assets — Investments & Fixed',
                  Briefcase,
                  'text-slate-400',
                  report.assets.investmentsAndFixed,
                  report.assets.totalInvestmentsAndFixed
                )}
              </div>

              <div className={`px-6 py-4 border-t flex items-center justify-between font-bold ${
                isDarkMode ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
              }`}>
                <span className="text-xs uppercase tracking-widest text-slate-500">Total Assets</span>
                <span className={`font-mono text-base ${ui.title}`}>
                  {formatNaira(report.assets.totalAssets, balancesHidden)}
                </span>
              </div>
            </div>

            {/* RIGHT COLUMN: LIABILITIES & EQUITY */}
            <div className={`rounded-2xl border overflow-hidden ${ui.card}`}>
              <div className={`px-6 py-4 border-b flex items-center justify-between ${ui.border}`}>
                <div>
                  <h2 className={`text-sm font-bold uppercase tracking-wider ${ui.title}`}>
                    Liabilities &amp; Equity
                  </h2>
                  <p className={`text-[11px] ${ui.subText}`}>Obligations owed &amp; owner net worth</p>
                </div>
                <span className={`font-mono text-base font-bold ${ui.title}`}>
                  {formatNaira(report.proof.totalLiabilitiesAndEquity, balancesHidden)}
                </span>
              </div>

              <div className="p-6 space-y-6">
                {renderGroup(
                  'Current Liabilities — Trade Vendors',
                  Truck,
                  'text-slate-400',
                  report.liabilities.tradeVendors,
                  report.liabilities.totalTradeVendors
                )}

                {renderGroup(
                  'Loans & Personal Obligations',
                  ShieldAlert,
                  'text-slate-400',
                  report.liabilities.loansAndPayables,
                  report.liabilities.totalLoansAndPayables
                )}

                {/* Total Liabilities Strip */}
                <div className={`px-4 py-3 rounded-xl border flex items-center justify-between text-xs font-bold ${ui.cardSoft}`}>
                  <span className={`uppercase tracking-wider ${ui.subText}`}>Total Liabilities</span>
                  <span className={`font-mono text-sm ${ui.title}`}>
                    {formatNaira(report.liabilities.totalLiabilities, balancesHidden)}
                  </span>
                </div>

                {/* Equity Section */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TrendingUp size={14} className="text-slate-400" />
                      <h4 className="text-[11px] font-bold uppercase tracking-widest opacity-80">
                        Owner&apos;s Equity (Net Worth)
                      </h4>
                    </div>
                    <span className={`font-mono text-xs font-bold ${ui.title}`}>
                      {formatNaira(report.equity.totalEquity, balancesHidden)}
                    </span>
                  </div>

                  <div className={`rounded-xl border divide-y ${ui.border} ${isDarkMode ? 'divide-slate-800/70 bg-slate-950/40' : 'divide-slate-100 bg-slate-50/60'}`}>
                    {report.equity.accounts.map((acc) => (
                      <div key={acc.id || acc.code} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] font-semibold text-slate-400 shrink-0">{acc.code}</span>
                          <span className="font-medium truncate">{acc.name}</span>
                        </div>
                        <span className="font-mono font-semibold shrink-0">
                          {formatNaira(acc.balance, balancesHidden)}
                        </span>
                      </div>
                    ))}

                    {/* Current Period Unclosed Net Income from P&L */}
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] font-semibold text-slate-400 shrink-0">P&amp;L</span>
                        <span className="font-semibold truncate">
                          Current Period Net {report.equity.currentPeriodNetIncome >= 0 ? 'Profit' : 'Loss'}
                        </span>
                      </div>
                      <span
                        className={`font-mono font-semibold shrink-0 ${
                          report.equity.currentPeriodNetIncome >= 0 ? 'text-emerald-600' : 'text-rose-500'
                        }`}
                      >
                        {formatNaira(report.equity.currentPeriodNetIncome, balancesHidden)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`px-6 py-4 border-t flex items-center justify-between font-bold ${
                isDarkMode ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
              }`}>
                <span className="text-xs uppercase tracking-widest text-slate-500">
                  Total Liabilities &amp; Equity
                </span>
                <span className={`font-mono text-base ${ui.title}`}>
                  {formatNaira(report.proof.totalLiabilitiesAndEquity, balancesHidden)}
                </span>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default BalanceSheet;
