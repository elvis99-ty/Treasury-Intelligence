import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import {
  TrendingUp,
  TrendingDown,
  FileSpreadsheet,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  BarChart3,
} from 'lucide-react';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const formatNaira = (val, hidden = false, showSign = false) => {
  if (hidden) return '₦ ••••••';
  const num = Number(val) || 0;
  const formatted = Math.abs(num).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (Math.abs(num) < 0.005) return '₦0.00';
  if (num < 0) return `-₦${formatted}`;
  return showSign ? `+₦${formatted}` : `₦${formatted}`;
};

const ProfitLossReport = ({ isDarkMode = true, balancesHidden = false }) => {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const [scope, setScope] = useState('monthly'); // 'monthly' | 'ytd'
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState('');

  const fetchReport = async (isManual = false, overrides = {}) => {
    const nextScope = overrides.scope ?? scope;
    const nextMonth = overrides.month ?? selectedMonth;
    const nextYear = overrides.year ?? selectedYear;

    setLoading(true);
    if (isManual) {
      setActionLoading({
        message: 'Compiling Profit & Loss Statement...',
        submessage: 'Aggregating revenue streams, operating expenses, and period comparisons...',
      });
    }
    setError('');
    try {
      const { data } = await API.get('/reports/profit-loss', {
        params: { scope: nextScope, month: nextMonth, year: nextYear },
      });
      setReport(data);
    } catch (err) {
      console.error('Failed to load P&L statement:', err);
      setError('Could not retrieve Profit & Loss statement.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [scope, selectedMonth, selectedYear]);

  const handleScopeChange = (nextScope) => {
    if (nextScope === scope) return;
    setActionLoading({
      message: nextScope === 'ytd' ? `Compiling FY ${selectedYear} Year-to-Date P&L...` : 'Switching to Monthly P&L View...',
      submessage: 'Recalculating cumulative income, expenses, and prior-period comparisons...',
    });
    setScope(nextScope);
  };

  const handleMonthChange = (val, forceScope = null) => {
    const num = Number(val);
    const scopeChanging = Boolean(forceScope && forceScope !== scope);
    if (num === selectedMonth && !scopeChanging) {
      return;
    }
    const monthName = MONTHS.find((m) => m.value === num)?.label || num;
    setActionLoading({
      message: `Loading Statement for ${monthName} ${selectedYear}...`,
      submessage: 'Re-aggregating posted general ledger vouchers...',
    });
    if (scopeChanging) {
      setScope(forceScope);
    }
    setSelectedMonth(num);
  };

  const handleYearChange = (val) => {
    const num = Number(val);
    if (num === selectedYear) return;
    setActionLoading({
      message: `Loading Financial Statement for FY ${num}...`,
      submessage: 'Querying annual ledger movements and 12-month trend...',
    });
    setSelectedYear(num);
  };

  const exportExcel = () => {
    if (!report) return;

    setActionLoading({
      message: 'Exporting Profit & Loss Statement to Excel...',
      submessage: 'Formatting income schedule, operating expenses, and 12-month trend...',
    });

    setTimeout(() => {
      try {
        const periodLabel = report.period?.label || `${selectedMonth}_${selectedYear}`;
        const sheetRows = [
          ['Treasury Intelligence - Statement of Profit or Loss (P&L)'],
          [`Period: ${periodLabel}`],
          [`Compared Against: ${report.comparison?.label || 'N/A'}`],
          [],
          ['REVENUE & INCOME'],
          ['Account Code', 'Account Name', 'Amount (NGN)'],
        ];

        report.revenueBreakdown.forEach((r) => {
          sheetRows.push([r.code, r.name, r.total]);
        });
        sheetRows.push(['TOTAL REVENUE', '', report.summary.totalRevenue]);
        sheetRows.push([]);

        sheetRows.push(['EXPENSES & OPERATING OUTFLOWS']);
        sheetRows.push(['Account Code', 'Account Name', 'Amount (NGN)']);
        report.expenseBreakdown.forEach((e) => {
          sheetRows.push([e.code, e.name, e.total]);
        });
        sheetRows.push(['TOTAL EXPENSES', '', report.summary.totalExpense]);
        sheetRows.push([]);

        sheetRows.push(['NET SUMMARY']);
        sheetRows.push(['Net Profit / (Loss)', '', report.summary.netProfitOrLoss]);
        sheetRows.push(['Net Profit Margin', '', report.summary.margin]);

        const ws = XLSX.utils.aoa_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'P&L Statement');

        // Second tab: 12-Month Trend
        if (report.monthlyTrend?.length) {
          const trendRows = [
            [`FY ${selectedYear} — Monthly Profit & Loss Trend`],
            [],
            ['Month', 'Revenue (NGN)', 'Expenses (NGN)', 'Net Profit / (Loss) (NGN)'],
            ...report.monthlyTrend.map((m) => [m.label, m.revenue, m.expense, m.net]),
          ];
          const wsTrend = XLSX.utils.aoa_to_sheet(trendRows);
          XLSX.utils.book_append_sheet(wb, wsTrend, '12-Month Trend');
        }

        const safeFileLabel = periodLabel.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
        XLSX.writeFile(wb, `Profit_and_Loss_${safeFileLabel}.xlsx`);
      } catch (err) {
        console.error('Export error:', err);
      } finally {
        setActionLoading(null);
      }
    }, 350);
  };

  const theme = {
    card: isDarkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-sm',
    header: isDarkMode ? 'text-white' : 'text-slate-900',
    subText: isDarkMode ? 'text-slate-400' : 'text-slate-500',
    border: isDarkMode ? 'border-slate-800' : 'border-slate-200',
    hoverRow: isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50',
    btnSecondary: isDarkMode
      ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-200'
      : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700',
    select: isDarkMode
      ? 'bg-slate-900 border-slate-800 text-slate-200'
      : 'bg-white border-slate-200 text-slate-900',
  };

  if (loading && !report) {
    return (
      <LoadingScreen
        message="Compiling Profit & Loss Statement..."
        submessage="Aggregating revenue streams, operating expenses, and annual trend..."
      />
    );
  }

  const trend = report?.monthlyTrend || [];
  const maxTrendVal = Math.max(
    1,
    ...trend.map((m) => Math.max(Math.abs(m.revenue || 0), Math.abs(m.expense || 0)))
  );
  const comparison = report?.comparison;
  const activeExpenses = (report?.expenseBreakdown || []).filter((e) => e.total > 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-8">
      {actionLoading && (
        <LoadingScreen
          message={actionLoading.message}
          submessage={actionLoading.submessage}
        />
      )}

      {/* Top Control Bar */}
      <div className={`flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b ${theme.border}`}>
        <div>
          <h2 className={`text-2xl font-bold tracking-tight ${theme.header}`}>
            Statement of Profit or Loss (P&amp;L)
          </h2>
          <p className={`text-xs ${theme.subText} mt-1`}>
            {report?.period?.label || 'Income Statement'} · {report?.summary?.vouchersPosted || 0} posted voucher(s) included
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Monthly vs YTD Segmented Toggle */}
          <div
            className={`inline-flex p-1 rounded-xl border ${
              isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => handleScopeChange('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                scope === 'monthly'
                  ? 'bg-blue-600 text-white'
                  : isDarkMode
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange('ytd')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                scope === 'ytd'
                  ? 'bg-blue-600 text-white'
                  : isDarkMode
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Year-to-Date (YTD)
            </button>
          </div>

          {/* Month Selector (Through-Month in YTD mode) */}
          <select
            value={selectedMonth}
            onChange={(e) => handleMonthChange(e.target.value)}
            title={scope === 'ytd' ? 'YTD through month' : 'Select month'}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border outline-none ${theme.select}`}
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {scope === 'ytd' ? `Jan – ${m.label}` : m.label}
              </option>
            ))}
          </select>

          {/* Year Selector */}
          <select
            value={selectedYear}
            onChange={(e) => handleYearChange(e.target.value)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border outline-none ${theme.select}`}
          >
            {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((yr) => (
              <option key={yr} value={yr}>
                FY {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fetchReport(true)}
            title="Refresh P&L"
            className={`p-2 rounded-xl border transition-all ${theme.btnSecondary}`}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-blue-500' : ''} />
          </button>

          <button
            type="button"
            onClick={exportExcel}
            disabled={!report}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold tracking-wider uppercase transition-all disabled:opacity-50 ${theme.btnSecondary}`}
          >
            <FileSpreadsheet size={14} /> Export .xlsx
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-6 text-center text-rose-400 border border-rose-500/20 bg-rose-500/5 rounded-2xl text-sm">
          {error}
        </div>
      ) : report ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* 1. Total Revenue Card */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Total Revenue ({scope === 'ytd' ? 'YTD' : 'Month'})
                </span>
                <div
                  className={`p-2 rounded-lg border ${
                    isDarkMode
                      ? 'bg-slate-800/70 border-slate-700/60 text-slate-300'
                      : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <TrendingUp size={16} />
                </div>
              </div>
              <p className={`text-2xl font-bold font-mono tracking-tight ${theme.header}`}>
                {formatNaira(report.summary.totalRevenue, balancesHidden)}
              </p>
              <div className={`text-[11px] ${theme.subText} mt-2 flex items-center justify-between gap-2`}>
                <span className="flex items-center gap-1">
                  <ArrowUpRight size={13} className="text-emerald-500" />
                  {report.revenueBreakdown.length} active stream(s)
                </span>
                {comparison && (
                  <span
                    className={`font-mono font-semibold ${
                      comparison.revenueChangePct === null
                        ? theme.subText
                        : comparison.revenueChangePct >= 0
                        ? 'text-emerald-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {comparison.revenueChangePct === null
                      ? `vs. ${comparison.label}: —`
                      : `${comparison.revenueChangePct >= 0 ? '+' : ''}${comparison.revenueChangePct}% vs. ${comparison.label}`}
                  </span>
                )}
              </div>
            </div>

            {/* 2. Total Expenses Card */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Total Expenses ({scope === 'ytd' ? 'YTD' : 'Month'})
                </span>
                <div
                  className={`p-2 rounded-lg border ${
                    isDarkMode
                      ? 'bg-slate-800/70 border-slate-700/60 text-slate-300'
                      : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <TrendingDown size={16} />
                </div>
              </div>
              <p className={`text-2xl font-bold font-mono tracking-tight ${theme.header}`}>
                {formatNaira(report.summary.totalExpense, balancesHidden)}
              </p>
              <div className={`text-[11px] ${theme.subText} mt-2 flex items-center justify-between gap-2`}>
                <span className="flex items-center gap-1">
                  <ArrowDownRight size={13} className="text-rose-500" />
                  {activeExpenses.length} active category(ies)
                </span>
                {comparison && (
                  <span
                    className={`font-mono font-semibold ${
                      comparison.expenseChangePct === null
                        ? theme.subText
                        : comparison.expenseChangePct <= 0
                        ? 'text-emerald-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {comparison.expenseChangePct === null
                      ? `vs. ${comparison.label}: —`
                      : `${comparison.expenseChangePct >= 0 ? '+' : ''}${comparison.expenseChangePct}% vs. ${comparison.label}`}
                  </span>
                )}
              </div>
            </div>

            {/* 3. Net Result (Profit or Loss) */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {report.summary.isProfitable
                    ? `Net ${scope === 'ytd' ? 'YTD' : 'Monthly'} Profit`
                    : `Net ${scope === 'ytd' ? 'YTD' : 'Monthly'} Loss`}
                </span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                    report.summary.isProfitable
                      ? 'bg-emerald-500/10 text-emerald-500'
                      : 'bg-rose-500/10 text-rose-500'
                  }`}
                >
                  Margin {report.summary.margin}
                </span>
              </div>
              <p
                className={`text-2xl font-bold font-mono tracking-tight ${
                  report.summary.isProfitable ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {formatNaira(report.summary.netProfitOrLoss, balancesHidden, true)}
              </p>
              <div className={`text-[11px] ${theme.subText} mt-2 flex items-center justify-between gap-2`}>
                <span>{report.summary.isProfitable ? 'Surplus retained' : 'Expenses exceeded revenue'}</span>
                {comparison && (
                  <span className="font-mono font-semibold">
                    {formatNaira(comparison.netDelta, balancesHidden, true)} vs. {comparison.label}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 12-Month P&L Trend (Jan–Dec) */}
          <div className={`p-6 rounded-2xl border ${theme.card}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div className="flex items-center gap-2">
                <BarChart3 size={16} className="text-slate-400" />
                <div>
                  <h3 className={`text-xs font-bold uppercase tracking-wider ${theme.header}`}>
                    FY {selectedYear} Monthly Revenue vs. Expense Trend
                  </h3>
                  <p className={`text-[11px] ${theme.subText}`}>
                    Click any month to jump directly to its Profit &amp; Loss statement
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 text-[11px]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
                  <span className={theme.subText}>Revenue</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-sm ${isDarkMode ? 'bg-slate-600' : 'bg-slate-400'}`} />
                  <span className={theme.subText}>Expenses</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end pt-2">
              {trend.map((m) => {
                const revH = m.revenue > 0 ? Math.max(8, Math.round((m.revenue / maxTrendVal) * 100)) : 3;
                const expH = m.expense > 0 ? Math.max(8, Math.round((m.expense / maxTrendVal) * 100)) : 3;
                const isSelected =
                  scope === 'monthly' ? m.month === selectedMonth : m.month <= selectedMonth;

                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => handleMonthChange(m.month, 'monthly')}
                    title={
                      balancesHidden
                        ? `${m.label} ${selectedYear}`
                        : `${m.label} ${selectedYear}\nRevenue: ${formatNaira(m.revenue)}\nExpenses: ${formatNaira(m.expense)}\nNet: ${formatNaira(m.net, false, true)}`
                    }
                    className={`flex flex-col items-center justify-end rounded-xl p-2 transition-all border ${
                      isSelected
                        ? isDarkMode
                          ? 'bg-slate-800/70 border-slate-700'
                          : 'bg-slate-100 border-slate-300'
                        : 'border-transparent hover:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-end justify-center gap-1 w-full h-24 pb-1.5">
                      <div
                        style={{ height: `${revH}%` }}
                        className={`w-2.5 rounded-t transition-all ${
                          m.revenue > 0 ? 'bg-blue-600' : isDarkMode ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      />
                      <div
                        style={{ height: `${expH}%` }}
                        className={`w-2.5 rounded-t transition-all ${
                          m.expense > 0
                            ? isDarkMode
                              ? 'bg-slate-500'
                              : 'bg-slate-400'
                            : isDarkMode
                            ? 'bg-slate-800'
                            : 'bg-slate-200'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-mono font-semibold ${
                        isSelected ? 'text-blue-500' : theme.subText
                      }`}
                    >
                      {m.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Breakdown Section: Expenses & Revenues */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* EXPENSES BREAKDOWN */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-xs font-bold uppercase tracking-wider ${theme.header}`}>
                  Expense Breakdown by Category
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  TOTAL: {formatNaira(report.summary.totalExpense, balancesHidden)}
                </span>
              </div>

              {activeExpenses.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  No posted expenses recorded for {report.period?.label || 'this period'}.
                </div>
              ) : (
                <div className="space-y-4">
                  {activeExpenses.map((item) => {
                    const percentage =
                      report.summary.totalExpense > 0
                        ? ((item.total / report.summary.totalExpense) * 100).toFixed(1)
                        : 0;

                    return (
                      <div key={item.code} className="space-y-1.5">
                        <div className="flex justify-between text-xs font-semibold gap-2">
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`font-mono text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                                isDarkMode
                                  ? 'bg-slate-950 border-slate-800 text-slate-400'
                                  : 'bg-slate-100 border-slate-200 text-slate-600'
                              }`}
                            >
                              {item.code}
                            </span>
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className={`font-mono shrink-0 ${theme.header}`}>
                            {formatNaira(item.total, balancesHidden)}{' '}
                            <span className="text-[10px] text-slate-500 font-normal">({percentage}%)</span>
                          </span>
                        </div>
                        <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDarkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                          <div
                            className="bg-blue-600 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, Number(percentage))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* REVENUE BREAKDOWN */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-xs font-bold uppercase tracking-wider ${theme.header}`}>
                  Revenue &amp; Income Streams
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  TOTAL: {formatNaira(report.summary.totalRevenue, balancesHidden)}
                </span>
              </div>

              {report.revenueBreakdown.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  No posted revenue streams recorded for {report.period?.label || 'this period'}.
                </div>
              ) : (
                <div className="space-y-3">
                  {report.revenueBreakdown.map((item) => {
                    const share =
                      report.summary.totalRevenue > 0
                        ? ((item.total / report.summary.totalRevenue) * 100).toFixed(1)
                        : 0;
                    return (
                      <div
                        key={item.code}
                        className={`flex items-center justify-between p-3.5 rounded-xl border ${theme.border} ${theme.hoverRow} transition-all`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`font-mono text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-slate-400'
                                : 'bg-slate-100 border-slate-200 text-slate-600'
                            }`}
                          >
                            {item.code}
                          </span>
                          <div className="min-w-0">
                            <p className={`text-xs font-semibold truncate ${theme.header}`}>{item.name}</p>
                            <p className="text-[10px] text-slate-500">{share}% of total revenue</p>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-emerald-500 font-mono shrink-0">
                          {formatNaira(item.total, balancesHidden, true)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default ProfitLossReport;
