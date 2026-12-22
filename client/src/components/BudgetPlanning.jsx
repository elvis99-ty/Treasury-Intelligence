import React, { useState, useEffect, useCallback } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import {
  Target,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Unlock,
  Copy,
  History,
  Save,
  RefreshCw,
  FileSpreadsheet,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Eye,
  Calendar,
} from 'lucide-react';
import LoadingScreen from './LoadingScreen';
import ConfirmDialog from './ConfirmDialog';

const MONTHS = [
  { num: 1, name: 'January' },
  { num: 2, name: 'February' },
  { num: 3, name: 'March' },
  { num: 4, name: 'April' },
  { num: 5, name: 'May' },
  { num: 6, name: 'June' },
  { num: 7, name: 'July' },
  { num: 8, name: 'August' },
  { num: 9, name: 'September' },
  { num: 10, name: 'October' },
  { num: 11, name: 'November' },
  { num: 12, name: 'December' },
];

const BudgetPlanning = ({ isDarkMode = true, balancesHidden = false, onBudgetChanged }) => {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [activeSubTab, setActiveSubTab] = useState('variance'); // 'variance' | 'planner' | 'ytd'

  const [data, setData] = useState(null);
  const [ytdData, setYtdData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // Editable draft state for Planner tab
  const [draftAmounts, setDraftAmounts] = useState({});
  const [draftExpectedIncome, setDraftExpectedIncome] = useState('');
  const [showOptionalIncome, setShowOptionalIncome] = useState(false);
  const [hideZeroUnbudgeted, setHideZeroUnbudgeted] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Confirmation modal
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    variant: 'primary',
    onConfirm: null,
  });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fmt = (val) => {
    if (balancesHidden) return '₦ ••••••';
    const num = Number(val) || 0;
    return `₦${num.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const fetchBudgetData = useCallback(async (yr, mo, silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const { data: res } = await API.get(`/budgets?year=${yr}&month=${mo}`);
      setData(res);

      // Hydrate editable planner inputs
      const map = {};
      (res.rows || []).forEach((r) => {
        map[r.accountCode] = r.budgetedAmount > 0 ? String(r.budgetedAmount) : '';
      });
      setDraftAmounts(map);
      setDraftExpectedIncome(
        res.budget?.expectedIncome > 0 ? String(res.budget.expectedIncome) : ''
      );
      if (res.budget?.expectedIncome > 0) setShowOptionalIncome(true);
      setHasUnsavedChanges(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load monthly budget data.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchYtdData = useCallback(async (yr) => {
    setActionLoading({
      message: `Compiling FY ${yr} YTD Budget Report...`,
      submessage: 'Aggregating all monthly budgets against posted General Ledger expenses...',
    });
    try {
      const { data: res } = await API.get(`/budgets/ytd?year=${yr}`);
      setYtdData(res);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load YTD budget report.', 'error');
    } finally {
      setActionLoading(null);
    }
  }, []);

  useEffect(() => {
    fetchBudgetData(selectedYear, selectedMonth);
  }, [selectedYear, selectedMonth, fetchBudgetData]);

  useEffect(() => {
    if (activeSubTab === 'ytd') {
      fetchYtdData(selectedYear);
    }
  }, [activeSubTab, selectedYear, fetchYtdData]);

  const jumpToNextMonthPlanner = () => {
    const nextMonth = selectedMonth === 12 ? 1 : selectedMonth + 1;
    const nextYear = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
    setSelectedYear(nextYear);
    setSelectedMonth(nextMonth);
    setActiveSubTab('planner');
  };

  const handleAmountChange = (code, raw) => {
    if (raw !== '' && !/^\d*\.?\d{0,2}$/.test(raw)) return;
    setDraftAmounts((prev) => ({ ...prev, [code]: raw }));
    setHasUnsavedChanges(true);
  };

  const handleSaveDraft = async () => {
    if (!data) return;
    setActionLoading({
      message: `Saving ${data.period.label} Budget...`,
      submessage: 'Storing monthly expense caps against your Chart of Accounts...',
    });
    try {
      const lines = (data.rows || []).map((r) => ({
        accountCode: r.accountCode,
        budgetedAmount: parseFloat(draftAmounts[r.accountCode]) || 0,
      }));
      const expectedIncome = parseFloat(draftExpectedIncome) || 0;

      const { data: res } = await API.put('/budgets', {
        fiscalYear: selectedYear,
        month: selectedMonth,
        expectedIncome,
        lines,
      });

      showToast(res.message || 'Monthly budget saved.');
      await fetchBudgetData(selectedYear, selectedMonth, true);
      if (onBudgetChanged) onBudgetChanged();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save monthly budget.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const executeToggleStatus = async (targetStatus) => {
    setConfirmState((s) => ({ ...s, open: false }));
    setActionLoading({
      message: targetStatus === 'Approved' ? 'Approving & Locking Plan...' : 'Unlocking Budget for Revision...',
      submessage: `Updating ${data?.period?.label} budget baseline...`,
    });
    try {
      // Auto-save unsaved draft numbers right before approving
      if (targetStatus === 'Approved' && hasUnsavedChanges && data) {
        const lines = (data.rows || []).map((r) => ({
          accountCode: r.accountCode,
          budgetedAmount: parseFloat(draftAmounts[r.accountCode]) || 0,
        }));
        await API.put('/budgets', {
          fiscalYear: selectedYear,
          month: selectedMonth,
          expectedIncome: parseFloat(draftExpectedIncome) || 0,
          lines,
        });
      }

      const { data: res } = await API.post('/budgets/status', {
        fiscalYear: selectedYear,
        month: selectedMonth,
        status: targetStatus,
      });

      showToast(res.message);
      await fetchBudgetData(selectedYear, selectedMonth, true);
      if (onBudgetChanged) onBudgetChanged();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update budget status.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const executeSeed = async (mode) => {
    setConfirmState((s) => ({ ...s, open: false }));
    setActionLoading({
      message:
        mode === 'previous_budget'
          ? `Copying ${data?.period?.prevLabel} Budget...`
          : `Seeding from ${data?.period?.prevLabel} Actuals...`,
      submessage: 'Populating expense categories for your review...',
    });
    try {
      const { data: res } = await API.post('/budgets/seed', {
        fiscalYear: selectedYear,
        month: selectedMonth,
        mode,
      });
      showToast(res.message);
      await fetchBudgetData(selectedYear, selectedMonth, true);
      if (onBudgetChanged) onBudgetChanged();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not pre-fill monthly budget.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const exportToExcel = () => {
    const isYtd = activeSubTab === 'ytd';
    const sourceRows = isYtd ? (ytdData?.rows || []) : (data?.rows || []);
    if (!sourceRows.length) return;

    const sheetRows = sourceRows.map((r) => ({
      'Account Code': r.accountCode,
      'Expense Account': r.accountName,
      'Approved Budget (₦)': r.budgetedAmount,
      'Actual Spent (₦)': r.actualAmount,
      'Variance (₦)': r.variance,
      'Excess Overspend (₦)': r.excessAmount,
      'Utilization (%)': r.percentUsed === null ? 'Unbudgeted' : `${r.percentUsed}%`,
      Status: r.status,
    }));

    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    const sheetTitle = isYtd ? `YTD_${selectedYear}` : `${MONTHS[selectedMonth - 1]?.name}_${selectedYear}`;
    XLSX.utils.book_append_sheet(wb, ws, sheetTitle.slice(0, 31));
    XLSX.writeFile(wb, `Treasury_Budget_Variance_${sheetTitle}.xlsx`);
    showToast('Budget variance report exported to Excel (.xlsx).');
  };

  if (loading && !data) {
    return (
      <LoadingScreen
        fullScreen={false}
        isDarkMode={isDarkMode}
        message="Loading Monthly Budget Engine..."
        submessage="Comparing your approved expense caps against posted General Ledger actuals..."
      />
    );
  }

  if (actionLoading) {
    return (
      <LoadingScreen
        fullScreen={false}
        isDarkMode={isDarkMode}
        message={actionLoading.message}
        submessage={actionLoading.submessage}
      />
    );
  }

  const isLocked = data?.budget?.status === 'Approved';
  const rows = data?.rows || [];
  const summary = data?.summary || {};
  const overBudgetItems = data?.insights?.overBudgetItems || [];
  const nearLimitItems = data?.insights?.nearLimitItems || [];

  // Live planner totals from user's editable inputs
  const livePlannedTotal = rows.reduce((s, r) => s + (parseFloat(draftAmounts[r.accountCode]) || 0), 0);
  const liveExpectedIncome = parseFloat(draftExpectedIncome) || 0;
  const livePlannedSavings = liveExpectedIncome > 0 ? liveExpectedIncome - livePlannedTotal : null;
  const livePlannedSavingsRate =
    liveExpectedIncome > 0 ? ((livePlannedSavings / liveExpectedIncome) * 100).toFixed(1) : null;

  const visibleVarianceRows = hideZeroUnbudgeted
    ? rows.filter((r) => r.budgetedAmount > 0 || r.actualAmount > 0)
    : rows;

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  const cardBg = isDarkMode
    ? 'bg-slate-900/70 border-slate-800'
    : 'bg-white border-slate-200 shadow-xs';
  const subtleBg = isDarkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200';
  const mutedText = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const primaryText = isDarkMode ? 'text-white' : 'text-slate-900';

  const statusBadge = (status) => {
    if (status === 'Over Budget') {
      return isDarkMode
        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
        : 'bg-rose-50 text-rose-700 border-rose-200';
    }
    if (status === 'Near Limit') {
      return isDarkMode
        ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
        : 'bg-amber-50 text-amber-700 border-amber-200';
    }
    if (status === 'On Track') {
      return isDarkMode
        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    return isDarkMode
      ? 'bg-slate-900 text-slate-400 border-slate-800'
      : 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-10">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl border shadow-xl text-xs font-semibold flex items-center gap-2.5 animate-in slide-in-from-bottom-3 ${
            toast.type === 'error'
              ? isDarkMode
                ? 'bg-slate-950 border-rose-500/40 text-rose-400'
                : 'bg-white border-rose-300 text-rose-700'
              : isDarkMode
              ? 'bg-slate-950 border-emerald-500/40 text-emerald-400'
              : 'bg-white border-emerald-300 text-emerald-700'
          }`}
        >
          {toast.type === 'error' ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* HEADER BAR */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            <Target size={13} />
            <span>FP&amp;A EXPENSE CONTROL</span>
            <span>·</span>
            <span className="px-1.5 py-0.5 rounded border border-blue-500/30 bg-blue-600/10 text-blue-500 font-mono">
              V2 PRO
            </span>
          </div>
          <h2 className={`text-2xl font-bold tracking-tight mt-1 ${primaryText}`}>
            Monthly Budget &amp; Overspend Insights
          </h2>
          <p className={`text-xs mt-1 ${mutedText}`}>
            Set monthly expense caps, track live excess overspending without blocking real postings, and trim next month&apos;s plan.
          </p>
        </div>

        {/* Period & Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {activeSubTab !== 'ytd' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${
                isDarkMode
                  ? 'bg-slate-900 border-slate-800 text-slate-200'
                  : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              {MONTHS.map((m) => (
                <option key={m.num} value={m.num}>
                  {m.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${
              isDarkMode
                ? 'bg-slate-900 border-slate-800 text-slate-200'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            {years.map((yr) => (
              <option key={yr} value={yr}>
                FY {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={jumpToNextMonthPlanner}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <Calendar size={13} />
            Plan Next Month
            <ArrowRight size={13} />
          </button>

          <button
            type="button"
            onClick={() =>
              activeSubTab === 'ytd'
                ? fetchYtdData(selectedYear)
                : fetchBudgetData(selectedYear, selectedMonth)
            }
            className={`p-2 rounded-xl border transition-all ${
              isDarkMode
                ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
            title="Refresh"
          >
            <RefreshCw size={15} />
          </button>

          <button
            type="button"
            onClick={exportToExcel}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all ${
              isDarkMode
                ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileSpreadsheet size={14} />
            EXCEL
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* SUB-NAVIGATION TABS */}
      <div className={`inline-flex p-1 rounded-2xl border ${cardBg}`}>
        {[
          { id: 'variance', label: `Budget vs. Actuals (${data?.period?.label || ''})` },
          { id: 'planner', label: `Plan / Edit Budget (${isLocked ? 'Locked' : 'Draft'})` },
          { id: 'ytd', label: `Year-to-Date (FY ${selectedYear})` },
        ].map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-blue-600 text-white'
                  : isDarkMode
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ================================================================== */}
      {/* TAB 1: LIVE BUDGET VS ACTUALS & OVERSPEND INSIGHTS                 */}
      {/* ================================================================== */}
      {activeSubTab === 'variance' && data && (
        <div className="space-y-5">
          {/* Top 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Approved Budget
              </p>
              <p className={`text-2xl font-bold font-mono mt-1.5 ${primaryText}`}>
                {fmt(summary.totalBudgeted)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                Status: <strong className={isLocked ? 'text-emerald-500' : 'text-amber-500'}>{data.budget.status}</strong>
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Actual Expenses Posted
              </p>
              <p className={`text-2xl font-bold font-mono mt-1.5 ${primaryText}`}>
                {fmt(summary.totalActual)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                {summary.totalBudgeted > 0
                  ? `${summary.overallPercentUsed}% of monthly expense cap`
                  : 'No expense caps set yet'}
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Excess Overspend
              </p>
              <p
                className={`text-2xl font-bold font-mono mt-1.5 ${
                  summary.totalExcessOverspend > 0 ? 'text-rose-500' : 'text-emerald-500'
                }`}
              >
                {summary.totalExcessOverspend > 0 ? `+${fmt(summary.totalExcessOverspend)}` : fmt(0)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                {summary.overBudgetCount > 0
                  ? `Across ${summary.overBudgetCount} exceeded categor${summary.overBudgetCount > 1 ? 'ies' : 'y'}`
                  : 'Zero categories exceeded'}
              </p>
            </div>

            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Net Budget Remaining
              </p>
              <p
                className={`text-2xl font-bold font-mono mt-1.5 ${
                  summary.totalRemaining >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {summary.totalRemaining >= 0
                  ? fmt(summary.totalRemaining)
                  : `-${fmt(Math.abs(summary.totalRemaining))}`}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                {summary.nearLimitCount > 0
                  ? `${summary.nearLimitCount} categor${summary.nearLimitCount > 1 ? 'ies' : 'y'} near limit (≥ 80%)`
                  : 'Overall budget headroom'}
              </p>
            </div>
          </div>

          {/* Empty Budget Callout */}
          {summary.totalBudgeted <= 0 && (
            <div className={`p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardBg}`}>
              <div>
                <h3 className={`text-sm font-bold ${primaryText}`}>
                  No expense budget configured for {data.period.label} yet
                </h3>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Set your monthly spending caps in seconds (or copy from {data.period.prevLabel}) so Treasury Intelligence can track overspending and highlight excess automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubTab('planner')}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
              >
                Set {data.period.label} Budget →
              </button>
            </div>
          )}

          {/* EXCESS OVERSPEND INSIGHTS CALLOUT */}
          {overBudgetItems.length > 0 && (
            <div
              className={`p-5 rounded-2xl border ${
                isDarkMode
                  ? 'bg-slate-900 border-rose-500/30'
                  : 'bg-white border-rose-200 shadow-xs'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/10">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isDarkMode ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50 text-rose-600'
                    }`}
                  >
                    <AlertTriangle size={18} />
                  </div>
                  <div>
                    <h3 className={`text-sm font-bold ${primaryText}`}>
                      Overspend Excess Detected — Areas to Cut Next Month
                    </h3>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      These categories exceeded your approved {data.period.label} cap. Review them before locking next month&apos;s plan.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={jumpToNextMonthPlanner}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0 self-start sm:self-auto"
                >
                  Cut in Next Month&apos;s Plan →
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                {overBudgetItems.map((item) => (
                  <div key={item.accountCode} className={`p-3.5 rounded-xl border ${subtleBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-bold ${primaryText}`}>
                        <span className="font-mono text-slate-500 mr-1.5">{item.accountCode}</span>
                        {item.accountName}
                      </span>
                      <span className="font-mono text-xs font-bold text-rose-500">
                        +{fmt(item.excessAmount)} excess
                      </span>
                    </div>
                    <p className={`text-[11px] mt-1 ${mutedText}`}>
                      Approved <strong className={primaryText}>{fmt(item.budgetedAmount)}</strong> · Spent{' '}
                      <strong className={primaryText}>{fmt(item.actualAmount)}</strong> ({item.percentUsed}% of budget)
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Near Limit Notice (only if nothing over budget yet) */}
          {overBudgetItems.length === 0 && nearLimitItems.length > 0 && (
            <div className={`p-4 rounded-2xl border flex items-center gap-3 ${cardBg}`}>
              <AlertTriangle size={16} className="text-amber-500 shrink-0" />
              <p className={`text-xs ${mutedText}`}>
                <strong className={primaryText}>{nearLimitItems.length} categor{nearLimitItems.length > 1 ? 'ies' : 'y'}</strong>{' '}
                reached 80%+ of monthly budget:{' '}
                {nearLimitItems.map((i) => `${i.accountName} (${i.percentUsed}%)`).join(', ')}.
              </p>
            </div>
          )}

          {/* LIVE BUDGET VS ACTUALS TABLE */}
          <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
            <div
              className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 ${
                isDarkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div>
                <h3 className={`text-xs font-bold uppercase tracking-wider ${primaryText}`}>
                  Expense Budget vs. Actuals — {data.period.label}
                </h3>
                <p className={`text-[11px] ${mutedText}`}>
                  Variance = Approved Budget − Actual Spent (Positive = Remaining · Negative = Over Budget)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHideZeroUnbudgeted((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${
                  isDarkMode
                    ? 'border-slate-800 bg-slate-900 text-slate-300'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {hideZeroUnbudgeted ? <Eye size={13} /> : <EyeOff size={13} />}
                {hideZeroUnbudgeted ? 'Showing Active Only' : 'Hide Zero Rows'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={`border-b text-[10px] font-bold uppercase tracking-wider text-slate-500 ${
                      isDarkMode ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <th className="px-5 py-3">Expense Account</th>
                    <th className="px-5 py-3 text-right">Approved Budget</th>
                    <th className="px-5 py-3 text-right">Actual Spent</th>
                    <th className="px-5 py-3 text-right">Variance (₦)</th>
                    <th className="px-5 py-3 w-44">Utilization</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {visibleVarianceRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className={`px-5 py-10 text-center ${mutedText}`}>
                        No active or budgeted expense accounts for this period.
                      </td>
                    </tr>
                  ) : (
                    visibleVarianceRows.map((row) => {
                      const pct = row.percentUsed ?? 0;
                      const barWidth = Math.min(100, Math.max(0, pct));
                      const barColor =
                        row.status === 'Over Budget'
                          ? 'bg-rose-500'
                          : row.status === 'Near Limit'
                          ? 'bg-amber-500'
                          : 'bg-blue-600';

                      return (
                        <tr
                          key={row.accountCode}
                          className={isDarkMode ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50/80'}
                        >
                          <td className="px-5 py-3.5">
                            <span className="font-mono text-[11px] text-slate-500 mr-2">
                              {row.accountCode}
                            </span>
                            <span className={`font-semibold ${primaryText}`}>{row.accountName}</span>
                          </td>
                          <td className={`px-5 py-3.5 text-right font-mono ${mutedText}`}>
                            {fmt(row.budgetedAmount)}
                          </td>
                          <td className={`px-5 py-3.5 text-right font-mono font-semibold ${primaryText}`}>
                            {fmt(row.actualAmount)}
                          </td>
                          <td
                            className={`px-5 py-3.5 text-right font-mono font-bold ${
                              row.status === 'Over Budget'
                                ? 'text-rose-500'
                                : row.budgetedAmount > 0
                                ? 'text-emerald-500'
                                : mutedText
                            }`}
                          >
                            {row.budgetedAmount > 0
                              ? row.variance >= 0
                                ? `+${fmt(row.variance)}`
                                : `-${fmt(Math.abs(row.variance))}`
                              : '—'}
                          </td>
                          <td className="px-5 py-3.5">
                            {row.budgetedAmount > 0 ? (
                              <div className="flex items-center gap-2">
                                <div
                                  className={`flex-1 h-2 rounded-full overflow-hidden ${
                                    isDarkMode ? 'bg-slate-800' : 'bg-slate-200'
                                  }`}
                                >
                                  <div
                                    className={`h-full rounded-full transition-all ${barColor}`}
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span className={`font-mono text-[11px] w-11 text-right ${mutedText}`}>
                                  {Math.round(pct)}%
                                </span>
                              </div>
                            ) : (
                              <span className={`text-[11px] ${mutedText}`}>No cap set</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${statusBadge(
                                row.status
                              )}`}
                            >
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr
                      className={`border-t font-bold ${
                        isDarkMode
                          ? 'border-slate-800 bg-slate-950/70 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-900'
                      }`}
                    >
                      <td className="px-5 py-3.5 uppercase tracking-wider text-[11px]">
                        Total Monthly Expenses
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono">{fmt(summary.totalBudgeted)}</td>
                      <td className="px-5 py-3.5 text-right font-mono">{fmt(summary.totalActual)}</td>
                      <td
                        className={`px-5 py-3.5 text-right font-mono ${
                          summary.totalRemaining >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {summary.totalRemaining >= 0
                          ? `+${fmt(summary.totalRemaining)}`
                          : `-${fmt(Math.abs(summary.totalRemaining))}`}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-slate-500">
                        {summary.overallPercentUsed}% used
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-[11px] text-rose-500">
                        {summary.totalExcessOverspend > 0
                          ? `+${fmt(summary.totalExcessOverspend)} excess`
                          : 'Within Cap'}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Optional Income Reference Strip (only displayed if user configured Expected Income) */}
          {summary.expectedIncome > 0 && (
            <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4 text-xs ${cardBg}`}>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Optional Income Reference
                </span>
                <p className={`font-semibold mt-0.5 ${primaryText}`}>
                  Expected Income: <span className="font-mono">{fmt(summary.expectedIncome)}</span> · Actual Revenue Posted:{' '}
                  <span className="font-mono">{fmt(summary.actualRevenue)}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Planned Savings / Surplus
                </span>
                <p
                  className={`font-mono font-bold mt-0.5 ${
                    summary.plannedSavings >= 0 ? 'text-emerald-500' : 'text-rose-500'
                  }`}
                >
                  {fmt(summary.plannedSavings)} ({summary.plannedSavingsRate}%)
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: NEXT-MONTH / MONTHLY BUDGET PLANNER                         */}
      {/* ================================================================== */}
      {activeSubTab === 'planner' && data && (
        <div className="space-y-5">
          {/* Control Strip */}
          <div className={`p-5 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${cardBg}`}>
            <div className="flex items-start gap-3">
              <span
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-wider shrink-0 mt-0.5 ${
                  isLocked
                    ? isDarkMode
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : isDarkMode
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                    : 'bg-amber-50 border-amber-200 text-amber-700'
                }`}
              >
                {isLocked ? 'Approved & Locked' : 'Draft Plan'}
              </span>
              <div>
                <h3 className={`text-sm font-bold ${primaryText}`}>
                  Planning {data.period.label} Expense Caps
                </h3>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Compare {data.period.prevLabel}&apos;s approved budget &amp; actual excess right beside your new numbers so you know exactly what to cut.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isLocked && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: `Copy ${data.period.prevLabel} Budget?`,
                        message: `This will pre-fill ${data.period.label} with the expense caps from ${data.period.prevLabel}. You can still edit any line before approving.`,
                        confirmText: 'Copy Previous Budget',
                        variant: 'primary',
                        onConfirm: () => executeSeed('previous_budget'),
                      })
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                      isDarkMode
                        ? 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Copy size={13} />
                    Copy {data.period.prevLabel} Budget
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: `Seed from ${data.period.prevLabel} Actuals?`,
                        message: `This will fill ${data.period.label} using what you actually spent in ${data.period.prevLabel} so you can trim down each category.`,
                        confirmText: 'Seed from Actuals',
                        variant: 'primary',
                        onConfirm: () => executeSeed('previous_actuals'),
                      })
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                      isDarkMode
                        ? 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <History size={13} />
                    Seed from Actuals
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                      isDarkMode
                        ? 'bg-slate-900 border-slate-700 text-white hover:bg-slate-800'
                        : 'bg-white border-slate-300 text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Save size={13} />
                    Save Draft
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: `Approve & Lock ${data.period.label} Budget?`,
                        message: `Total approved expense cap is ${fmt(livePlannedTotal)}. Locking keeps your original baseline intact while tracking overspend. You can unlock to revise anytime.`,
                        confirmText: 'Approve & Lock',
                        variant: 'primary',
                        onConfirm: () => executeToggleStatus('Approved'),
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Lock size={13} />
                    Approve &amp; Lock
                  </button>
                </>
              )}

              {isLocked && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      title: `Unlock ${data.period.label} Budget for Revision?`,
                      message: 'Unlocking switches this plan back to Draft so you can modify expense limits.',
                      confirmText: 'Unlock to Revise',
                      variant: 'warning',
                      onConfirm: () => executeToggleStatus('Draft'),
                    })
                  }
                  className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    isDarkMode
                      ? 'bg-slate-950 border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Unlock size={13} />
                  Unlock to Revise
                </button>
              )}
            </div>
          </div>

          {/* Live Planner Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={`p-4 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {data.period.label} Planned Expense Total
              </p>
              <p className={`text-xl font-bold font-mono mt-1 ${primaryText}`}>
                {fmt(livePlannedTotal)}
              </p>
              {hasUnsavedChanges && !isLocked && (
                <p className="text-[10px] text-amber-500 font-semibold mt-1">Unsaved edits — click Save Draft</p>
              )}
            </div>

            <div className={`p-4 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {data.period.prevLabel} Actual Spent
              </p>
              <p className={`text-xl font-bold font-mono mt-1 ${primaryText}`}>
                {fmt(summary.prevTotalActual)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                {summary.prevTotalExcess > 0
                  ? `Included +${fmt(summary.prevTotalExcess)} excess overspend`
                  : `Prev budget: ${fmt(summary.prevTotalBudgeted)}`}
              </p>
            </div>

            <div className={`p-4 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Planned Change vs. {data.period.prevLabel} Actual
              </p>
              {(() => {
                const diff = livePlannedTotal - (summary.prevTotalActual || 0);
                return (
                  <>
                    <p
                      className={`text-xl font-bold font-mono mt-1 ${
                        diff <= 0 ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      {diff <= 0 ? `-${fmt(Math.abs(diff))}` : `+${fmt(diff)}`}
                    </p>
                    <p className={`text-[11px] mt-1 ${mutedText}`}>
                      {diff < 0 ? 'Planned spending reduction' : diff > 0 ? 'Higher cap than last month actual' : 'Matches last month actual'}
                    </p>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Collapsible Optional Expected Income Box */}
          <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
            <button
              type="button"
              onClick={() => setShowOptionalIncome((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left"
            >
              <div>
                <p className={`text-xs font-bold ${primaryText}`}>
                  Optional: Expected Monthly Income / Salary Reference
                </p>
                <p className={`text-[11px] ${mutedText}`}>
                  Leave blank if your income varies — only fill this if you also want to see your Target Savings Rate.
                </p>
              </div>
              {showOptionalIncome ? (
                <ChevronUp size={16} className={mutedText} />
              ) : (
                <ChevronDown size={16} className={mutedText} />
              )}
            </button>

            {showOptionalIncome && (
              <div
                className={`px-5 py-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <label className={`text-xs font-semibold ${mutedText}`}>Expected Income (₦):</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    disabled={isLocked}
                    value={draftExpectedIncome}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v !== '' && !/^\d*\.?\d{0,2}$/.test(v)) return;
                      setDraftExpectedIncome(v);
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="e.g. 350000"
                    className={`w-44 px-3 py-2 rounded-xl border font-mono text-xs font-semibold outline-none ${
                      isDarkMode
                        ? 'bg-slate-900 border-slate-700 text-white focus:border-blue-500'
                        : 'bg-white border-slate-300 text-slate-900 focus:border-blue-600'
                    } ${isLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                  />
                </div>
                {liveExpectedIncome > 0 && (
                  <div className="text-xs">
                    <span className={mutedText}>Target Savings: </span>
                    <span
                      className={`font-mono font-bold ${
                        livePlannedSavings >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {fmt(livePlannedSavings)} ({livePlannedSavingsRate}%)
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* EXPENSE PLANNING GRID */}
          <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={`border-b text-[10px] font-bold uppercase tracking-wider text-slate-500 ${
                      isDarkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <th className="px-5 py-3">Expense Account (5xxxx)</th>
                    <th className="px-5 py-3 text-right">{data.period.prevLabel} Budget</th>
                    <th className="px-5 py-3 text-right">{data.period.prevLabel} Actual</th>
                    <th className="px-5 py-3 text-right">{data.period.label} Cap (₦)</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {rows.map((r) => (
                    <tr key={r.accountCode} className={isDarkMode ? 'hover:bg-slate-800/25' : 'hover:bg-slate-50/70'}>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-[11px] text-slate-500 mr-2">{r.accountCode}</span>
                        <span className={`font-semibold ${primaryText}`}>{r.accountName}</span>
                      </td>
                      <td className={`px-5 py-3.5 text-right font-mono ${mutedText}`}>
                        {r.prevBudgetAmount > 0 ? fmt(r.prevBudgetAmount) : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono">
                        <span className={primaryText}>{fmt(r.prevActualAmount)}</span>
                        {r.prevExcessAmount > 0 && (
                          <span className="block text-[10px] font-bold text-rose-500">
                            +{fmt(r.prevExcessAmount)} over
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={isLocked}
                          value={draftAmounts[r.accountCode] ?? ''}
                          onChange={(e) => handleAmountChange(r.accountCode, e.target.value)}
                          placeholder="0.00"
                          className={`w-36 text-right font-mono font-semibold px-3 py-1.5 rounded-xl border outline-none transition-all ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-700 text-white focus:border-blue-500'
                              : 'bg-white border-slate-300 text-slate-900 focus:border-blue-600'
                          } ${isLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: YEAR-TO-DATE (YTD) BUDGET VS ACTUALS                        */}
      {/* ================================================================== */}
      {activeSubTab === 'ytd' && ytdData && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                YTD Approved Budgets
              </p>
              <p className={`text-2xl font-bold font-mono mt-1.5 ${primaryText}`}>
                {fmt(ytdData.summary.totalBudgeted)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                Across {ytdData.monthsBudgeted} budgeted month{ytdData.monthsBudgeted === 1 ? '' : 's'}
              </p>
            </div>
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                YTD Actual Expenses
              </p>
              <p className={`text-2xl font-bold font-mono mt-1.5 ${primaryText}`}>
                {fmt(ytdData.summary.totalActual)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                {ytdData.summary.overallPercentUsed}% of annual budgeted cap
              </p>
            </div>
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                YTD Total Excess
              </p>
              <p
                className={`text-2xl font-bold font-mono mt-1.5 ${
                  ytdData.summary.totalExcessOverspend > 0 ? 'text-rose-500' : 'text-emerald-500'
                }`}
              >
                {ytdData.summary.totalExcessOverspend > 0
                  ? `+${fmt(ytdData.summary.totalExcessOverspend)}`
                  : fmt(0)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                {ytdData.summary.overBudgetCount} categor{ytdData.summary.overBudgetCount === 1 ? 'y' : 'ies'} over YTD cap
              </p>
            </div>
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                YTD Net Variance
              </p>
              <p
                className={`text-2xl font-bold font-mono mt-1.5 ${
                  ytdData.summary.totalRemaining >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {ytdData.summary.totalRemaining >= 0
                  ? `+${fmt(ytdData.summary.totalRemaining)}`
                  : `-${fmt(Math.abs(ytdData.summary.totalRemaining))}`}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>Cumulative FY {selectedYear}</p>
            </div>
          </div>

          <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={`border-b text-[10px] font-bold uppercase tracking-wider text-slate-500 ${
                      isDarkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <th className="px-5 py-3">Expense Account</th>
                    <th className="px-5 py-3 text-right">YTD Budget</th>
                    <th className="px-5 py-3 text-right">YTD Actual</th>
                    <th className="px-5 py-3 text-right">YTD Variance</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
                  {(ytdData.rows || []).map((r) => (
                    <tr key={r.accountCode} className={isDarkMode ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50/70'}>
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-[11px] text-slate-500 mr-2">{r.accountCode}</span>
                        <span className={`font-semibold ${primaryText}`}>{r.accountName}</span>
                      </td>
                      <td className={`px-5 py-3.5 text-right font-mono ${mutedText}`}>{fmt(r.budgetedAmount)}</td>
                      <td className={`px-5 py-3.5 text-right font-mono font-semibold ${primaryText}`}>
                        {fmt(r.actualAmount)}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-mono font-bold ${
                          r.status === 'Over Budget'
                            ? 'text-rose-500'
                            : r.budgetedAmount > 0
                            ? 'text-emerald-500'
                            : mutedText
                        }`}
                      >
                        {r.budgetedAmount > 0
                          ? r.variance >= 0
                            ? `+${fmt(r.variance)}`
                            : `-${fmt(Math.abs(r.variance))}`
                          : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${statusBadge(
                            r.status
                          )}`}
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Custom Institutional Confirmation Modal */}
      <ConfirmDialog
        isOpen={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        variant={confirmState.variant}
        isDarkMode={isDarkMode}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={() => confirmState.onConfirm && confirmState.onConfirm()}
      />
    </div>
  );
};

export default BudgetPlanning;
