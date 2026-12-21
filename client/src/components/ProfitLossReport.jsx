import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import { 
  TrendingUp, TrendingDown, DollarSign, Calendar, FileSpreadsheet, 
  ArrowUpRight, ArrowDownRight, PieChart, ShieldCheck, RefreshCw 
} from 'lucide-react';

const ProfitLossReport = ({ isDarkMode = true }) => {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState('');

  const months = [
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

  const fetchReport = async (isManual = false) => {
    setLoading(true);
    if (isManual) {
      setActionLoading({
        message: 'Compiling Profit & Loss Statement...',
        submessage: 'Aggregating monthly revenue channels, calculating operational burn, and analyzing net margin...',
      });
    }
    setError('');
    try {
      const { data } = await API.get(`/reports/profit-loss?month=${selectedMonth}&year=${selectedYear}`);
      setReport(data);
    } catch (err) {
      console.error('Failed to load P&L statement:', err);
      setError('Could not retrieve monthly statement.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [selectedMonth, selectedYear]);

  const handleMonthChange = (e) => {
    const val = Number(e.target.value);
    const monthName = months.find((m) => m.value === val)?.label || val;
    setActionLoading({
      message: `Loading Statement for ${monthName} ${selectedYear}...`,
      submessage: 'Re-aggregating general ledger vouchers and computing monthly profit & loss metrics...',
    });
    setSelectedMonth(val);
  };

  const handleYearChange = (e) => {
    const val = Number(e.target.value);
    setActionLoading({
      message: `Loading Financial Statement for ${val}...`,
      submessage: 'Querying annual ledger movements and updating monthly comparative analytics...',
    });
    setSelectedYear(val);
  };

  const exportExcel = () => {
    if (!report) return;

    setActionLoading({
      message: 'Exporting Profit & Loss Statement to Excel...',
      submessage: 'Formatting revenue schedules, operational expenses, and margin analysis...',
    });

    setTimeout(() => {
      try {
        const monthLabel = months.find((m) => m.value === selectedMonth)?.label || selectedMonth;
        const sheetRows = [
          ['Treasury Intelligence - Monthly Statement of Profit or Loss'],
          [`Period: ${monthLabel} ${selectedYear}`],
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
        XLSX.writeFile(wb, `Profit_and_Loss_${monthLabel}_${selectedYear}.xlsx`);
      } catch (err) {
        console.error('Export error:', err);
      } finally {
        setActionLoading(null);
      }
    }, 500);
  };

  const theme = {
    card: isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm',
    header: isDarkMode ? 'text-white' : 'text-slate-900',
    subText: isDarkMode ? 'text-slate-400' : 'text-slate-500',
    border: isDarkMode ? 'border-slate-800' : 'border-slate-200',
    tableHeader: isDarkMode ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-50 text-slate-600',
    hoverRow: isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50',
  };

  if (loading && !report) {
    return (
      <LoadingScreen
        message="Compiling Profit & Loss Statement..."
        submessage="Aggregating monthly revenue channels, calculating operational burn, and analyzing net margin..."
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen
          message={actionLoading.message}
          submessage={actionLoading.submessage}
        />
      )}

      {/* Top Control Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/40">
        <div>
          <h2 className={`text-2xl font-black tracking-tight ${theme.header}`}>
            Monthly Statement of Profit or Loss (P&L)
          </h2>
          <p className={`text-xs ${theme.subText} mt-1`}>
            Track exact revenues, operational burn rate, and net capital surplus per fiscal period.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Month Selector */}
          <select
            value={selectedMonth}
            onChange={handleMonthChange}
            className={`px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
              isDarkMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          {/* Year Selector */}
          <select
            value={selectedYear}
            onChange={handleYearChange}
            className={`px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
              isDarkMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <button
            onClick={() => fetchReport(true)}
            title="Refresh"
            className={`p-2 rounded-xl border ${
              isDarkMode ? 'border-slate-800 hover:bg-slate-800 text-slate-400' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
            }`}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={exportExcel}
            disabled={!report}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold tracking-wider uppercase transition-all disabled:opacity-50 ${
              isDarkMode
                ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-200'
                : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
            }`}
          >
            <FileSpreadsheet size={14} /> Export to Excel
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-8 text-center text-red-400 border border-red-500/20 bg-red-500/5 rounded-2xl">
          {error}
        </div>
      ) : report ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* 1. Total Revenue Card */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Total Inflow (Revenue)
                </span>
                <div className={`p-2 rounded-lg border ${isDarkMode ? 'bg-slate-800/70 border-slate-700/60 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                  <TrendingUp size={16} />
                </div>
              </div>
              <p className={`text-3xl font-bold font-mono tracking-tight ${theme.header}`}>
                ₦{report.summary.totalRevenue.toLocaleString()}
              </p>
              <p className={`text-[11px] ${theme.subText} mt-2 flex items-center gap-1`}>
                <ArrowUpRight size={14} className="text-emerald-500" />
                {report.revenueBreakdown.length} active income channel(s)
              </p>
            </div>

            {/* 2. Total Expenses Card */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Total Outflow (Expenses)
                </span>
                <div className="p-2 rounded-lg bg-rose-500/10 text-rose-500">
                  <TrendingDown size={18} />
                </div>
              </div>
              <p className={`text-3xl font-black tracking-tight ${theme.header}`}>
                ₦{report.summary.totalExpense.toLocaleString()}
              </p>
              <p className={`text-[11px] ${theme.subText} mt-2 flex items-center gap-1`}>
                <ArrowDownRight size={14} className="text-rose-500" />
                {report.expenseBreakdown.filter(e => e.total > 0).length} expense category(ies) active
              </p>
            </div>

            {/* 3. Net Result (Profit or Loss) */}
            <div className={`p-6 rounded-2xl border ${
              report.summary.isProfitable 
                ? 'bg-emerald-950/20 border-emerald-500/30' 
                : 'bg-rose-950/20 border-rose-500/30'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[10px] font-black uppercase tracking-widest ${
                  report.summary.isProfitable ? 'text-emerald-400' : 'text-rose-400'
                }`}>
                  {report.summary.isProfitable ? 'Net Monthly Surplus (Profit)' : 'Net Monthly Deficit (Loss)'}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  report.summary.isProfitable ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                }`}>
                  Margin {report.summary.margin}
                </span>
              </div>
              <p className={`text-3xl font-black tracking-tight ${
                report.summary.isProfitable ? 'text-emerald-400' : 'text-rose-400'
              }`}>
                {report.summary.netProfitOrLoss < 0 ? '-' : '+'}₦{Math.abs(report.summary.netProfitOrLoss).toLocaleString()}
              </p>
              <p className={`text-[11px] ${theme.subText} mt-2`}>
                {report.summary.isProfitable 
                  ? '✨ Capital retained in personal treasury.' 
                  : '⚠️ Outflows exceeded total inflows for this period.'}
              </p>
            </div>
          </div>

          {/* Breakdown Section: Expenses & Incomes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* EXPENSES BREAKDOWN */}
            <div className={`p-6 rounded-2xl border ${theme.card}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-sm font-black uppercase tracking-wider ${theme.header}`}>
                  Expense Breakdown by Category
                </h3>
                <span className="text-[10px] font-mono text-slate-500">
                  TOTAL: ₦{report.summary.totalExpense.toLocaleString()}
                </span>
              </div>

              {report.expenseBreakdown.filter(e => e.total > 0).length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  No posted expenses recorded for this month.
                </div>
              ) : (
                <div className="space-y-4">
                  {report.expenseBreakdown
                    .filter((e) => e.total > 0)
                    .map((item) => {
                      const percentage = report.summary.totalExpense > 0
                        ? ((item.total / report.summary.totalExpense) * 100).toFixed(1)
                        : 0;

                      return (
                        <div key={item.code} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="flex items-center gap-2">
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                                {item.code}
                              </span>
                              {item.name}
                            </span>
                            <span className={theme.header}>
                              ₦{item.total.toLocaleString()} <span className="text-[10px] text-slate-500 font-normal">({percentage}%)</span>
                            </span>
                          </div>
                          <div className="w-full bg-slate-800/40 h-2 rounded-full overflow-hidden">
                            <div 
                              className="bg-rose-500 h-full rounded-full transition-all duration-500" 
                              style={{ width: `${percentage}%` }}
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
                <h3 className={`text-sm font-black uppercase tracking-wider ${theme.header}`}>
                  Revenue & Income Streams
                </h3>
                <span className="text-[10px] font-mono text-slate-500">
                  TOTAL: ₦{report.summary.totalRevenue.toLocaleString()}
                </span>
              </div>

              {report.revenueBreakdown.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  No posted revenue streams recorded for this month.
                </div>
              ) : (
                <div className="space-y-3">
                  {report.revenueBreakdown.map((item) => (
                    <div 
                      key={item.code}
                      className={`flex items-center justify-between p-3 rounded-xl border ${theme.border} ${theme.hoverRow} transition-all`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full bg-emerald-500" />
                        <div>
                          <p className={`text-xs font-bold ${theme.header}`}>{item.name}</p>
                          <p className="text-[10px] font-mono text-slate-500">{item.code}</p>
                        </div>
                      </div>
                      <span className="text-sm font-black text-emerald-400 font-mono">
                        +₦{item.total.toLocaleString()}
                      </span>
                    </div>
                  ))}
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
