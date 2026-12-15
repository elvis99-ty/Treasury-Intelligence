import React, { useState, useEffect, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import ConfirmDialog from './ConfirmDialog';
import Pagination from './Pagination';
import {
  BookOpen,
  Settings,
  Plus,
  Search,
  RefreshCw,
  FileSpreadsheet,
  Pencil,
  Check,
  X,
  Archive,
  RotateCcw,
  Trash2,
  Lock,
  Unlock,
  Shield,
  CheckCircle2,
  AlertCircle,
  Save,
  User as UserIcon,
  Calendar,
} from 'lucide-react';

const ACCOUNT_ROLES = [
  {
    id: 'bank',
    label: 'Cash & Bank Account',
    series: '14xxxx',
    prefix: '14',
    category: 'Asset',
    isBank: true,
    allowBalance: true,
    requirePositiveBalance: true,
    hint: 'Commercial banks & fintech wallets. Must start with a balance greater than ₦0.00.',
  },
  {
    id: 'asset',
    label: 'Investment / Fixed Asset',
    series: '13xxxx',
    prefix: '13',
    category: 'Asset',
    isBank: false,
    allowBalance: true,
    requirePositiveBalance: false,
    hint: 'Investments, property, vehicles, or long-term capital assets.',
  },
  {
    id: 'customer',
    label: 'Customer / Receivable',
    series: '17xxxx',
    prefix: '17',
    category: 'Asset',
    isBank: false,
    allowBalance: true,
    requirePositiveBalance: false,
    hint: 'People or clients who owe you money.',
  },
  {
    id: 'vendor',
    label: 'Trade Vendor',
    series: '21xxxx',
    prefix: '21',
    category: 'Liability',
    isBank: false,
    allowBalance: true,
    requirePositiveBalance: false,
    hint: 'Suppliers, tailors, or merchants you buy from.',
  },
  {
    id: 'loan',
    label: 'Personal Loan / Lender',
    series: '23xxxx',
    prefix: '23',
    category: 'Liability',
    isBank: false,
    allowBalance: true,
    requirePositiveBalance: false,
    hint: 'Credit facilities, personal lenders, or obligations owed.',
  },
  {
    id: 'revenue',
    label: 'Revenue / Income Stream',
    series: '40xxxx',
    prefix: '40',
    category: 'Revenue',
    isBank: false,
    allowBalance: false,
    requirePositiveBalance: false,
    hint: 'Income streams (Salary, Contracts, Business). Always starts at ₦0 and grows via posted journals.',
  },
  {
    id: 'expense',
    label: 'Expense Category',
    series: '50xxxx',
    prefix: '50',
    category: 'Expense',
    isBank: false,
    allowBalance: false,
    requirePositiveBalance: false,
    hint: 'Cost centers (House, Tech, Clothing, Transport). Always starts at ₦0 and accumulates via posted journals.',
  },
  {
    id: 'equity',
    label: 'Equity Account',
    series: '30xxxx',
    prefix: '30',
    category: 'Equity',
    isBank: false,
    allowBalance: true,
    requirePositiveBalance: false,
    hint: 'Owner capital or reserve equity accounts.',
  },
];

const CATEGORIES = ['All', 'Asset', 'Liability', 'Equity', 'Revenue', 'Expense'];

const CATEGORY_BADGE = {
  Asset: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  Liability: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  Equity: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  Revenue: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Expense: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
};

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

const classifyAccountRole = (acc) => {
  const code = String(acc.accountCode || '');
  if (acc.isSystemAccount) return 'System Equity';
  if (code.startsWith('14')) return 'Cash & Bank';
  if (code.startsWith('13')) return 'Investment / Asset';
  if (code.startsWith('17')) return 'Customer / Receivable';
  if (code.startsWith('21')) return 'Trade Vendor';
  if (code.startsWith('23')) return 'Loan / Lender';
  if (acc.category === 'Revenue' || code.startsWith('4')) return 'Revenue Stream';
  if (acc.category === 'Expense' || code.startsWith('5')) return 'Expense Category';
  if (acc.category === 'Equity' || code.startsWith('3')) return 'Equity';
  return acc.category || 'Account';
};

const formatNaira = (val, hidden = false) => {
  if (hidden) return '••••••';
  return `₦${(Number(val) || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const SettingsAndCOA = ({ isDarkMode = true, balancesHidden = false, onUserUpdate }) => {
  const [activeSubTab, setActiveSubTab] = useState('coa'); // 'coa' | 'settings'
  const [accounts, setAccounts] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [dialog, setDialog] = useState(null);

  // COA Filter & Inline Rename State
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  // New Account Modal State
  const [newAccModalOpen, setNewAccModalOpen] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState('expense');
  const [newAccName, setNewAccName] = useState('');
  const [newAccBalance, setNewAccBalance] = useState('');
  const [newAccError, setNewAccError] = useState('');

  // Node Settings Form State
  const [fullName, setFullName] = useState('');
  const [reportingCurrency, setReportingCurrency] = useState('NGN');
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = useState(1);
  const [systemLock, setSystemLock] = useState(false);

  const showBanner = (type, text) => {
    setBanner({ type, text });
  };

  const fetchAll = async (isManual = false) => {
    if (isManual) {
      setActionLoading({
        message: 'Synchronizing Chart of Accounts & Settings...',
        submessage: 'Loading account master list and node security configuration...',
      });
    } else {
      setLoading(true);
    }

    try {
      const [accRes, setRes] = await Promise.all([
        API.get('/reports/accounts?includeArchived=true'),
        API.get('/user/settings'),
      ]);
      setAccounts(accRes.data || []);
      const s = setRes.data;
      setSettings(s);
      setFullName(s.fullName || '');
      setReportingCurrency(s.nodeConfiguration?.reportingCurrency || 'NGN');
      setFiscalYearStartMonth(s.nodeConfiguration?.fiscalYearStartMonth || 1);
      setSystemLock(Boolean(s.nodeConfiguration?.systemLock));
    } catch (err) {
      console.error('Failed to load COA & settings:', err);
      showBanner('error', 'Failed to synchronize Chart of Accounts & Settings.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // Category summaries (active accounts)
  const categoryStats = useMemo(() => {
    const stats = {
      Asset: { count: 0, total: 0 },
      Liability: { count: 0, total: 0 },
      Equity: { count: 0, total: 0 },
      Revenue: { count: 0, total: 0 },
      Expense: { count: 0, total: 0 },
    };
    for (const acc of accounts) {
      if (acc.isActive === false) continue;
      if (stats[acc.category]) {
        stats[acc.category].count += 1;
        stats[acc.category].total += Number(acc.balance) || 0;
      }
    }
    return stats;
  }, [accounts]);

  const archivedCount = useMemo(
    () => accounts.filter((a) => a.isActive === false).length,
    [accounts]
  );

  const filteredAccounts = useMemo(() => {
    return accounts.filter((a) => {
      if (!showArchived && a.isActive === false) return false;
      if (categoryFilter !== 'All' && a.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const role = classifyAccountRole(a).toLowerCase();
        return (
          a.accountCode.toLowerCase().includes(q) ||
          a.accountName.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          role.includes(q)
        );
      }
      return true;
    });
  }, [accounts, showArchived, categoryFilter, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [categoryFilter, searchQuery, showArchived]);

  const paginatedAccounts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAccounts.slice(start, start + pageSize);
  }, [filteredAccounts, currentPage, pageSize]);

  // ── COA ACTIONS ────────────────────────────────────────────────────────────
  const selectedRole = ACCOUNT_ROLES.find((r) => r.id === selectedRoleId) || ACCOUNT_ROLES[0];

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setNewAccError('');

    if (!newAccName.trim()) {
      setNewAccError('Account name is required.');
      return;
    }

    const numBal = selectedRole.allowBalance ? parseFloat(newAccBalance) || 0 : 0;
    if (selectedRole.requirePositiveBalance && numBal <= 0) {
      setNewAccError('A bank account must start with an opening balance greater than ₦0.00.');
      return;
    }

    setActionLoading({
      message: 'Adding Account to Chart of Accounts...',
      submessage: `Assigning ${selectedRole.series} code and calibrating opening equilibrium...`,
    });

    try {
      const { data } = await API.post('/reports/accounts', {
        accountName: newAccName.trim(),
        category: selectedRole.category,
        accountPrefix: selectedRole.prefix,
        isBank: selectedRole.isBank,
        initialBalance: numBal,
      });

      setNewAccModalOpen(false);
      setNewAccName('');
      setNewAccBalance('');
      showBanner('success', data.message);
      await fetchAll();
    } catch (err) {
      setNewAccError(err.response?.data?.message || 'Failed to create account.');
      setActionLoading(null);
    }
  };

  const handleSaveRename = async (acc) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      showBanner('error', 'Account name cannot be empty.');
      return;
    }
    if (trimmed === acc.accountName) {
      setEditingId(null);
      return;
    }

    setActionLoading({
      message: 'Updating Account Name...',
      submessage: `Renaming ${acc.accountCode} in Chart of Accounts...`,
    });

    try {
      const { data } = await API.put(`/reports/accounts/${acc._id}`, {
        accountName: trimmed,
      });
      setAccounts((prev) => prev.map((a) => (a._id === acc._id ? data.account : a)));
      setEditingId(null);
      showBanner('success', data.message);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to rename account.');
    } finally {
      setActionLoading(null);
    }
  };

  const executeToggleArchive = async (acc, willBeActive) => {
    const actionLabel = willBeActive ? 'Restore' : 'Archive';
    setActionLoading({
      message: `${actionLabel} Account...`,
      submessage: `Updating active status for ${acc.accountCode}...`,
    });

    try {
      const { data } = await API.put(`/reports/accounts/${acc._id}`, {
        isActive: willBeActive,
      });
      setAccounts((prev) => prev.map((a) => (a._id === acc._id ? data.account : a)));
      showBanner('success', `${acc.accountCode} (${acc.accountName}) ${willBeActive ? 'restored' : 'archived'}.`);
    } catch (err) {
      showBanner('error', err.response?.data?.message || `Failed to ${actionLabel.toLowerCase()} account.`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleArchive = (acc) => {
    const willBeActive = acc.isActive === false;
    setDialog({
      title: willBeActive ? 'Restore Ledger Account' : 'Archive Ledger Account',
      message: willBeActive
        ? `Restore ${acc.accountCode} — ${acc.accountName} back to active status?`
        : `Archive ${acc.accountCode} — ${acc.accountName}?`,
      note: willBeActive
        ? 'This account will reappear in General Journal dropdowns and subledger selectors.'
        : 'Archived accounts are hidden from active journal dropdowns while preserving complete historical audit integrity.',
      confirmText: willBeActive ? 'Restore Account' : 'Archive Account',
      variant: willBeActive ? 'info' : 'warning',
      onConfirm: () => {
        setDialog(null);
        executeToggleArchive(acc, willBeActive);
      },
    });
  };

  const executeDeleteAccount = async (acc) => {
    setActionLoading({
      message: 'Verifying Audit Trail & Deleting Account...',
      submessage: `Checking posted journal references for ${acc.accountCode}...`,
    });

    try {
      const { data } = await API.delete(`/reports/accounts/${acc._id}`);
      setAccounts((prev) => prev.filter((a) => a._id !== acc._id));
      showBanner('success', data.message);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Could not delete account.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteAccount = (acc) => {
    setDialog({
      title: 'Permanently Delete Account',
      message: `Are you sure you want to permanently delete ${acc.accountCode} — ${acc.accountName}?`,
      note: 'Audit Rule: Deletion only succeeds if the balance is ₦0.00 and the account has never been referenced in any journal voucher. Otherwise, use Archive.',
      confirmText: 'Delete Permanently',
      variant: 'danger',
      onConfirm: () => {
        setDialog(null);
        executeDeleteAccount(acc);
      },
    });
  };

  const exportCOAToExcel = () => {
    setActionLoading({
      message: 'Exporting Chart of Accounts...',
      submessage: 'Formatting account codes, roles, categories, and balances...',
    });
    setTimeout(() => {
      try {
        const rows = [
          ['Treasury Intelligence — Master Chart of Accounts'],
          [`Exported: ${new Date().toLocaleDateString('en-NG')}`],
          [],
          ['Code', 'Account Name', 'Role / Series', 'Category', 'Balance (NGN)', 'Status'],
          ...filteredAccounts.map((a) => [
            a.accountCode,
            a.accountName,
            classifyAccountRole(a),
            a.category,
            Number(a.balance) || 0,
            a.isActive === false ? 'Archived' : 'Active',
          ]),
        ];
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Chart of Accounts');
        XLSX.writeFile(wb, `Treasury_Chart_of_Accounts_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } finally {
        setActionLoading(null);
      }
    }, 300);
  };

  // ── NODE SETTINGS ACTIONS ──────────────────────────────────────────────────
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      showBanner('error', 'Display name cannot be empty.');
      return;
    }

    setActionLoading({
      message: 'Saving Node Settings...',
      submessage: 'Updating profile, fiscal configuration, and ledger lock controls...',
    });

    try {
      const { data } = await API.put('/user/settings', {
        fullName: fullName.trim(),
        reportingCurrency,
        fiscalYearStartMonth: Number(fiscalYearStartMonth),
        systemLock,
      });
      setSettings(data.settings);
      onUserUpdate?.({
        fullName: data.settings.fullName,
        nodeConfiguration: data.settings.nodeConfiguration,
      });
      showBanner('success', data.message);
    } catch (err) {
      showBanner('error', err.response?.data?.message || 'Failed to save node settings.');
    } finally {
      setActionLoading(null);
    }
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
    input: isDarkMode
      ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-600 focus:border-blue-500'
      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500',
    btnSecondary: isDarkMode
      ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700',
  };

  if (loading && accounts.length === 0) {
    return (
      <LoadingScreen
        message="Loading Chart of Accounts & Settings..."
        submessage="Retrieving master ledger accounts and node configuration..."
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen message={actionLoading.message} submessage={actionLoading.submessage} />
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

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-blue-500">
            <Settings size={13} />
            <span>Master Configuration • Accounting Structure</span>
          </div>
          <h1 className={`text-2xl font-black tracking-tight mt-1 ${ui.title}`}>
            Chart of Accounts &amp; Node Settings
          </h1>
          <p className={`text-xs mt-1 ${ui.subText}`}>
            Manage your master ledger accounts, fix account names without breaking history, and configure fiscal &amp; lock controls.
          </p>
        </div>

        {/* Sub-tab Switcher */}
        <div className={`p-1 rounded-xl border flex items-center gap-1 self-start md:self-auto ${ui.card}`}>
          <button
            onClick={() => {
              setActiveSubTab('coa');
              setBanner({ type: '', text: '' });
            }}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'coa' ? 'bg-blue-600 text-white shadow-sm' : ui.subText
            }`}
          >
            <BookOpen size={14} />
            <span>Chart of Accounts ({accounts.filter((a) => a.isActive !== false).length})</span>
          </button>
          <button
            onClick={() => {
              setActiveSubTab('settings');
              setBanner({ type: '', text: '' });
            }}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              activeSubTab === 'settings' ? 'bg-blue-600 text-white shadow-sm' : ui.subText
            }`}
          >
            <Shield size={14} />
            <span>Node Settings</span>
            {systemLock && <Lock size={11} className="text-rose-400" />}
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

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: CHART OF ACCOUNTS MANAGER                                        */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'coa' ? (
        <>
          {/* 5 Category Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'].map((cat) => {
              const stat = categoryStats[cat];
              const isSelected = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(isSelected ? 'All' : cat)}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'border-blue-500 bg-blue-500/10'
                      : `${ui.card} hover:border-blue-500/40`
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-black uppercase tracking-widest ${ui.subText}`}>
                      {cat}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${CATEGORY_BADGE[cat]}`}
                    >
                      {stat.count}
                    </span>
                  </div>
                  <p className={`text-sm font-black font-mono mt-2 truncate ${ui.title}`}>
                    {formatNaira(stat.total, balancesHidden)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Master COA Table Card */}
          <div className={`rounded-2xl border overflow-hidden ${ui.card}`}>
            {/* Toolbar */}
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

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-full sm:w-52">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search code or name..."
                    className={`w-full pl-9 pr-3 py-1.5 rounded-lg border text-xs outline-none ${ui.input}`}
                  />
                </div>

                {archivedCount > 0 && (
                  <button
                    onClick={() => setShowArchived((v) => !v)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                      showArchived
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                        : ui.btnSecondary
                    }`}
                  >
                    <Archive size={13} />
                    <span>Archived ({archivedCount})</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setNewAccName('');
                    setNewAccBalance('');
                    setNewAccError('');
                    setNewAccModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all"
                >
                  <Plus size={14} />
                  <span>New Account</span>
                </button>

                <button
                  onClick={exportCOAToExcel}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold ${ui.btnSecondary}`}
                  title="Export Chart of Accounts (.xlsx)"
                >
                  <FileSpreadsheet size={14} className="text-emerald-500" />
                  <span>Excel</span>
                </button>

                <button
                  onClick={() => fetchAll(true)}
                  className={`p-1.5 rounded-lg border ${ui.btnSecondary}`}
                  title="Refresh Chart of Accounts"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${ui.th}`}>
                    <th className="px-4 py-3 font-mono">Code</th>
                    <th className="px-4 py-3">Account Name</th>
                    <th className="px-4 py-3">Role / Series</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 font-mono text-right">Current Balance</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={`py-12 text-center ${ui.subText}`}>
                        No accounts match your filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedAccounts.map((acc) => {
                      const isArchived = acc.isActive === false;
                      const isEditing = editingId === acc._id;
                      const hasBalance = Math.abs(Number(acc.balance) || 0) >= 0.01;
                      const canArchive = !acc.isSystemAccount && (!hasBalance || isArchived);

                      return (
                        <tr
                          key={acc._id}
                          className={`border-b last:border-0 transition-colors ${ui.td} ${ui.hover} ${
                            isArchived ? 'opacity-55' : ''
                          }`}
                        >
                          <td className="px-4 py-3 font-mono font-bold text-blue-400 whitespace-nowrap">
                            {acc.accountCode}
                          </td>

                          {/* Account Name (Inline Rename) */}
                          <td className="px-4 py-3 min-w-[220px]">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingName}
                                  autoFocus
                                  onChange={(e) => setEditingName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveRename(acc);
                                    if (e.key === 'Escape') setEditingId(null);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg border text-xs font-bold outline-none w-56 ${ui.input}`}
                                />
                                <button
                                  onClick={() => handleSaveRename(acc)}
                                  className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                                  title="Save new name"
                                >
                                  <Check size={13} />
                                </button>
                                <button
                                  onClick={() => setEditingId(null)}
                                  className={`p-1.5 rounded-lg border ${ui.btnSecondary}`}
                                  title="Cancel"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <span className="font-semibold">{acc.accountName}</span>
                            )}
                          </td>

                          <td className={`px-4 py-3 whitespace-nowrap ${ui.subText}`}>
                            {classifyAccountRole(acc)}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                                CATEGORY_BADGE[acc.category] || ''
                              }`}
                            >
                              {acc.category}
                            </span>
                          </td>

                          <td className="px-4 py-3 font-mono text-right font-bold whitespace-nowrap">
                            {formatNaira(acc.balance, balancesHidden)}
                          </td>

                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            {acc.isSystemAccount ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                                <Lock size={9} />
                                System
                              </span>
                            ) : isArchived ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-400 border border-slate-500/30">
                                Archived
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                Active
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(acc._id);
                                  setEditingName(acc.accountName);
                                }}
                                className={`p-1.5 rounded-lg border transition-all ${ui.btnSecondary}`}
                                title="Rename account"
                              >
                                <Pencil size={13} className="text-blue-400" />
                              </button>

                              {!acc.isSystemAccount && (
                                <button
                                  type="button"
                                  disabled={!canArchive}
                                  onClick={() => handleToggleArchive(acc)}
                                  className={`p-1.5 rounded-lg border transition-all disabled:opacity-30 disabled:cursor-not-allowed ${ui.btnSecondary}`}
                                  title={
                                    isArchived
                                      ? 'Restore account'
                                      : hasBalance
                                      ? 'Cannot archive while balance is non-zero'
                                      : 'Archive account'
                                  }
                                >
                                  {isArchived ? (
                                    <RotateCcw size={13} className="text-emerald-400" />
                                  ) : (
                                    <Archive size={13} className="text-amber-400" />
                                  )}
                                </button>
                              )}

                              {!acc.isSystemAccount && !hasBalance && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAccount(acc)}
                                  className={`p-1.5 rounded-lg border transition-all ${ui.btnSecondary} hover:border-rose-500/50`}
                                  title="Permanently delete (only allowed if never used in a journal)"
                                >
                                  <Trash2 size={13} className="text-rose-400" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalItems={filteredAccounts.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="accounts"
              isDarkMode={isDarkMode}
            />
          </div>
        </>
      ) : (
        /* ═════════════════════════════════════════════════════════════════════ */
        /* TAB 2: NODE & LEDGER SETTINGS                                         */
        /* ═════════════════════════════════════════════════════════════════════ */
        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Profile & Fiscal Preferences */}
          <div className={`lg:col-span-7 p-6 rounded-2xl border space-y-5 ${ui.card}`}>
            <div className="flex items-center gap-3 pb-4 border-b border-slate-500/15">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 text-blue-500 flex items-center justify-center">
                <UserIcon size={20} />
              </div>
              <div>
                <h2 className={`text-base font-black ${ui.title}`}>Profile &amp; Fiscal Configuration</h2>
                <p className={`text-xs ${ui.subText}`}>
                  Identity used in audit trails (`Modified By`) and default ledger reporting parameters.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                  Display Name *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none ${ui.input}`}
                />
              </div>

              <div>
                <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                  Verified Email
                </label>
                <input
                  type="email"
                  value={settings?.email || ''}
                  readOnly
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono opacity-65 outline-none ${ui.input}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                  Reporting Currency
                </label>
                <select
                  value={reportingCurrency}
                  onChange={(e) => setReportingCurrency(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none ${ui.input}`}
                >
                  <option value="NGN">NGN — Nigerian Naira (₦)</option>
                  <option value="USD">USD — US Dollar ($)</option>
                  <option value="GBP">GBP — British Pound (£)</option>
                  <option value="EUR">EUR — Euro (€)</option>
                </select>
              </div>

              <div>
                <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                  Fiscal Year Start Month
                </label>
                <div className="relative">
                  <select
                    value={fiscalYearStartMonth}
                    onChange={(e) => setFiscalYearStartMonth(Number(e.target.value))}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none ${ui.input}`}
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label} (Month {m.value})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
              <div className={`flex items-center gap-2 text-[11px] ${ui.subText}`}>
                <Calendar size={13} />
                <span>
                  Node initialized:{' '}
                  {settings?.createdAt
                    ? new Date(settings.createdAt).toLocaleDateString('en-NG', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'Active'}
                </span>
              </div>

              <button
                type="submit"
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-blue-600/20 transition-all"
              >
                <Save size={14} />
                <span>Save Settings</span>
              </button>
            </div>
          </div>

          {/* Ledger Security & System Lock */}
          <div className={`lg:col-span-5 p-6 rounded-2xl border flex flex-col justify-between space-y-5 ${ui.card}`}>
            <div>
              <div className="flex items-center gap-3 pb-4 border-b border-slate-500/15">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    systemLock ? 'bg-rose-500/15 text-rose-400' : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {systemLock ? <Lock size={20} /> : <Unlock size={20} />}
                </div>
                <div>
                  <h2 className={`text-base font-black ${ui.title}`}>Global Ledger System Lock</h2>
                  <p className={`text-xs ${ui.subText}`}>Emergency freeze on all journal postings</p>
                </div>
              </div>

              <div className={`mt-5 p-4 rounded-xl border ${ui.cardSoft}`}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className={`text-sm font-bold ${ui.title}`}>
                      {systemLock ? 'Ledger Posting Locked' : 'Ledger Posting Open'}
                    </p>
                    <p className={`text-xs mt-1 ${ui.subText}`}>
                      {systemLock
                        ? 'No journal vouchers can be posted until you unlock this switch and click Save Settings.'
                        : 'Normal operations active. Balanced vouchers can be posted to the General Ledger.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSystemLock((v) => !v)}
                    className={`w-12 h-7 rounded-full p-1 transition-all shrink-0 ${
                      systemLock ? 'bg-rose-600' : 'bg-slate-600'
                    }`}
                    aria-label="Toggle Ledger System Lock"
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                        systemLock ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            <div className={`p-4 rounded-xl border text-xs ${ui.cardSoft} ${ui.subText}`}>
              <p className={`font-bold mb-1 ${ui.title}`}>Double-Entry Audit Standards Enforced</p>
              <ul className="space-y-1 list-disc list-inside text-[11px]">
                <li>Posted vouchers are sealed and immutable (use Reverse Voucher to correct).</li>
                <li>Account balances can never be manually overwritten in Settings.</li>
                <li>Accounts with journal history cannot be hard-deleted (Archive only).</li>
              </ul>
            </div>
          </div>
        </form>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* NEW ACCOUNT MODAL                                                       */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {newAccModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setNewAccModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`p-6 border-b flex items-center justify-between ${ui.border}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/15 text-blue-500 flex items-center justify-center">
                  <Plus size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Add New Ledger Account</h3>
                  <p className={`text-[11px] font-mono ${ui.subText}`}>
                    Auto-assigns next {selectedRole.series} code ({selectedRole.category})
                  </p>
                </div>
              </div>
              <button onClick={() => setNewAccModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateAccount} className="p-6 space-y-4">
              {newAccError && (
                <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-bold flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{newAccError}</span>
                </div>
              )}

              <div>
                <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                  Account Type &amp; Series *
                </label>
                <select
                  value={selectedRoleId}
                  onChange={(e) => {
                    setSelectedRoleId(e.target.value);
                    setNewAccBalance('');
                    setNewAccError('');
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none ${ui.input}`}
                >
                  {ACCOUNT_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} ({r.series} · {r.category})
                    </option>
                  ))}
                </select>
                <p className={`text-[11px] mt-1.5 ${ui.subText}`}>{selectedRole.hint}</p>
              </div>

              <div>
                <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                  Account Name *
                </label>
                <input
                  type="text"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  placeholder="e.g. Feeding & Groceries, Kuda Bank, Consulting Revenue"
                  required
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none ${ui.input}`}
                />
              </div>

              {selectedRole.allowBalance && (
                <div>
                  <label className={`text-[10px] font-bold uppercase tracking-widest block mb-1.5 ${ui.subText}`}>
                    Opening Balance (₦){selectedRole.requirePositiveBalance ? ' *' : ' (optional)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={selectedRole.requirePositiveBalance ? '0.01' : '0'}
                    required={selectedRole.requirePositiveBalance}
                    value={newAccBalance}
                    onChange={(e) => setNewAccBalance(e.target.value)}
                    placeholder={selectedRole.requirePositiveBalance ? 'Must be greater than 0.00' : '0.00'}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono font-bold outline-none ${ui.input}`}
                  />
                  <p className={`text-[10px] mt-1 ${ui.subText}`}>
                    Any opening balance automatically offsets 310100 Opening Net Worth Base so your Trial Balance remains balanced.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setNewAccModalOpen(false)}
                  className={`px-4 py-2 rounded-xl border text-xs font-bold ${ui.btnSecondary}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    !newAccName.trim() ||
                    (selectedRole.requirePositiveBalance && !(parseFloat(newAccBalance) > 0))
                  }
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-blue-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsAndCOA;
