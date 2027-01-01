import React, { useState, useEffect, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import ConfirmDialog from './ConfirmDialog';
import {
  Calendar,
  Lock,
  Unlock,
  PauseCircle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileSpreadsheet,
  Plus,
  BookOpen,
  Landmark,
  Users,
  Truck,
  ShieldCheck,
  X,
  ArrowRight,
  Flag,
} from 'lucide-react';

const MODULE_META = [
  {
    key: 'journal',
    label: 'General Journal',
    desc: 'Manual journal vouchers & double-entry adjustments',
    icon: BookOpen,
  },
  {
    key: 'cashBank',
    label: 'Cash & Bank',
    desc: 'Inter-bank transfers & bank charges',
    icon: Landmark,
  },
  {
    key: 'customers',
    label: 'Customers (AR)',
    desc: 'Customer receipts & receivable settlements',
    icon: Users,
  },
  {
    key: 'vendors',
    label: 'Vendors & Payables (AP)',
    desc: 'Vendor settlements & loan repayments',
    icon: Truck,
  },
];

const STATUS_STYLE = {
  Open: 'bg-slate-500/10 text-emerald-500 border-slate-500/20',
  'On Hold': 'bg-slate-500/10 text-amber-500 border-slate-500/20',
  Closed: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
};

const formatNaira = (val, hidden = false) => {
  if (hidden) return '••••••';
  return `₦${(Number(val) || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const FiscalPeriods = ({ isDarkMode = true, balancesHidden = false }) => {
  const [fiscalYears, setFiscalYears] = useState([]);
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedPeriodNum, setSelectedPeriodNum] = useState(new Date().getMonth() + 1);
  const [currentPeriodMeta, setCurrentPeriodMeta] = useState({
    currentYear: new Date().getFullYear(),
    currentPeriod: new Date().getMonth() + 1,
  });

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [dialog, setDialog] = useState(null);

  // Modals
  const [newYearModalOpen, setNewYearModalOpen] = useState(false);
  const [newYearInput, setNewYearInput] = useState('');
  const [yearEndModalOpen, setYearEndModalOpen] = useState(false);
  const [yearEndPreview, setYearEndPreview] = useState(null);
  const [yearEndLoading, setYearEndLoading] = useState(false);

  const showBanner = (type, text) => setBanner({ type, text });

  const fetchFiscalData = async (isManual = false, preserveYear = null) => {
    if (isManual) {
      setActionLoading({
        message: 'Synchronizing Fiscal Periods...',
        submessage: 'Loading live financial years, period locks, and voucher counts...',
      });
    } else {
      setLoading(true);
    }

    try {
      const { data } = await API.get('/fiscal');
      const years = data.fiscalYears || [];
      setFiscalYears(years);
      setCurrentPeriodMeta({
        currentYear: data.currentYear,
        currentPeriod: data.currentPeriod,
      });

      const targetYear =
        preserveYear ||
        selectedYear ||
        (years.some((y) => y.year === data.currentYear) ? data.currentYear : years[0]?.year);

      if (targetYear) {
        setSelectedYear(targetYear);
      }
    } catch (err) {
      console.error('Failed to load fiscal periods:', err);
      showBanner('error', err.response?.data?.message || 'Failed to load fiscal periods.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchFiscalData();
  }, []);

  const activeFY = useMemo(
    () => fiscalYears.find((fy) => fy.year === selectedYear) || fiscalYears[0] || null,
    [fiscalYears, selectedYear]
  );

  const activePeriods = activeFY?.periods || [];
  const selectedPeriod =
    activePeriods.find((p) => p.periodNumber === selectedPeriodNum) || activePeriods[0] || null;

  // Summary counts for active FY
  const openCount = activePeriods.filter((p) => p.status === 'Open').length;
  const holdCount = activePeriods.filter((p) => p.status === 'On Hold').length;
  const closedCount = activePeriods.filter((p) => p.status === 'Closed').length;

  // ── ACTIONS ────────────────────────────────────────────────────────────────
  const performPeriodStatusUpdate = async (period, newStatus) => {
    if (!activeFY) return;
    setActionLoading({
      message: `Updating Period ${period.periodNumber} (${period.monthName})...`,
      submessage: `Enforcing ${newStatus} status in General Ledger posting engine...`,
    });

    try {
      const { data } = await API.put(`/fiscal/${activeFY.year}/period/${period.periodNumber}`, {
        status: newStatus,
      });
      showBanner('success', data.message);
      await fetchFiscalData(false, activeFY.year);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to update period status.');
      setActionLoading(null);
    }
  };

  const handleUpdatePeriodStatus = (period, newStatus) => {
    if (!activeFY || activeFY.isYearClosed) return;
    if (newStatus === 'Closed') {
      setDialog({
        title: `Close Period ${period.periodNumber}`,
        message: `Close Period ${period.periodNumber} (${period.monthName} ${activeFY.year}) to postings?`,
        note: 'Closing locks all modules for this month to protect your reports. You can still reopen it later unless the Fiscal Year has been permanently Year-End Closed.',
        confirmText: 'Close Period',
        variant: 'warning',
        onConfirm: () => {
          setDialog(null);
          performPeriodStatusUpdate(period, newStatus);
        },
      });
      return;
    }
    if (period.status === 'Closed' && newStatus === 'Open') {
      setDialog({
        title: `Reopen Closed Period ${period.periodNumber}`,
        message: `Reopen Period ${period.periodNumber} (${period.monthName} ${activeFY.year}) for postings?`,
        note: 'New entries or adjustments posted into a reopened month will update historical reports for that period.',
        confirmText: 'Reopen Period',
        variant: 'warning',
        onConfirm: () => {
          setDialog(null);
          performPeriodStatusUpdate(period, newStatus);
        },
      });
      return;
    }
    performPeriodStatusUpdate(period, newStatus);
  };

  const handleToggleModuleLock = async (period, moduleKey) => {
    if (!activeFY || period.status !== 'Open') return;
    const currentVal = period.modules?.[moduleKey] !== false;
    const nextVal = !currentVal;

    setActionLoading({
      message: `${nextVal ? 'Unlocking' : 'Locking'} Module Posting...`,
      submessage: `Updating module rule for Period ${period.periodNumber} (${period.monthName} ${activeFY.year})...`,
    });

    try {
      const { data } = await API.put(`/fiscal/${activeFY.year}/period/${period.periodNumber}`, {
        modules: { [moduleKey]: nextVal },
      });
      showBanner('success', data.message);
      await fetchFiscalData(false, activeFY.year);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to update module permission.');
      setActionLoading(null);
    }
  };

  const handleCreateFiscalYear = async (e) => {
    e.preventDefault();
    const yr = parseInt(newYearInput, 10);
    if (isNaN(yr)) return;

    setActionLoading({
      message: `Initializing Fiscal Year ${yr}...`,
      submessage: `Generating Period 1 (January ${yr}) through Period 12 (December ${yr})...`,
    });

    try {
      const { data } = await API.post('/fiscal/year', { year: yr });
      setNewYearModalOpen(false);
      setNewYearInput('');
      showBanner('success', data.message);
      await fetchFiscalData(false, yr);
      setSelectedPeriodNum(1);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to create fiscal year.');
      setActionLoading(null);
    }
  };

  const openYearEndCloseModal = async () => {
    if (!activeFY) return;
    setYearEndModalOpen(true);
    setYearEndPreview(null);
    setYearEndLoading(true);
    try {
      const { data } = await API.get(`/fiscal/${activeFY.year}/year-end-preview`);
      setYearEndPreview(data);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to load Year-End Closing preview.');
      setYearEndModalOpen(false);
    } finally {
      setYearEndLoading(false);
    }
  };

  const performYearEndClose = async () => {
    if (!activeFY) return;
    setActionLoading({
      message: `Executing FY ${activeFY.year} Year-End Close...`,
      submessage: 'Zeroing Revenue & Expense accounts into Retained Earnings and sealing fiscal periods...',
    });

    try {
      const { data } = await API.post(`/fiscal/${activeFY.year}/year-end-close`);
      setYearEndModalOpen(false);
      showBanner('success', data.message);
      await fetchFiscalData(false, activeFY.year);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Year-End Close failed.');
      setActionLoading(null);
    }
  };

  const handleExecuteYearEndClose = () => {
    if (!activeFY) return;
    setDialog({
      title: `Execute FY ${activeFY.year} Year-End Close`,
      message: `Confirm permanent Year-End Closing for Financial Year ${activeFY.year}?`,
      note: `This will post a sealed closing voucher transferring all Revenue & Expense balances into 320100 Retained Earnings, permanently close all 12 periods of FY ${activeFY.year}, and open FY ${activeFY.year + 1} (Period 1: January).`,
      confirmText: `Seal FY ${activeFY.year}`,
      variant: 'warning',
      onConfirm: () => {
        setDialog(null);
        performYearEndClose();
      },
    });
  };

  const exportExcel = () => {
    if (!activeFY) return;
    setActionLoading({
      message: 'Exporting Fiscal Periods to Excel...',
      submessage: `Formatting FY ${activeFY.year} calendar, locks, and posted voucher metrics...`,
    });
    setTimeout(() => {
      try {
        const rows = [
          [`Treasury Intelligence — Fiscal Periods (${activeFY.label})`],
          ['Calendar Year: Period 1 (January) – Period 12 (December)'],
          [],
          [
            'Period',
            'Month',
            'Start Date',
            'End Date',
            'Status',
            'Posted Vouchers',
            'Drafts',
            'General Journal',
            'Cash & Bank',
            'Customers',
            'Vendors',
          ],
          ...activePeriods.map((p) => [
            p.name,
            `${p.monthName} ${activeFY.year}`,
            new Date(p.startDate).toISOString().slice(0, 10),
            new Date(p.endDate).toISOString().slice(0, 10),
            p.status,
            p.postedCount || 0,
            p.draftCount || 0,
            p.modules?.journal ? 'Open' : 'Locked',
            p.modules?.cashBank ? 'Open' : 'Locked',
            p.modules?.customers ? 'Open' : 'Locked',
            p.modules?.vendors ? 'Open' : 'Locked',
          ]),
        ];
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, `FY_${activeFY.year}`);
        XLSX.writeFile(wb, `Treasury_Fiscal_Periods_FY${activeFY.year}.xlsx`);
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
    th: isDarkMode ? 'bg-slate-950/80 text-slate-400 border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-200',
    td: isDarkMode ? 'border-slate-800/70 text-slate-200' : 'border-slate-200 text-slate-800',
    hover: isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50',
    rowSelected: isDarkMode
      ? 'bg-blue-500/10 border-l-2 border-l-blue-500'
      : 'bg-blue-50/80 border-l-2 border-l-blue-600',
    input: isDarkMode
      ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-600 focus:border-blue-500'
      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500',
    btnSecondary: isDarkMode
      ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700',
  };

  if (loading && fiscalYears.length === 0) {
    return (
      <LoadingScreen
        message="Loading Fiscal Periods..."
        submessage="Synchronizing calendar fiscal years, period locks, and ledger boundaries..."
        isDarkMode={isDarkMode}
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen
          message={actionLoading.message}
          submessage={actionLoading.submessage}
          isDarkMode={isDarkMode}
        />
      )}
      <ConfirmDialog
        open={Boolean(dialog)}
        title={dialog?.title}
        message={dialog?.message}
        note={dialog?.note}
        confirmText={dialog?.confirmText}
        variant={dialog?.variant}
        isDarkMode={isDarkMode}
        onConfirm={dialog?.onConfirm}
        onCancel={() => setDialog(null)}
      />

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            <Calendar size={13} />
            <span>Period Control • January – December Fiscal Year</span>
          </div>
          <h1 className={`text-2xl font-black tracking-tight mt-1 ${ui.title}`}>
            Fiscal Periods &amp; Year-End Closing
          </h1>
          <p className={`text-xs mt-1 ${ui.subText}`}>
            Real database-enforced posting boundaries (Period 1 = January through Period 12 = December). Locked periods are strictly enforced across all modules.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Fiscal Year Selector Pills */}
          <div className={`p-1 rounded-xl border flex items-center gap-1 ${ui.card}`}>
            {[...fiscalYears]
              .sort((a, b) => a.year - b.year)
              .map((fy) => (
                <button
                  key={fy.year}
                  onClick={() => {
                    setSelectedYear(fy.year);
                    setSelectedPeriodNum(fy.year === currentPeriodMeta.currentYear ? currentPeriodMeta.currentPeriod : 1);
                    setBanner({ type: '', text: '' });
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeFY?.year === fy.year ? 'bg-blue-600 text-white shadow-sm' : ui.subText
                  }`}
                >
                  <span>{fy.label}</span>
                  {fy.isYearClosed && <Lock size={10} />}
                </button>
              ))}
            <button
              onClick={() => {
                const maxYr = Math.max(...fiscalYears.map((f) => f.year), new Date().getFullYear());
                setNewYearInput(String(maxYr + 1));
                setNewYearModalOpen(true);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 hover:text-blue-400 transition-colors ${ui.subText}`}
              title="Initialize a new fiscal year"
            >
              <Plus size={13} />
              <span>Year</span>
            </button>
          </div>

          {activeFY && !activeFY.isYearClosed && (
            <button
              onClick={openYearEndCloseModal}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider transition-all"
            >
              <Flag size={13} />
              <span>Year-End Close</span>
            </button>
          )}

          <button
            onClick={exportExcel}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold ${ui.btnSecondary}`}
          >
            <FileSpreadsheet size={14} />
            <span>Excel</span>
          </button>

          <button
            onClick={() => fetchFiscalData(true, activeFY?.year)}
            className={`p-2 rounded-xl border ${ui.btnSecondary}`}
            title="Refresh fiscal periods"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner.text && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{banner.text}</span>
          </div>
          <button onClick={() => setBanner({ type: '', text: '' })} className="opacity-60 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`p-4 rounded-2xl border ${ui.card}`}>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Selected Financial Year</p>
          <div className="flex items-center justify-between mt-1">
            <p className={`text-xl font-black ${ui.title}`}>{activeFY?.label || '—'}</p>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                activeFY?.isYearClosed
                  ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
              }`}
            >
              {activeFY?.isYearClosed ? 'Closed' : 'Active'}
            </span>
          </div>
          <p className={`text-[10px] mt-1 ${ui.subText}`}>Jan 1 – Dec 31, {activeFY?.year}</p>
        </div>

        <div className={`p-4 rounded-2xl border ${ui.card}`}>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Open Periods</p>
          <p className={`text-2xl font-bold font-mono mt-1`}>{openCount}</p>
          <p className={`text-[10px] mt-1 ${ui.subText}`}>Accepting journal postings</p>
        </div>

        <div className={`p-4 rounded-2xl border ${ui.card}`}>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">On Hold</p>
          <p className={`text-2xl font-bold font-mono mt-1`}>{holdCount}</p>
          <p className={`text-[10px] mt-1 ${ui.subText}`}>Paused (reopenable anytime)</p>
        </div>

        <div className={`p-4 rounded-2xl border ${ui.card}`}>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Closed Periods</p>
          <p className={`text-2xl font-bold font-mono mt-1`}>{closedCount}</p>
          <p className={`text-[10px] mt-1 ${ui.subText}`}>Locked (reopenable until Year-End)</p>
        </div>
      </div>

      {/* Main Split Grid: 12 Periods Table (8 cols) + Module Posting Controls (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 12 Operating Periods Table */}
        <div className={`lg:col-span-8 rounded-2xl border overflow-hidden ${ui.card}`}>
          <div className={`px-5 py-3.5 border-b flex items-center justify-between ${ui.border}`}>
            <div>
              <h2 className={`text-sm font-black ${ui.title}`}>
                {activeFY?.label} Operating Periods (P1 January – P12 December)
              </h2>
              <p className={`text-[11px] ${ui.subText}`}>
                Click any period to manage its module posting switches on the right. Use Hold to pause future months.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${ui.th}`}>
                  <th className="px-3 py-3">Period</th>
                  <th className="px-3 py-3">Month</th>
                  <th className="px-3 py-3 font-mono">Date Range</th>
                  <th className="px-3 py-3 text-center">Vouchers</th>
                  <th className="px-3 py-3 text-center">Status</th>
                  <th className="px-3 py-3 text-right">Control</th>
                </tr>
              </thead>
              <tbody>
                {activePeriods.map((p) => {
                  const isSelected = selectedPeriod?.periodNumber === p.periodNumber;
                  const isCurrentCalendar =
                    activeFY?.year === currentPeriodMeta.currentYear &&
                    p.periodNumber === currentPeriodMeta.currentPeriod;
                  const isFuturePeriod =
                    activeFY &&
                    (activeFY.year > currentPeriodMeta.currentYear ||
                      (activeFY.year === currentPeriodMeta.currentYear &&
                        p.periodNumber > currentPeriodMeta.currentPeriod));
                  const shortRange = `${new Date(p.startDate).toLocaleDateString('en-US', {
                    month: 'short',
                    day: '2-digit',
                    timeZone: 'UTC',
                  })} – ${new Date(p.endDate).toLocaleDateString('en-US', {
                    month: 'short',
                    day: '2-digit',
                    timeZone: 'UTC',
                  })}`;

                  return (
                    <tr
                      key={p.periodNumber}
                      onClick={() => setSelectedPeriodNum(p.periodNumber)}
                      className={`border-b last:border-0 cursor-pointer transition-colors ${ui.td} ${
                        isSelected ? ui.rowSelected : ui.hover
                      }`}
                    >
                      <td className="px-3 py-3 font-mono font-semibold text-slate-400 whitespace-nowrap">
                        P{p.periodNumber}
                      </td>
                      <td className="px-3 py-3 font-bold whitespace-nowrap">
                        <span>{p.monthName}</span>
                        {isCurrentCalendar && (
                          <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-blue-600 text-white">
                            Now
                          </span>
                        )}
                      </td>
                      <td className={`px-3 py-3 font-mono text-[11px] whitespace-nowrap ${ui.subText}`}>
                        {shortRange}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span className="font-mono font-bold">{p.postedCount || 0}</span>
                        {(p.draftCount || 0) > 0 && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-500/10 text-amber-500">
                            {p.draftCount} draft
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            STATUS_STYLE[p.status] || ''
                          }`}
                        >
                          {p.status === 'Closed' ? (
                            <Lock size={9} />
                          ) : p.status === 'On Hold' ? (
                            <PauseCircle size={10} />
                          ) : (
                            <Unlock size={9} />
                          )}
                          {p.status}
                        </span>
                      </td>
                      <td
                        className="px-3 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {activeFY?.isYearClosed ? (
                          <span className={`text-[10px] font-mono ${ui.subText}`}>Sealed</span>
                        ) : p.status === 'Closed' ? (
                          <button
                            onClick={() => handleUpdatePeriodStatus(p, 'Open')}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-500/10 text-slate-500 border border-slate-500/20 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all"
                          >
                            Reopen
                          </button>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            {p.status !== 'Open' && (
                              <button
                                onClick={() => handleUpdatePeriodStatus(p, 'Open')}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-500/10 text-slate-500 border border-slate-500/20 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all"
                              >
                                Reopen
                              </button>
                            )}
                            {p.status === 'Open' && (
                              <button
                                onClick={() => handleUpdatePeriodStatus(p, 'On Hold')}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-500/10 text-slate-500 border border-slate-500/20 hover:bg-slate-700 hover:text-white transition-all"
                              >
                                Hold
                              </button>
                            )}
                            {!isFuturePeriod && (
                              <button
                                onClick={() => handleUpdatePeriodStatus(p, 'Closed')}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-500/10 text-slate-500 border border-slate-500/20 hover:bg-rose-600 hover:text-white hover:border-rose-600 transition-all"
                                title="Close this period to postings"
                              >
                                Close
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Selected Period Module Posting Controls */}
        <div className={`lg:col-span-4 rounded-2xl border p-5 space-y-5 ${ui.card}`}>
          {selectedPeriod ? (
            <>
              <div className={`pb-4 border-b ${ui.border}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-black text-blue-500">
                    {activeFY?.label} · PERIOD {selectedPeriod.periodNumber}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      STATUS_STYLE[selectedPeriod.status] || ''
                    }`}
                  >
                    {selectedPeriod.status}
                  </span>
                </div>
                <h3 className={`text-lg font-black mt-1 ${ui.title}`}>
                  {selectedPeriod.monthName} {activeFY?.year}
                </h3>
                <p className={`text-[11px] font-mono mt-0.5 ${ui.subText}`}>
                  Posted: {selectedPeriod.postedCount || 0} · Volume:{' '}
                  {formatNaira(selectedPeriod.postedVolume, balancesHidden)}
                </p>
              </div>

              {/* Per-Module Posting Switches */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className={`text-[10px] font-black uppercase tracking-widest ${ui.subText}`}>
                    Module Posting Access
                  </p>
                  <ShieldCheck size={14} className="text-blue-400" />
                </div>

                {selectedPeriod.status !== 'Open' && (
                  <div className={`p-3 rounded-xl border text-[11px] space-y-2.5 ${ui.cardSoft} ${ui.subText}`}>
                    <p>
                      {activeFY?.isYearClosed
                        ? 'This fiscal year is permanently closed. All modules are sealed.'
                        : selectedPeriod.status === 'Closed'
                        ? 'This period is closed to postings. Reopen the period if you need to record an adjustment.'
                        : 'This period is On Hold. Reopen the period to enable module posting switches.'}
                    </p>
                    {!activeFY?.isYearClosed && (
                      <button
                        type="button"
                        onClick={() => handleUpdatePeriodStatus(selectedPeriod, 'Open')}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition-colors"
                      >
                        Reopen {selectedPeriod.monthName}
                      </button>
                    )}
                  </div>
                )}

                {MODULE_META.map((mod) => {
                  const Icon = mod.icon;
                  const isAllowed =
                    selectedPeriod.status === 'Open' && selectedPeriod.modules?.[mod.key] !== false;

                  return (
                    <div
                      key={mod.key}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${ui.cardSoft}`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`p-2 rounded-lg shrink-0 ${
                            isAllowed ? 'bg-slate-500/10 text-slate-300' : 'bg-slate-500/5 text-slate-500'
                          }`}
                        >
                          <Icon size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold truncate ${ui.title}`}>{mod.label}</p>
                          <p className={`text-[10px] leading-snug ${ui.subText}`}>{mod.desc}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={selectedPeriod.status !== 'Open'}
                        onClick={() => handleToggleModuleLock(selectedPeriod, mod.key)}
                        className={`w-11 h-6 rounded-full p-0.5 transition-all shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                          isAllowed ? 'bg-blue-600' : 'bg-slate-600'
                        }`}
                        title={isAllowed ? `Lock ${mod.label} for ${selectedPeriod.monthName}` : `Unlock ${mod.label}`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                            isAllowed ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Period Status Info Footer */}
              {selectedPeriod.status === 'Closed' && selectedPeriod.closedAt && (
                <div className={`p-3 rounded-xl border text-[11px] ${ui.cardSoft} ${ui.subText}`}>
                  Closed on {new Date(selectedPeriod.closedAt).toLocaleDateString('en-NG')} by{' '}
                  <strong>{selectedPeriod.closedBy || 'Admin'}</strong>.
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Closed Year Summary Banner */}
      {activeFY?.isYearClosed && (
        <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 text-emerald-400 text-xs flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Lock size={18} />
            <div>
              <p className="font-bold uppercase tracking-wider">{activeFY.label} Year-End Closing Complete</p>
              <p className="opacity-85 text-[11px] mt-0.5">
                Closed on {activeFY.closedAt ? new Date(activeFY.closedAt).toLocaleDateString('en-NG') : 'record date'}.
                Net transferred to 320100 Retained Earnings:{' '}
                <strong className="font-mono">{formatNaira(activeFY.closingNetProfit, balancesHidden)}</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* ADD NEW FISCAL YEAR MODAL                                               */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {newYearModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setNewYearModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border shadow-2xl overflow-hidden ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`p-5 border-b flex items-center justify-between ${ui.border}`}>
              <h3 className="text-sm font-black uppercase tracking-wider">Create New Fiscal Year</h3>
              <button onClick={() => setNewYearModalOpen(false)} className="text-slate-500 hover:text-white">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateFiscalYear} className="p-5 space-y-4">
              <div>
                <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                  Calendar Financial Year (Jan – Dec)
                </label>
                <input
                  type="number"
                  min="2020"
                  max="2050"
                  required
                  value={newYearInput}
                  onChange={(e) => setNewYearInput(e.target.value)}
                  placeholder="e.g. 2028"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono font-bold outline-none ${ui.input}`}
                />
                <p className={`text-[11px] mt-1.5 ${ui.subText}`}>
                  Generates Period 1 (January) through Period 12 (December) automatically.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewYearModalOpen(false)}
                  className={`px-4 py-2 rounded-xl border text-xs font-bold ${ui.btnSecondary}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider"
                >
                  Create FY {newYearInput}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* YEAR-END CLOSE PREVIEW MODAL                                            */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {yearEndModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setYearEndModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`p-6 border-b flex items-center justify-between ${ui.border}`}>
              <div>
                <h3 className="text-base font-black uppercase tracking-tight">
                  Year-End Closing Preview — {activeFY?.label}
                </h3>
                <p className={`text-xs mt-0.5 ${ui.subText}`}>
                  IFRS / GAAP Closing Entry: Sweeps Revenue &amp; Expenses to 320100 Retained Earnings
                </p>
              </div>
              <button onClick={() => setYearEndModalOpen(false)} className="text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {yearEndLoading || !yearEndPreview ? (
                <div className={`py-12 text-center text-xs ${ui.subText}`}>
                  Calculating Revenue &amp; Expense closing balances...
                </div>
              ) : (
                <>
                  {yearEndPreview.blockingDraftCount > 0 && (
                    <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs flex items-start gap-2.5">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Year-End Close Blocked by Unposted Drafts</p>
                        <p className="opacity-90 mt-0.5">
                          There are <strong>{yearEndPreview.blockingDraftCount}</strong> unposted Draft journal(s) in{' '}
                          {yearEndPreview.label}. Post or delete them in General Journal before closing the year.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                    <div className={`p-3.5 rounded-xl border ${ui.cardSoft}`}>
                      <span className={`text-[10px] font-sans font-bold uppercase block ${ui.subText}`}>
                        Total Revenue
                      </span>
                      <span className="text-sm font-black text-emerald-400 mt-1 block">
                        {formatNaira(yearEndPreview.totalRevenue, balancesHidden)}
                      </span>
                    </div>
                    <div className={`p-3.5 rounded-xl border ${ui.cardSoft}`}>
                      <span className={`text-[10px] font-sans font-bold uppercase block ${ui.subText}`}>
                        Total Expenses
                      </span>
                      <span className="text-sm font-black text-amber-400 mt-1 block">
                        {formatNaira(yearEndPreview.totalExpense, balancesHidden)}
                      </span>
                    </div>
                    <div className={`p-3.5 rounded-xl border ${ui.cardSoft}`}>
                      <span className={`text-[10px] font-sans font-bold uppercase block ${ui.subText}`}>
                        Net to Retained Earnings
                      </span>
                      <span
                        className={`text-sm font-black mt-1 block ${
                          yearEndPreview.netProfit >= 0 ? 'text-blue-400' : 'text-rose-400'
                        }`}
                      >
                        {formatNaira(yearEndPreview.netProfit, balancesHidden)}
                      </span>
                    </div>
                  </div>

                  {/* Retained Earnings Projection */}
                  {yearEndPreview.retainedEarningsAccount && (
                    <div className={`p-4 rounded-xl border ${ui.cardSoft} flex items-center justify-between flex-wrap gap-2 text-xs`}>
                      <div>
                        <span className="font-mono font-bold text-slate-300">
                          {yearEndPreview.retainedEarningsAccount.code}
                        </span>{' '}
                        <span className="font-bold">{yearEndPreview.retainedEarningsAccount.name}</span>
                      </div>
                      <div className="font-mono flex items-center gap-2">
                        <span className={ui.subText}>
                          {formatNaira(yearEndPreview.retainedEarningsAccount.currentBalance, balancesHidden)}
                        </span>
                        <ArrowRight size={13} className="text-blue-400" />
                        <span className="font-black text-emerald-400">
                          {formatNaira(yearEndPreview.retainedEarningsAccount.projectedBalance, balancesHidden)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Accounts to Zero Out */}
                  {(yearEndPreview.revenueAccounts.length > 0 || yearEndPreview.expenseAccounts.length > 0) ? (
                    <div className={`rounded-xl border overflow-hidden ${ui.border}`}>
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className={`border-b text-[10px] font-bold uppercase ${ui.th}`}>
                            <th className="p-2.5">Account</th>
                            <th className="p-2.5">Category</th>
                            <th className="p-2.5 text-right">Current Balance</th>
                            <th className="p-2.5 text-right">After Close</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/40 font-mono">
                          {[...yearEndPreview.revenueAccounts, ...yearEndPreview.expenseAccounts].map((acc) => (
                            <tr key={acc._id}>
                              <td className="p-2.5">
                                <span className="text-blue-400 font-bold">{acc.accountCode}</span>{' '}
                                <span className="font-sans font-medium">{acc.accountName}</span>
                              </td>
                              <td className="p-2.5 font-sans">
                                <span className={acc.accountCode.startsWith('4') ? 'text-emerald-400' : 'text-amber-400'}>
                                  {acc.accountCode.startsWith('4') ? 'Revenue' : 'Expense'}
                                </span>
                              </td>
                              <td className="p-2.5 text-right font-bold">
                                {formatNaira(acc.balance, balancesHidden)}
                              </td>
                              <td className={`p-2.5 text-right ${ui.subText}`}>₦0.00</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className={`p-4 rounded-xl border text-xs text-center ${ui.cardSoft} ${ui.subText}`}>
                      All Revenue and Expense accounts are already at ₦0.00. Closing will permanently seal all 12 periods of {yearEndPreview.label} and open FY {activeFY.year + 1}.
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setYearEndModalOpen(false)}
                      className={`px-4 py-2 rounded-xl border text-xs font-bold ${ui.btnSecondary}`}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={yearEndPreview.blockingDraftCount > 0 || yearEndPreview.isYearClosed}
                      onClick={handleExecuteYearEndClose}
                      className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                    >
                      Execute FY {activeFY?.year} Close
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FiscalPeriods;
