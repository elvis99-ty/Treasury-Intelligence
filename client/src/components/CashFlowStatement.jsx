import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import {
  ArrowRightLeft,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  TrendingUp,
  Briefcase,
  Landmark,
  ChevronDown,
  ChevronRight,
  Info,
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

const formatNaira = (val, hidden = false, showPlus = false) => {
  if (hidden) return '••••••';
  const num = Number(val) || 0;
  const formatted = Math.abs(num).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (Math.abs(num) < 0.005) return '₦0.00';
  if (num < 0) return `-₦${formatted}`;
  return showPlus ? `+₦${formatted}` : `₦${formatted}`;
};

const CashFlowStatement = ({ isDarkMode = true, balancesHidden = false }) => {
  const now = new Date();
  const [scope, setScope] = useState('all'); // 'all' | 'year' | 'month'
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [expandedKey, setExpandedKey] = useState(null);
  const [error, setError] = useState('');

  const fetchCashFlow = async (isManual = false) => {
    if (isManual) {
      setActionLoading({
        message: 'Compiling Cash Flow Statement...',
        submessage: 'Analyzing Operating, Investing, and Financing bank movements...',
      });
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const params = new URLSearchParams({
        scope,
        year: String(selectedYear),
        month: String(selectedMonth),
      });
      const { data } = await API.get(`/reports/cash-flow?${params.toString()}`);
      setReport(data);
    } catch (err) {
      console.error('Cash Flow load failed:', err);
      setError(err.response?.data?.message || 'Failed to compile Cash Flow Statement.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchCashFlow();
  }, [scope, selectedYear, selectedMonth]);

  const exportExcel = () => {
    if (!report) return;
    setActionLoading({
      message: 'Exporting Cash Flow Statement to Excel...',
      submessage: 'Formatting Operating, Investing, Financing schedules and cash reconciliation...',
    });

    setTimeout(() => {
      try {
        const rows = [
          ['Treasury Intelligence — Statement of Cash Flows (IAS 7 Direct Method)'],
          [`Period: ${report.period.label}`],
          [],
          ['ACTIVITY SECTION', 'CODE', 'COUNTERPARTY / ACCOUNT', 'NET CASH FLOW (NGN)'],
          ['1. OPERATING ACTIVITIES', '', '', ''],
          ...report.sections.operating.items.map((i) => ['Operating', i.code, i.name, i.amount]),
          ['Net Cash from Operating Activities', '', '', report.sections.operating.net],
          [],
          ['2. INVESTING ACTIVITIES', '', '', ''],
          ...report.sections.investing.items.map((i) => ['Investing', i.code, i.name, i.amount]),
          ['Net Cash from Investing Activities', '', '', report.sections.investing.net],
          [],
          ['3. FINANCING ACTIVITIES', '', '', ''],
          ...report.sections.financing.items.map((i) => ['Financing', i.code, i.name, i.amount]),
          ['Net Cash from Financing Activities', '', '', report.sections.financing.net],
          [],
          ['CASH RECONCILIATION', '', '', ''],
          ['Opening Cash & Bank Balance', '', '', report.reconciliation.openingCash],
          ['Net Increase / (Decrease) in Cash', '', '', report.reconciliation.netCashChange],
          ['Closing Cash & Bank Balance', '', '', report.reconciliation.closingCash],
        ];

        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Cash Flow');
        XLSX.writeFile(wb, `Treasury_Cash_Flow_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
    input: isDarkMode
      ? 'bg-slate-950 border-slate-700 text-slate-100 outline-none focus:border-blue-500'
      : 'bg-white border-slate-300 text-slate-900 outline-none focus:border-blue-500',
    btnSecondary: isDarkMode
      ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700',
  };

  if (loading && !report) {
    return (
      <LoadingScreen
        message="Compiling Cash Flow Statement..."
        submessage="Reconciling Opening Cash, Operating, Investing, and Financing bank movements..."
      />
    );
  }

  const renderSection = (sectionKey, numberLabel, title, subtitle, Icon, accentColor, sectionData) => {
    const items = sectionData?.items || [];
    const net = sectionData?.net || 0;

    return (
      <div className={`rounded-2xl border overflow-hidden ${ui.card}`}>
        <div className={`px-6 py-4 border-b flex items-center justify-between gap-4 ${ui.border}`}>
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${accentColor}`}>
              <Icon size={17} />
            </div>
            <div>
              <h3 className={`text-sm font-black uppercase tracking-wider ${ui.title}`}>
                {numberLabel}. {title}
              </h3>
              <p className={`text-[11px] ${ui.subText}`}>{subtitle}</p>
            </div>
          </div>
          <span
            className={`font-mono text-base font-black ${
              net > 0.005 ? 'text-emerald-400' : net < -0.005 ? 'text-rose-400' : ui.subText
            }`}
          >
            {formatNaira(net, balancesHidden, true)}
          </span>
        </div>

        <div className="divide-y divide-slate-800/40">
          {items.length === 0 ? (
            <div className={`px-6 py-5 text-xs italic ${ui.subText}`}>
              No cash inflows or outflows recorded under {title.toLowerCase()} in this period.
            </div>
          ) : (
            items.map((item) => {
              const rowKey = `${sectionKey}-${item.code || item.name}`;
              const isOpen = expandedKey === rowKey;
              return (
                <div key={rowKey}>
                  <button
                    type="button"
                    onClick={() => setExpandedKey(isOpen ? null : rowKey)}
                    className={`w-full px-6 py-3.5 flex items-center justify-between gap-4 text-left text-xs transition-colors ${
                      isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isOpen ? (
                        <ChevronDown size={14} className="text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight size={14} className="opacity-50 shrink-0" />
                      )}
                      {item.code && (
                        <span className="font-mono text-[10px] font-semibold text-slate-400 shrink-0">
                          {item.code}
                        </span>
                      )}
                      <span className="font-semibold truncate">{item.name}</span>
                      <span className={`text-[10px] ${ui.subText} shrink-0`}>
                        ({item.transactions.length} {item.transactions.length === 1 ? 'entry' : 'entries'})
                      </span>
                    </div>

                    <span
                      className={`font-mono font-bold shrink-0 ${
                        item.amount > 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatNaira(item.amount, balancesHidden, true)}
                    </span>
                  </button>

                  {isOpen && (
                    <div
                      className={`px-10 py-3 border-t text-[11px] space-y-2 ${ui.border} ${
                        isDarkMode ? 'bg-slate-950/60' : 'bg-slate-50/80'
                      }`}
                    >
                      {item.transactions.map((tx, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-slate-500 shrink-0">
                              {new Date(tx.date).toLocaleDateString('en-NG', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                            <span className="font-mono font-semibold text-slate-400 shrink-0">{tx.batchId}</span>
                            <span className={`truncate ${ui.subText}`}>{tx.description}</span>
                          </div>
                          <span
                            className={`font-mono font-bold shrink-0 ${
                              tx.amount > 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatNaira(tx.amount, balancesHidden, true)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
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

      {/* Header & Period Scope Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            <ArrowRightLeft size={13} />
            <span>Financial Statement • IAS 7 Direct Method</span>
          </div>
          <h1 className={`text-2xl font-black tracking-tight mt-1 ${ui.title}`}>
            Cash Flow Statement
          </h1>
          <p className={`text-xs mt-1 ${ui.subText}`}>
            Real bank cash inflows &amp; outflows for <strong className={ui.title}>{report?.period?.label}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Scope Pills */}
          <div className={`p-1 rounded-xl border flex items-center gap-1 ${ui.card}`}>
            {[
              { id: 'all', label: 'All Time' },
              { id: 'year', label: 'Full Year' },
              { id: 'month', label: 'Monthly' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => setScope(s.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  scope === s.id ? 'bg-blue-600 text-white shadow-sm' : ui.subText
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {scope !== 'all' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className={`px-3 py-2 rounded-xl border text-xs font-bold ${ui.input}`}
            >
              {[2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={y}>
                  FY {y}
                </option>
              ))}
            </select>
          )}

          {scope === 'month' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className={`px-3 py-2 rounded-xl border text-xs font-bold ${ui.input}`}
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => fetchCashFlow(true)}
            className={`p-2 rounded-xl border ${ui.btnSecondary}`}
            title="Refresh Cash Flow"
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
        <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-bold">
          {error}
        </div>
      ) : report ? (
        <>
          {/* Reconciliation Banner */}
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${ui.card}`}>
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  isDarkMode
                    ? 'bg-slate-950 border-slate-800 text-emerald-500'
                    : 'bg-slate-50 border-slate-200 text-emerald-600'
                }`}
              >
                <CheckCircle2 size={18} />
              </div>
              <div>
                <p className={`text-xs font-bold uppercase tracking-wider ${ui.title}`}>
                  Cash Flow Reconciled to Bank Ledger
                </p>
                <p className={`text-[11px] font-mono mt-0.5 ${ui.subText}`}>
                  Opening Cash ({formatNaira(report.reconciliation.openingCash, balancesHidden)}) + Net Cash Movement (
                  {formatNaira(report.reconciliation.netCashChange, balancesHidden, true)}) = Closing Cash (
                  {formatNaira(report.reconciliation.closingCash, balancesHidden)})
                </p>
              </div>
            </div>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Operating Cash</p>
              <p
                className={`text-xl font-bold font-mono mt-1 ${
                  report.reconciliation.netOperating >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {formatNaira(report.reconciliation.netOperating, balancesHidden, true)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>Income, Expenses, Vendors, Customers</p>
            </div>

            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Investing Cash</p>
              <p
                className={`text-xl font-bold font-mono mt-1 ${
                  report.reconciliation.netInvesting >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {formatNaira(report.reconciliation.netInvesting, balancesHidden, true)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>Investments &amp; Fixed Assets (13xxxx)</p>
            </div>

            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Financing Cash</p>
              <p
                className={`text-xl font-bold font-mono mt-1 ${
                  report.reconciliation.netFinancing >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {formatNaira(report.reconciliation.netFinancing, balancesHidden, true)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>Loans Borrowed &amp; Repaid (23xxxx)</p>
            </div>

            <div className={`p-5 rounded-2xl border ${ui.card}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Closing Bank Cash</p>
              <p className={`text-xl font-bold font-mono mt-1 ${ui.title}`}>
                {formatNaira(report.reconciliation.closingCash, balancesHidden)}
              </p>
              <p className={`text-[10px] mt-1 ${ui.subText}`}>
                Net Change: {formatNaira(report.reconciliation.netCashChange, balancesHidden, true)}
              </p>
            </div>
          </div>

          {/* 3 Standard IAS 7 Cash Flow Sections */}
          <div className="space-y-4">
            {renderSection(
              'operating',
              '1',
              'Operating Activities',
              'Cash received from income & customers; cash paid for expenses & trade vendors',
              TrendingUp,
              isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600',
              report.sections.operating
            )}

            {renderSection(
              'investing',
              '2',
              'Investing Activities',
              'Cash invested in or returned from investments and fixed assets (13xxxx)',
              Briefcase,
              isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600',
              report.sections.investing
            )}

            {renderSection(
              'financing',
              '3',
              'Financing Activities',
              'Personal loans borrowed, loan repayments (23xxxx), and owner equity injections',
              Landmark,
              isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600',
              report.sections.financing
            )}
          </div>

          {/* Formal Cash Reconciliation Summary Box */}
          <div className={`rounded-2xl border overflow-hidden ${ui.card}`}>
            <div className={`px-6 py-4 border-b ${ui.border}`}>
              <h3 className={`text-xs font-black uppercase tracking-widest ${ui.title}`}>
                Cash &amp; Bank Reconciliation Summary
              </h3>
            </div>
            <div className="p-6 space-y-3 text-xs font-mono">
              <div className="flex justify-between">
                <span className={`font-sans ${ui.subText}`}>Opening Cash &amp; Bank Balance</span>
                <span className="font-bold">{formatNaira(report.reconciliation.openingCash, balancesHidden)}</span>
              </div>
              <div className="flex justify-between">
                <span className={`font-sans ${ui.subText}`}>Net Cash from Operating Activities</span>
                <span className="font-bold">
                  {formatNaira(report.reconciliation.netOperating, balancesHidden, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className={`font-sans ${ui.subText}`}>Net Cash from Investing Activities</span>
                <span className="font-bold">
                  {formatNaira(report.reconciliation.netInvesting, balancesHidden, true)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className={`font-sans ${ui.subText}`}>Net Cash from Financing Activities</span>
                <span className="font-bold">
                  {formatNaira(report.reconciliation.netFinancing, balancesHidden, true)}
                </span>
              </div>
              <div className={`pt-3 border-t flex justify-between text-sm font-black ${ui.border}`}>
                <span className="font-sans uppercase tracking-wider text-emerald-400">
                  Closing Cash &amp; Bank Balance
                </span>
                <span className="text-emerald-400">
                  {formatNaira(report.reconciliation.closingCash, balancesHidden)}
                </span>
              </div>
            </div>
          </div>

          {/* Internal Transfers Footnote */}
          {report.internalTransfers.count > 0 && (
            <div className={`p-4 rounded-xl border flex items-center gap-3 text-xs ${ui.cardSoft} ${ui.subText}`}>
              <Info size={16} className="text-slate-400 shrink-0" />
              <span>
                <strong className={ui.title}>{report.internalTransfers.count}</strong> internal bank-to-bank transfer(s) totaling{' '}
                <strong className="font-mono">{formatNaira(report.internalTransfers.volume, balancesHidden)}</strong>{' '}
                occurred during this period and are properly excluded from net cash flow (cash moved between your own banks has ₦0 net cash effect).
              </span>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};

export default CashFlowStatement;
