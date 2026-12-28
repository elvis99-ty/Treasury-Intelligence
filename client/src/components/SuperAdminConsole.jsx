import React, { useEffect, useState, useMemo, useCallback } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import {
  ShieldCheck,
  ShieldAlert,
  Users,
  UserCheck,
  UserX,
  Clock,
  Lock,
  Unlock,
  Trash2,
  RefreshCw,
  Download,
  Search,
  Database,
  Mail,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Crown,
  KeyRound,
  FileSpreadsheet,
  MessageSquare,
  Copy,
  Check,
  Banknote,
  Megaphone,
} from 'lucide-react';
import LoadingScreen from './LoadingScreen';
import ConfirmDialog from './ConfirmDialog';
import Pagination from './Pagination';
import AdminRevenuePanel from './AdminRevenuePanel';
import AdminAnnouncementsPanel from './AdminAnnouncementsPanel';

const formatUptime = (seconds = 0) => {
  const s = Math.max(0, Math.floor(seconds));
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
};

const formatDate = (dateVal) => {
  if (!dateVal) return 'Never';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleDateString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (dateVal) => {
  if (!dateVal) return 'Never';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const SuperAdminConsole = ({ isDarkMode = true, currentUserEmail = '' }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Admin Console sub-tabs: Users | Revenue & Payments | Announcements | Feedback
  const [adminTab, setAdminTab] = useState('overview'); // 'overview' | 'revenue' | 'announcements' | 'feedback'
  const [revenueData, setRevenueData] = useState(null);
  const [announcementsList, setAnnouncementsList] = useState([]);
  const [feedbackInbox, setFeedbackInbox] = useState({ summary: {}, items: [] });
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [fbSearch, setFbSearch] = useState('');
  const [fbStatusFilter, setFbStatusFilter] = useState('ALL');
  const [fbCategoryFilter, setFbCategoryFilter] = useState('ALL');
  const [noteDrafts, setNoteDrafts] = useState({});
  const [copiedId, setCopiedId] = useState(null);

  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    note: '',
    confirmText: 'Confirm',
    variant: 'warning',
    onConfirm: null,
  });

  const fetchRevenue = useCallback(async () => {
    try {
      const res = await API.get('/admin/revenue');
      setRevenueData(res.data || null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load revenue & payments data.',
      });
    }
  }, []);

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await API.get('/admin/announcements');
      setAnnouncementsList(res.data?.announcements || []);
    } catch {
      setAnnouncementsList([]);
    }
  }, []);

  const fetchFeedbackInbox = useCallback(async (showSpinner = false) => {
    if (showSpinner) setFeedbackLoading(true);
    try {
      const res = await API.get('/admin/feedback');
      setFeedbackInbox(res.data || { summary: {}, items: [] });
      const drafts = {};
      (res.data?.items || []).forEach((it) => {
        drafts[it._id] = it.adminNote || '';
      });
      setNoteDrafts(drafts);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load user feedback inbox.',
      });
    } finally {
      if (showSpinner) setFeedbackLoading(false);
    }
  }, []);

  const fetchOverview = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const res = await API.get('/admin/overview');
      setData(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load Super Admin oversight data.',
      });
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview(true);
    fetchRevenue();
    fetchAnnouncements();
    fetchFeedbackInbox(false);
  }, [fetchOverview, fetchRevenue, fetchAnnouncements, fetchFeedbackInbox]);

  const refreshAllAdminData = useCallback(async () => {
    await Promise.all([
      fetchOverview(false),
      fetchRevenue(),
      fetchAnnouncements(),
      fetchFeedbackInbox(false),
    ]);
  }, [fetchOverview, fetchRevenue, fetchAnnouncements, fetchFeedbackInbox]);

  const handleUpdateFeedbackStatus = async (item, newStatus) => {
    setFeedback(null);
    setActionMessage(`Updating ticket to ${newStatus}...`);
    setActionLoading(true);
    try {
      const res = await API.put(`/admin/feedback/${item._id}`, {
        status: newStatus,
        adminNote: noteDrafts[item._id] ?? item.adminNote ?? '',
      });
      setFeedback({
        type: 'success',
        text: res.data?.message || `Ticket marked as ${newStatus}.`,
      });
      await fetchFeedbackInbox(false);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update feedback status.',
      });
    } finally {
      setActionLoading(false);
      setActionMessage('');
    }
  };

  const handleCopyEmail = (id, email) => {
    if (!email) return;
    navigator.clipboard?.writeText(email);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const filteredFeedback = useMemo(() => {
    const q = fbSearch.trim().toLowerCase();
    return (feedbackInbox.items || []).filter((it) => {
      if (fbStatusFilter !== 'ALL' && it.status !== fbStatusFilter) return false;
      if (fbCategoryFilter !== 'ALL' && it.category !== fbCategoryFilter) return false;
      if (!q) return true;
      return (
        String(it.senderEmail || '').toLowerCase().includes(q) ||
        String(it.senderName || '').toLowerCase().includes(q) ||
        String(it.subject || '').toLowerCase().includes(q) ||
        String(it.message || '').toLowerCase().includes(q) ||
        String(it.module || '').toLowerCase().includes(q)
      );
    });
  }, [feedbackInbox.items, fbSearch, fbStatusFilter, fbCategoryFilter]);

  const closeConfirm = () => {
    setConfirmState((prev) => ({ ...prev, open: false, onConfirm: null }));
  };

  const runAdminAction = async (label, fn) => {
    closeConfirm();
    setFeedback(null);
    setActionMessage(label);
    setActionLoading(true);
    try {
      const res = await fn();
      setFeedback({
        type: 'success',
        text: res?.data?.message || 'Action completed successfully.',
      });
      await fetchOverview(false);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Administrative action failed.',
      });
    } finally {
      setActionLoading(false);
      setActionMessage('');
    }
  };

  const requestManualVerify = (u) => {
    setConfirmState({
      open: true,
      title: 'Manually Verify User Account',
      message: `Approve OTP verification for ${u.fullName} (${u.email})? They will immediately be able to log in and complete onboarding.`,
      note: 'Use this when email delivery is delayed or blocked. Their password and ledger privacy remain completely untouched.',
      confirmText: 'Verify Account',
      variant: 'success',
      onConfirm: () =>
        runAdminAction(`Verifying ${u.fullName}...`, () =>
          API.post(`/admin/users/${u._id}/verify`)
        ),
    });
  };

  const requestToggleSuspend = (u) => {
    const nextSuspended = !u.isSuspended;
    setConfirmState({
      open: true,
      title: nextSuspended ? 'Suspend User Account' : 'Reactivate User Account',
      message: nextSuspended
        ? `Suspend ${u.fullName} (${u.email})? They will be immediately blocked from logging in or making API requests.`
        : `Restore platform access for ${u.fullName} (${u.email})? They will be able to log in normally again.`,
      note: nextSuspended
        ? 'All of their ledger accounts and journal vouchers remain safely preserved in the database.'
        : 'Their previous accounts, vouchers, and settings remain intact.',
      confirmText: nextSuspended ? 'Suspend User' : 'Reactivate User',
      variant: nextSuspended ? 'danger' : 'success',
      onConfirm: () =>
        runAdminAction(
          nextSuspended ? `Suspending ${u.fullName}...` : `Reactivating ${u.fullName}...`,
          () => API.put(`/admin/users/${u._id}/status`, { isSuspended: nextSuspended })
        ),
    });
  };

  const requestToggleLock = (u) => {
    const nextLock = !u.systemLock;
    setConfirmState({
      open: true,
      title: nextLock ? 'Lock User Ledger Postings' : 'Unlock User Ledger Postings',
      message: nextLock
        ? `Enable Global System Lock for ${u.fullName}? They can still log in and view reports, but all new journal postings will be blocked.`
        : `Remove Global System Lock for ${u.fullName}? They will be able to post journal vouchers again.`,
      note: 'Ledger Lock is a non-destructive read-only safeguard.',
      confirmText: nextLock ? 'Lock Ledger' : 'Unlock Ledger',
      variant: nextLock ? 'warning' : 'info',
      onConfirm: () =>
        runAdminAction(
          nextLock ? `Locking ${u.fullName}'s ledger...` : `Unlocking ${u.fullName}'s ledger...`,
          () => API.put(`/admin/users/${u._id}/status`, { systemLock: nextLock })
        ),
    });
  };

  const requestChangePlan = (u, nextPlan) => {
    const currentPlan = u.plan || 'free';
    if (nextPlan === currentPlan) return;

    const PLAN_NAMES = {
      free: 'V1 Free (Core)',
      beta: 'V2 Beta (Early Access)',
      pro: 'V2 Pro (Full Access)',
    };

    const isUpgrade = nextPlan !== 'free';

    setConfirmState({
      open: true,
      title: `Change Plan to ${PLAN_NAMES[nextPlan]}`,
      message: `Switch ${u.fullName} (${u.email}) from ${PLAN_NAMES[currentPlan]} to ${PLAN_NAMES[nextPlan]}?`,
      note: isUpgrade
        ? 'They will immediately gain access to V2 Pro / Beta features across the platform.'
        : 'V2 Pro features will show as locked with a PRO badge on their account until upgraded again.',
      confirmText: `Set ${nextPlan.toUpperCase()}`,
      variant: isUpgrade ? 'info' : 'warning',
      onConfirm: () =>
        runAdminAction(`Updating ${u.fullName}'s plan to ${PLAN_NAMES[nextPlan]}...`, () =>
          API.put(`/admin/users/${u._id}/plan`, { plan: nextPlan })
        ),
    });
  };

  const requestDeleteUser = (u) => {
    setConfirmState({
      open: true,
      title: 'Permanently Delete User & Ledger Data',
      message: `Are you sure you want to permanently delete ${u.fullName} (${u.email})?`,
      note: `This will irreversibly remove the user profile, ${u.accountCount} Chart of Accounts record(s), ${u.totalVoucherCount} journal voucher(s), and ${u.fiscalYearCount} fiscal year configuration(s). This cannot be undone.`,
      confirmText: 'Delete Permanently',
      variant: 'danger',
      onConfirm: () =>
        runAdminAction(`Removing ${u.fullName} and associated records...`, () =>
          API.delete(`/admin/users/${u._id}`)
        ),
    });
  };

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    return list.filter((u) => {
      const q = searchTerm.trim().toLowerCase();
      if (q) {
        const matchName = String(u.fullName || '').toLowerCase().includes(q);
        const matchEmail = String(u.email || '').toLowerCase().includes(q);
        if (!matchName && !matchEmail) return false;
      }
      if (planFilter !== 'ALL' && (u.plan || 'free') !== planFilter) {
        return false;
      }
      if (statusFilter === 'ACTIVE') return u.isVerified && !u.isSuspended;
      if (statusFilter === 'PENDING_OTP') return !u.isVerified;
      if (statusFilter === 'ONBOARDING') return u.isVerified && !u.isOnboarded;
      if (statusFilter === 'SUSPENDED') return u.isSuspended;
      return true;
    });
  }, [data?.users, searchTerm, statusFilter, planFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, planFilter, pageSize]);

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  const handleExportExcel = () => {
    if (!filteredUsers.length) return;
    const rows = filteredUsers.map((u) => ({
      'Full Name': u.fullName,
      Email: u.email,
      Role: u.role === 'superadmin' ? 'Super Admin' : 'Treasury Member',
      Plan: u.role === 'superadmin' ? 'V2 Pro (Unrestricted)' : u.plan === 'pro' ? 'V2 Pro' : u.plan === 'beta' ? 'V2 Beta' : 'V1 Free',
      Verified: u.isVerified ? 'Yes' : 'Pending OTP',
      Onboarded: u.isOnboarded ? 'Yes' : 'Pending Setup',
      Status: u.isSuspended ? 'Suspended' : 'Active',
      'Ledger Lock': u.systemLock ? 'Locked' : 'Open',
      Currency: u.reportingCurrency,
      'Accounts Count': u.accountCount,
      'Posted Vouchers': u.postedVoucherCount,
      'Draft Vouchers': u.draftVoucherCount,
      'Fiscal Years': u.fiscalYearCount,
      Joined: formatDate(u.createdAt),
      'Last Login': formatDateTime(u.lastLoginAt),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Platform Users');
    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Treasury_Intelligence_Users_Metadata_${dateStamp}.xlsx`);
  };

  if (loading) {
    return (
      <LoadingScreen
        message="Loading Super Admin Console..."
        submessage="Aggregating platform health, security states, and user metadata..."
      />
    );
  }

  const kpis = data?.kpis || {};
  const health = data?.systemHealth || {};

  const cardBg = isDarkMode
    ? 'bg-slate-900 border-slate-800'
    : 'bg-white border-slate-200 shadow-sm';
  const subText = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const borderCol = isDarkMode ? 'border-slate-800' : 'border-slate-200';

  const filterPills = [
    { id: 'ALL', label: 'All', count: kpis.totalUsers || 0 },
    {
      id: 'ACTIVE',
      label: 'Active',
      count: (data?.users || []).filter((u) => u.isVerified && !u.isSuspended).length,
    },
    { id: 'PENDING_OTP', label: 'Pending OTP', count: kpis.pendingVerification || 0 },
    { id: 'ONBOARDING', label: 'Pending Setup', count: kpis.pendingOnboarding || 0 },
    { id: 'SUSPENDED', label: 'Suspended', count: kpis.suspendedUsers || 0 },
  ];

  return (
    <section className="animate-in fade-in duration-500 space-y-6 pb-8">
      {actionLoading && (
        <LoadingScreen
          message={actionMessage || 'Applying Administrative Action...'}
          submessage="Updating platform state in MongoDB Atlas..."
        />
      )}

      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] font-bold uppercase tracking-widest mb-2 ${
            isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-600'
          }`}>
            <Crown size={12} className="text-blue-500" />
            Super Admin Oversight · Metadata &amp; Health Only
          </div>
          <h2 className={`text-2xl font-bold tracking-tight ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
            Platform Control Center
          </h2>
          <p className={`text-sm mt-1 ${subText}`}>
            Monitor system health, manage user verification &amp; access, and keep all personal financial balances strictly private.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!filteredUsers.length}
            className={`px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all disabled:opacity-40 ${
              isDarkMode
                ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300'
                : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Download size={14} />
            Export Metadata (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => {
              fetchOverview(true);
              fetchRevenue();
              fetchAnnouncements();
              fetchFeedbackInbox(false);
            }}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      {/* ADMIN SECTION TABS */}
      <div className={`flex flex-wrap sm:inline-flex gap-1 p-1 rounded-2xl border ${cardBg}`}>
        <button
          type="button"
          onClick={() => setAdminTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            adminTab === 'overview'
              ? 'bg-blue-600 text-white'
              : isDarkMode
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users size={14} />
          Users &amp; Health
        </button>

        <button
          type="button"
          onClick={() => {
            setAdminTab('revenue');
            fetchRevenue();
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            adminTab === 'revenue'
              ? 'bg-blue-600 text-white'
              : isDarkMode
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Banknote size={14} />
          Revenue &amp; Payments
          {(revenueData?.kpis?.pendingCount || 0) > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                adminTab === 'revenue' ? 'bg-white/20 text-white' : 'bg-amber-500 text-slate-950'
              }`}
            >
              {revenueData.kpis.pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setAdminTab('announcements');
            fetchAnnouncements();
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            adminTab === 'announcements'
              ? 'bg-blue-600 text-white'
              : isDarkMode
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Megaphone size={14} />
          Announcements
        </button>

        <button
          type="button"
          onClick={() => {
            setAdminTab('feedback');
            fetchFeedbackInbox(true);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
            adminTab === 'feedback'
              ? 'bg-blue-600 text-white'
              : isDarkMode
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MessageSquare size={14} />
          Feedback &amp; Complaints
          {(feedbackInbox.summary?.openCount || 0) > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                adminTab === 'feedback'
                  ? 'bg-white/20 text-white'
                  : 'bg-blue-600 text-white'
              }`}
            >
              {feedbackInbox.summary.openCount}
            </span>
          )}
        </button>
      </div>

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] uppercase tracking-wider font-black opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {adminTab === 'overview' && (
      <>
      {/* PRIVACY & SYSTEM HEALTH STRIP */}
      <div className={`rounded-2xl border p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 ${cardBg}`}>
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <Database size={18} />
          </div>
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>MongoDB Atlas</p>
            <p className="text-xs font-bold flex items-center gap-1.5 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  health.mongoConnected ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              {health.mongoState || 'Unknown'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <Mail size={18} />
          </div>
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>OTP Email Delivery</p>
            <p className="text-xs font-bold mt-0.5">
              {health.smtpConfigured ? 'SMTP Configured' : 'Console Fallback Only'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
            isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <Activity size={18} />
          </div>
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>API Uptime</p>
            <p className="text-xs font-bold font-mono mt-0.5">
              {formatUptime(health.uptimeSeconds)} · <span className="uppercase">{health.nodeEnv}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
            isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <ShieldCheck size={18} />
          </div>
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Privacy Shield</p>
            <p className="text-xs font-bold mt-0.5">
              Balances &amp; Ledgers Private
            </p>
          </div>
        </div>
      </div>

      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-2">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Registered Users</p>
            <Users size={16} className="text-slate-400" />
          </div>
          <p className={`text-3xl font-bold font-mono ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
            {kpis.totalUsers || 0}
          </p>
          <p className={`text-[11px] font-medium mt-2 ${subText}`}>
            {kpis.freeUsers || 0} Free · {kpis.betaUsers || 0} Beta · {kpis.proUsers || 0} Pro
          </p>
        </div>

        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-2">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Verified &amp; Onboarded</p>
            <UserCheck size={16} className="text-slate-400" />
          </div>
          <p className={`text-3xl font-bold font-mono ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
            {kpis.onboardedUsers || 0}
          </p>
          <p className={`text-[11px] font-medium mt-2 ${subText}`}>
            {kpis.verifiedUsers || 0} OTP Verified · {kpis.totalAccounts || 0} Total Accounts
          </p>
        </div>

        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-2">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Pending OTP / Setup</p>
            <Clock size={16} className="text-slate-400" />
          </div>
          <p className={`text-3xl font-bold font-mono ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
            {(kpis.pendingVerification || 0) + (kpis.pendingOnboarding || 0)}
          </p>
          <p className={`text-[11px] font-medium mt-2 ${subText}`}>
            {kpis.pendingVerification || 0} Unverified · {kpis.pendingOnboarding || 0} Awaiting Onboarding
          </p>
        </div>

        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-2">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Platform Vouchers</p>
            <FileSpreadsheet size={16} className="text-slate-400" />
          </div>
          <p className={`text-3xl font-bold font-mono ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
            {kpis.postedVouchers || 0}
          </p>
          <p className={`text-[11px] font-medium mt-2 ${subText}`}>
            Posted · {kpis.draftVouchers || 0} Drafts · {kpis.suspendedUsers || 0} Suspended
          </p>
        </div>
      </div>

      {/* USER DIRECTORY TABLE */}
      <div className={`rounded-3xl border overflow-hidden ${cardBg}`}>
        {/* Toolbar */}
        <div className={`p-5 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${borderCol}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            {filterPills.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1.5 ${
                  statusFilter === pill.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : isDarkMode
                    ? 'bg-slate-950/70 text-slate-400 hover:text-white border border-slate-800'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                    statusFilter === pill.id
                      ? 'bg-white/20 text-white'
                      : isDarkMode
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-white text-slate-700'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 w-full lg:w-auto">
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              title="Filter by plan tier"
              className={`px-3 py-2 rounded-xl border text-xs font-semibold outline-none transition-all ${
                isDarkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-blue-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-500'
              }`}
            >
              <option value="ALL">All Plans ({kpis.totalUsers || 0})</option>
              <option value="free">V1 Free ({kpis.freeUsers || 0})</option>
              <option value="beta">V2 Beta ({kpis.betaUsers || 0})</option>
              <option value="pro">V2 Pro ({kpis.proUsers || 0})</option>
            </select>

            <div className="relative flex-1 lg:w-64">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name or email..."
                className={`w-full pl-9 pr-4 py-2 rounded-xl border text-xs outline-none transition-all ${
                  isDarkMode
                    ? 'bg-slate-950 border-slate-800 text-slate-200 placeholder:text-slate-500 focus:border-blue-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-blue-500'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className={`border-b ${borderCol}`}>
                <th className={`px-5 py-3.5 text-[10px] font-semibold uppercase tracking-wider ${subText}`}>
                  User Account
                </th>
                <th className={`px-5 py-3.5 text-[10px] font-semibold uppercase tracking-wider ${subText}`}>
                  Plan / Version
                </th>
                <th className={`px-5 py-3.5 text-[10px] font-semibold uppercase tracking-wider ${subText}`}>
                  Verification &amp; Status
                </th>
                <th className={`px-5 py-3.5 text-[10px] font-semibold uppercase tracking-wider ${subText}`}>
                  Ledger Footprint (Counts Only)
                </th>
                <th className={`px-5 py-3.5 text-[10px] font-semibold uppercase tracking-wider ${subText}`}>
                  Joined / Last Login
                </th>
                <th className={`px-5 py-3.5 text-[10px] font-semibold uppercase tracking-wider text-right ${subText}`}>
                  Admin Controls
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`px-6 py-12 text-center text-sm ${subText}`}>
                    No user accounts match the current filter.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((u) => {
                  const isSuper = u.role === 'superadmin';
                  const isSelf =
                    currentUserEmail &&
                    String(u.email).toLowerCase() === String(currentUserEmail).toLowerCase();

                  return (
                    <tr
                      key={u._id}
                      className={`border-b last:border-0 transition-colors ${
                        isDarkMode
                          ? 'border-slate-800/60 hover:bg-slate-800/30'
                          : 'border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      {/* User Identity */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 border ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-slate-200'
                                : 'bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                          >
                            {(u.fullName || u.email || 'U').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className={`text-xs font-bold truncate ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                                {u.fullName}
                              </p>
                              {isSuper && (
                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider ${
                                  isDarkMode ? 'bg-slate-950 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
                                }`}>
                                  <Crown size={9} className="text-blue-500" /> Super Admin
                                </span>
                              )}
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 text-[9px] font-bold uppercase">
                                  You
                                </span>
                              )}
                            </div>
                            <p className={`text-[11px] font-mono truncate ${subText}`}>{u.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* Plan / Version Switcher */}
                      <td className="px-5 py-4">
                        {isSuper ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/15 border border-blue-500/30 text-blue-500 text-[10px] font-bold uppercase tracking-wider">
                              V2 Pro · All Access
                            </span>
                            <p className={`text-[10px] ${subText}`}>Unrestricted</p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <select
                              value={u.plan || 'free'}
                              onChange={(e) => requestChangePlan(u, e.target.value)}
                              title="Switch user plan tier (V1 Free / V2 Beta / V2 Pro)"
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold outline-none cursor-pointer transition-all ${
                                u.plan === 'pro' || u.plan === 'beta'
                                  ? 'bg-blue-600/10 border-blue-500/30 text-blue-500'
                                  : isDarkMode
                                  ? 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              <option value="free">V1 Free</option>
                              <option value="beta">V2 Beta</option>
                              <option value="pro">V2 Pro</option>
                            </select>
                            {u.planExpiresAt && (u.plan === 'pro' || u.plan === 'beta') && (
                              <p
                                className={`text-[10px] font-mono ${
                                  new Date(u.planExpiresAt) < new Date()
                                    ? 'text-rose-500 font-bold'
                                    : subText
                                }`}
                              >
                                {new Date(u.planExpiresAt) < new Date()
                                  ? `Expired ${formatDate(u.planExpiresAt)}`
                                  : `Expires ${formatDate(u.planExpiresAt)}`}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Verification & Account State */}
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-1.5">
                          {u.isSuspended ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-slate-500/10 text-rose-500 border border-slate-500/20">
                              Suspended
                            </span>
                          ) : u.isVerified ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-slate-500/10 text-emerald-500 border border-slate-500/20">
                              Verified
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-slate-500/10 text-amber-500 border border-slate-500/20">
                              Pending OTP
                            </span>
                          )}

                          {u.isOnboarded ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-500/10 text-slate-400">
                              Onboarded
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-500/15 text-slate-400">
                              Pending Setup
                            </span>
                          )}

                          {u.systemLock && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-500/10 text-amber-500">
                              <Lock size={10} /> Locked
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Metadata Footprint */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono">
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-slate-300'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {u.accountCount} Accts
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-slate-300'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {u.postedVoucherCount} Posted
                          </span>
                          {u.draftVoucherCount > 0 && (
                            <span
                              className={`px-2 py-0.5 rounded-md border ${
                                isDarkMode
                                  ? 'bg-slate-950 border-slate-800 text-slate-400'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {u.draftVoucherCount} Draft
                            </span>
                          )}
                          <span className={`text-[10px] font-bold ${subText}`}>
                            {u.reportingCurrency}
                          </span>
                        </div>
                      </td>

                      {/* Dates */}
                      <td className="px-5 py-4 text-[11px]">
                        <p className={isDarkMode ? 'text-slate-200 font-semibold' : 'text-slate-800 font-semibold'}>
                          Joined: {formatDate(u.createdAt)}
                        </p>
                        <p className={`mt-0.5 ${subText}`}>
                          Last Login: {formatDateTime(u.lastLoginAt)}
                        </p>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {!u.isVerified && (
                            <button
                              type="button"
                              onClick={() => requestManualVerify(u)}
                              title="Manually approve OTP verification"
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all"
                            >
                              <KeyRound size={11} />
                              Verify
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => requestToggleLock(u)}
                            title={u.systemLock ? 'Unlock ledger postings' : 'Lock ledger postings'}
                            className={`p-1.5 rounded-lg border transition-all ${
                              u.systemLock
                                ? 'border-amber-500/40 bg-slate-500/10 text-amber-500 hover:bg-amber-500/25'
                                : isDarkMode
                                ? 'border-slate-800 bg-slate-950 text-slate-400 hover:text-amber-400 hover:border-amber-500/40'
                                : 'border-slate-200 bg-white text-slate-500 hover:text-amber-600'
                            }`}
                          >
                            {u.systemLock ? <Unlock size={14} /> : <Lock size={14} />}
                          </button>

                          {!isSuper && !isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() => requestToggleSuspend(u)}
                                title={u.isSuspended ? 'Reactivate user' : 'Suspend user'}
                                className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all ${
                                  u.isSuspended
                                    ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-500/40 hover:text-rose-400'
                                }`}
                              >
                                {u.isSuspended ? (
                                  <>
                                    <UserCheck size={11} /> Restore
                                  </>
                                ) : (
                                  <>
                                    <UserX size={11} /> Suspend
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => requestDeleteUser(u)}
                                title="Permanently delete user and all ledger data"
                                className={`p-1.5 rounded-lg border transition-all ${
                                  isDarkMode
                                    ? 'border-slate-800 bg-slate-950 text-slate-400 hover:text-rose-400 hover:border-rose-500/40'
                                    : 'border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-300'
                                }`}
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}

                          {isSuper && (
                            <span
                              className={`text-[10px] font-mono px-2 py-1 rounded-lg ${
                                isDarkMode ? 'bg-slate-950 text-slate-500' : 'bg-slate-100 text-slate-400'
                              }`}
                              title="Super Admin accounts cannot be suspended or deleted"
                            >
                              Protected
                            </span>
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

        {/* Pagination */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredUsers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[5, 10, 25]}
          itemLabel="users"
          isDarkMode={isDarkMode}
        />
      </div>
      </>
      )}

      {/* REVENUE & PAYMENTS TAB */}
      {adminTab === 'revenue' && (
        <AdminRevenuePanel
          isDarkMode={isDarkMode}
          revenueData={revenueData}
          users={data?.users || []}
          onRefreshAll={refreshAllAdminData}
          onNotify={(type, text) => setFeedback({ type, text })}
          setActionLoading={setActionLoading}
          setActionMessage={setActionMessage}
        />
      )}

      {/* PLATFORM ANNOUNCEMENTS TAB */}
      {adminTab === 'announcements' && (
        <AdminAnnouncementsPanel
          isDarkMode={isDarkMode}
          announcements={announcementsList}
          onRefresh={fetchAnnouncements}
          onNotify={(type, text) => setFeedback({ type, text })}
          setActionLoading={setActionLoading}
          setActionMessage={setActionMessage}
        />
      )}

      {/* USER FEEDBACK & COMPLAINTS INBOX TAB */}
      {adminTab === 'feedback' && (
        <div className="space-y-5">
          {/* 4 Feedback KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Total Submissions</p>
              <p className={`text-2xl font-bold font-mono mt-1.5 ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                {feedbackInbox.summary?.total || 0}
              </p>
            </div>
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Open / Unreviewed</p>
              <p className="text-2xl font-bold font-mono mt-1.5 text-amber-500">
                {feedbackInbox.summary?.openCount || 0}
              </p>
            </div>
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Bugs &amp; Complaints</p>
              <p className="text-2xl font-bold font-mono mt-1.5 text-rose-500">
                {feedbackInbox.summary?.bugOrComplaintCount || 0}
              </p>
            </div>
            <div className={`p-5 rounded-2xl border ${cardBg}`}>
              <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Resolved</p>
              <p className="text-2xl font-bold font-mono mt-1.5 text-emerald-500">
                {feedbackInbox.summary?.resolvedCount || 0}
              </p>
            </div>
          </div>

          {/* Filters & Search Bar */}
          <div className={`p-4 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-3 ${cardBg}`}>
            <div className="relative flex-1 max-w-md">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={fbSearch}
                onChange={(e) => setFbSearch(e.target.value)}
                placeholder="Search by sender email, name, subject, or module..."
                className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none ${
                  isDarkMode
                    ? 'bg-slate-950 border-slate-800 text-white focus:border-blue-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600 focus:bg-white'
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={fbStatusFilter}
                onChange={(e) => setFbStatusFilter(e.target.value)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${
                  isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="ALL">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Reviewed">Reviewed</option>
                <option value="Resolved">Resolved</option>
              </select>

              <select
                value={fbCategoryFilter}
                onChange={(e) => setFbCategoryFilter(e.target.value)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${
                  isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="ALL">All Types</option>
                <option value="Bug / Issue">Bug / Issue</option>
                <option value="Complaint">Complaint</option>
                <option value="Feature Suggestion">Feature Suggestion</option>
                <option value="General Feedback">General Feedback</option>
              </select>
            </div>
          </div>

          {/* Feedback List */}
          {feedbackLoading ? (
            <div className={`p-10 rounded-2xl border text-center text-xs ${cardBg} ${subText}`}>
              Loading user feedback &amp; complaints...
            </div>
          ) : filteredFeedback.length === 0 ? (
            <div className={`p-12 rounded-2xl border text-center space-y-2 ${cardBg}`}>
              <MessageSquare size={26} className="mx-auto text-slate-400" />
              <p className="text-sm font-bold">No matching feedback yet</p>
              <p className={`text-xs ${subText}`}>
                Submissions from your users (with their verified email address) will appear right here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredFeedback.map((item) => {
                const statusBadge =
                  item.status === 'Resolved'
                    ? isDarkMode
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : item.status === 'Reviewed'
                    ? isDarkMode
                      ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                    : isDarkMode
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    : 'bg-amber-50 text-amber-700 border-amber-200';

                const catBadge =
                  item.category === 'Bug / Issue' || item.category === 'Complaint'
                    ? isDarkMode
                      ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                    : isDarkMode
                    ? 'bg-slate-950 text-slate-300 border-slate-800'
                    : 'bg-slate-100 text-slate-700 border-slate-200';

                return (
                  <div key={item._id} className={`p-5 rounded-2xl border space-y-4 ${cardBg}`}>
                    {/* Header Row: Sender Email & Badges */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${statusBadge}`}>
                            {item.status}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${catBadge}`}>
                            {item.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-mono ${
                              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            {item.module || 'General'}
                          </span>
                          <span className={`text-[11px] flex items-center gap-1 ${subText}`}>
                            <Clock size={11} />
                            {formatDateTime(item.createdAt)}
                          </span>
                        </div>

                        <h4 className={`text-sm font-bold ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                          {item.subject}
                        </h4>
                      </div>

                      {/* Sender Identity & Clickable Email */}
                      <div
                        className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-3 shrink-0 ${
                          isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className={`text-xs font-bold truncate ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                            {item.senderName}
                            <span className="ml-1.5 text-[9px] uppercase font-mono text-slate-500">
                              ({item.senderPlan || 'free'})
                            </span>
                          </p>
                          <a
                            href={`mailto:${item.senderEmail}?subject=${encodeURIComponent(`Re: ${item.subject} — Treasury Intelligence`)}`}
                            className="text-[11px] font-mono text-blue-600 hover:underline flex items-center gap-1 mt-0.5"
                            title="Reply via email"
                          >
                            <Mail size={11} />
                            {item.senderEmail}
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyEmail(item._id, item.senderEmail)}
                          className={`p-1.5 rounded-lg border transition-all ${
                            isDarkMode
                              ? 'border-slate-800 text-slate-400 hover:text-white'
                              : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900'
                          }`}
                          title="Copy sender email"
                        >
                          {copiedId === item._id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                        </button>
                      </div>
                    </div>

                    {/* Message Body */}
                    <p
                      className={`text-xs leading-relaxed whitespace-pre-wrap p-3.5 rounded-xl border ${
                        isDarkMode
                          ? 'bg-slate-950/70 border-slate-800/80 text-slate-300'
                          : 'bg-slate-50 border-slate-200/80 text-slate-700'
                      }`}
                    >
                      {item.message}
                    </p>

                    {/* Admin Note & Status Controls */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <input
                        type="text"
                        value={noteDrafts[item._id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [item._id]: e.target.value }))
                        }
                        placeholder="Optional response / note (visible to user in My Submissions)..."
                        className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${
                          isDarkMode
                            ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-blue-500'
                            : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-blue-600 focus:bg-white'
                        }`}
                      />

                      <div className="flex items-center gap-2 shrink-0">
                        {item.status !== 'Reviewed' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateFeedbackStatus(item, 'Reviewed')}
                            className={`px-3 py-2 rounded-xl border text-[11px] font-bold transition-all ${
                              isDarkMode
                                ? 'border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            Mark Reviewed
                          </button>
                        )}
                        {item.status !== 'Resolved' ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateFeedbackStatus(item, 'Resolved')}
                            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition-all"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpdateFeedbackStatus(item, 'Open')}
                            className={`px-3 py-2 rounded-xl border text-[11px] font-bold transition-all ${
                              isDarkMode
                                ? 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Custom Branded Confirmation Modal */}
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
    </section>
  );
};

export default SuperAdminConsole;
