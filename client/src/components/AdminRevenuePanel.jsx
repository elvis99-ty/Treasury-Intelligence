import React, { useState, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import {
  Banknote,
  TrendingUp,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Plus,
  Landmark,
  Search,
  Download,
  Image as ImageIcon,
  RotateCcw,
  X,
  Save,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';

const fmtNaira = (n) =>
  `₦${(Number(n) || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
};

const AdminRevenuePanel = ({
  isDarkMode = false,
  revenueData,
  users = [],
  onRefreshAll,
  onNotify,
  setActionLoading,
  setActionMessage,
}) => {
  const kpis = revenueData?.kpis || {};
  const payments = revenueData?.payments || [];
  const serverSettings = revenueData?.settings || {};

  // Search & Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [cycleFilter, setCycleFilter] = useState('ALL');

  // Pending note drafts
  const [noteDrafts, setNoteDrafts] = useState({});

  // Receipt lightbox modal
  const [previewImage, setPreviewImage] = useState(null);

  // Manual Payment modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    userId: '',
    amount: String(serverSettings.monthlyPrice || 5000),
    targetPlan: 'pro',
    billingCycle: 'monthly',
    senderBank: '',
    transferReference: '',
    adminNote: '',
  });

  // Victechnologies Bank & Pricing Settings collapsible drawer
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    bankName: serverSettings.bankName || '',
    accountName: serverSettings.accountName || 'Victechnologies',
    accountNumber: serverSettings.accountNumber || '',
    monthlyPrice: String(serverSettings.monthlyPrice || 5000),
    annualPrice: String(serverSettings.annualPrice || 50000),
    whatsappNumber: serverSettings.whatsappNumber || '',
  });

  // Sync settings form when panel opens
  const toggleSettingsPanel = () => {
    if (!settingsOpen) {
      setSettingsForm({
        bankName: serverSettings.bankName || '',
        accountName: serverSettings.accountName || 'Victechnologies',
        accountNumber: serverSettings.accountNumber || '',
        monthlyPrice: String(serverSettings.monthlyPrice || 5000),
        annualPrice: String(serverSettings.annualPrice || 50000),
        whatsappNumber: serverSettings.whatsappNumber || '',
      });
    }
    setSettingsOpen((v) => !v);
  };

  // Confirmation modal
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    note: '',
    confirmText: 'Confirm',
    variant: 'info',
    onConfirm: null,
  });

  const pendingPayments = useMemo(
    () => payments.filter((p) => p.status === 'Pending'),
    [payments]
  );

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (cycleFilter !== 'ALL' && p.billingCycle !== cycleFilter) return false;
      if (!q) return true;
      return (
        String(p.customerName || '').toLowerCase().includes(q) ||
        String(p.customerEmail || '').toLowerCase().includes(q) ||
        String(p.receiptNumber || '').toLowerCase().includes(q) ||
        String(p.transferReference || '').toLowerCase().includes(q) ||
        String(p.senderName || '').toLowerCase().includes(q)
      );
    });
  }, [payments, search, statusFilter, cycleFilter]);

  const runAction = async (label, fn) => {
    setConfirmState((prev) => ({ ...prev, open: false, onConfirm: null }));
    setActionMessage(label);
    setActionLoading(true);
    try {
      const res = await fn();
      onNotify('success', res?.data?.message || 'Completed successfully.');
      await onRefreshAll();
    } catch (err) {
      onNotify('error', err.response?.data?.message || 'Action failed.');
    } finally {
      setActionLoading(false);
      setActionMessage('');
    }
  };

  const handleSaveBillingSettings = (e) => {
    e.preventDefault();
    runAction('Saving Victechnologies Billing Settings...', () =>
      API.put('/admin/billing-settings', {
        bankName: settingsForm.bankName,
        accountName: settingsForm.accountName,
        accountNumber: settingsForm.accountNumber,
        monthlyPrice: parseFloat(settingsForm.monthlyPrice) || 0,
        annualPrice: parseFloat(settingsForm.annualPrice) || 0,
        whatsappNumber: settingsForm.whatsappNumber,
      })
    );
  };

  const handleRecordManualPayment = (e) => {
    e.preventDefault();
    if (!manualForm.userId) {
      onNotify('error', 'Please select a user to upgrade.');
      return;
    }
    setManualOpen(false);
    runAction('Recording Payment & Activating Pro...', () =>
      API.post('/admin/payments/record', {
        ...manualForm,
        amount: parseFloat(manualForm.amount) || 0,
      })
    );
  };

  const handleExportExcel = () => {
    const rows = filteredPayments.map((p) => ({
      'Receipt #': p.receiptNumber,
      Date: fmtDate(p.verifiedAt || p.createdAt),
      'Customer Name': p.customerName,
      'Customer Email': p.customerEmail,
      Plan: `V2 ${(p.targetPlan || 'pro').toUpperCase()}`,
      'Billing Cycle': p.billingCycle,
      'Payment Method': p.paymentMethod,
      'Sender Name': p.senderName || '—',
      'Sender Bank': p.senderBank || '—',
      Reference: p.transferReference || '—',
      'Amount (₦)': Number(p.amount) || 0,
      Status: p.status,
      'Valid Until': p.coverageEnd ? fmtDate(p.coverageEnd) : p.billingCycle === 'lifetime' ? 'Lifetime' : '—',
      'Verified By': p.verifiedBy || '—',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Victech_Revenue');
    XLSX.writeFile(wb, `Victech_Treasury_Revenue_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onNotify('success', `Exported ${rows.length} payment record(s) to Excel.`);
  };

  const cardBg = isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs';
  const subText = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const titleText = isDarkMode ? 'text-white' : 'text-slate-900';
  const inputCls = isDarkMode
    ? 'bg-slate-950 border-slate-800 text-white focus:border-blue-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600 focus:bg-white';

  const statusPill = (status) => {
    if (status === 'Paid') {
      return isDarkMode
        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (status === 'Pending') {
      return isDarkMode
        ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
        : 'bg-amber-50 text-amber-700 border-amber-200';
    }
    return isDarkMode
      ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
      : 'bg-rose-50 text-rose-700 border-rose-200';
  };

  const nonAdminUsers = users.filter((u) => u.role !== 'superadmin');

  return (
    <div className="space-y-5">
      {/* 4 FOUNDER REVENUE KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Total Revenue</p>
            <Banknote size={16} className="text-slate-400" />
          </div>
          <p className={`text-2xl font-bold font-mono ${titleText}`}>{fmtNaira(kpis.totalRevenue)}</p>
          <p className={`text-[11px] mt-1 ${subText}`}>
            {kpis.paidCount || 0} confirmed payment{(kpis.paidCount || 0) === 1 ? '' : 's'}
          </p>
        </div>

        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>This Month</p>
            <TrendingUp size={16} className="text-emerald-500" />
          </div>
          <p className="text-2xl font-bold font-mono text-emerald-600">{fmtNaira(kpis.thisMonthRevenue)}</p>
          <p className={`text-[11px] mt-1 ${subText}`}>Last month: {fmtNaira(kpis.lastMonthRevenue)}</p>
        </div>

        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Monthly Run-Rate (MRR)</p>
            <Clock size={16} className="text-slate-400" />
          </div>
          <p className={`text-2xl font-bold font-mono ${titleText}`}>{fmtNaira(kpis.mrr)}</p>
          <p className={`text-[11px] mt-1 ${subText}`}>Active recurring pace</p>
        </div>

        <div className={`p-5 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${subText}`}>Active Paid Users</p>
            <Users size={16} className="text-slate-400" />
          </div>
          <p className={`text-2xl font-bold font-mono ${titleText}`}>{kpis.activePaidUsers || 0}</p>
          <p className={`text-[11px] mt-1 ${subText}`}>
            {kpis.expiringSoonCount || 0} expiring ≤ 7d · {kpis.pendingCount || 0} pending proof
          </p>
        </div>
      </div>

      {/* ACTION BAR + VICTECHNOLOGIES BANK & PRICING SETTINGS */}
      <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggleSettingsPanel}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
              isDarkMode
                ? 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-700'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Landmark size={14} className="text-blue-600" />
            Victechnologies Bank &amp; Pro Pricing
            {settingsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                isDarkMode
                  ? 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Download size={14} />
              Export Revenue (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => {
                setManualForm((prev) => ({
                  ...prev,
                  amount: String(serverSettings.monthlyPrice || 5000),
                }));
                setManualOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
            >
              <Plus size={14} />
              Record Payment &amp; Upgrade
            </button>
          </div>
        </div>

        {/* Collapsible Bank Details & Pricing Editor */}
        {settingsOpen && (
          <form
            onSubmit={handleSaveBillingSettings}
            className={`p-5 border-t space-y-4 ${
              isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <p className={`text-xs ${subText}`}>
              These details appear inside every Free user&apos;s <strong>Upgrade to V2 Pro</strong> modal so they know exactly where to transfer.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={settingsForm.bankName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, bankName: e.target.value })}
                  placeholder="e.g. GTBank / Moniepoint / Zenith"
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  value={settingsForm.accountName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, accountName: e.target.value })}
                  placeholder="Victechnologies"
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={settingsForm.accountNumber}
                  onChange={(e) => setSettingsForm({ ...settingsForm, accountNumber: e.target.value })}
                  placeholder="10-digit NUBAN"
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Monthly Pro Price (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={settingsForm.monthlyPrice}
                  onChange={(e) => setSettingsForm({ ...settingsForm, monthlyPrice: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Annual Pro Price (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={settingsForm.annualPrice}
                  onChange={(e) => setSettingsForm({ ...settingsForm, annualPrice: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Optional WhatsApp Support #
                </label>
                <input
                  type="text"
                  value={settingsForm.whatsappNumber}
                  onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                  placeholder="e.g. 2348012345678"
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Save size={13} /> Save Billing Details
              </button>
            </div>
          </form>
        )}
      </div>

      {/* PENDING USER PAYMENT PROOFS QUEUE */}
      {pendingPayments.length > 0 && (
        <div
          className={`p-5 rounded-2xl border space-y-4 ${
            isDarkMode ? 'bg-slate-900 border-amber-500/30' : 'bg-white border-amber-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className={`text-sm font-bold ${titleText}`}>
                Pending Bank Transfers Awaiting Verification ({pendingPayments.length})
              </h3>
              <p className={`text-xs ${subText}`}>
                Confirm the credit alert in Victechnologies&apos; bank app, then click Confirm &amp; Activate Pro.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {pendingPayments.map((p) => (
              <div
                key={p._id}
                className={`p-4 rounded-xl border space-y-3 ${
                  isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-600">{p.receiptNumber}</span>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${statusPill('Pending')}`}>
                        Pending Verification
                      </span>
                      <span className={`text-[11px] capitalize ${subText}`}>
                        V2 Pro · {p.billingCycle} ({p.durationDays}d)
                      </span>
                    </div>
                    <p className={`text-xs font-bold ${titleText}`}>
                      {p.customerName} <span className={`font-mono font-normal ${subText}`}>({p.customerEmail})</span>
                    </p>
                    <p className={`text-[11px] ${subText}`}>
                      Sender: <strong className={titleText}>{p.senderName || '—'}</strong>
                      {p.senderBank ? ` (${p.senderBank})` : ''} · Ref:{' '}
                      <span className="font-mono">{p.transferReference || 'Not provided'}</span> · Submitted{' '}
                      {fmtDate(p.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`text-lg font-bold font-mono ${titleText}`}>{fmtNaira(p.amount)}</span>
                    {p.proofImage && (
                      <button
                        type="button"
                        onClick={() => setPreviewImage(p.proofImage)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${
                          isDarkMode
                            ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <ImageIcon size={13} /> View Receipt
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                  <input
                    type="text"
                    value={noteDrafts[p._id] || ''}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [p._id]: e.target.value }))}
                    placeholder="Optional note (e.g. bank alert confirmed, or reason if declining)..."
                    className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Decline Proof ${p.receiptNumber}?`,
                          message: `Decline ${p.customerName}'s ${fmtNaira(p.amount)} payment proof? They will remain on Free and see your note in My Payments.`,
                          confirmText: 'Decline Proof',
                          variant: 'danger',
                          onConfirm: () =>
                            runAction('Declining payment proof...', () =>
                              API.put(`/admin/payments/${p._id}/decline`, {
                                adminNote: noteDrafts[p._id] || '',
                              })
                            ),
                        })
                      }
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                        isDarkMode
                          ? 'border-slate-700 text-rose-400 hover:bg-rose-500/10'
                          : 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
                      }`}
                    >
                      <XCircle size={13} /> Decline
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Confirm Payment & Activate Pro?`,
                          message: `Confirm receipt of ${fmtNaira(p.amount)} from ${p.customerName} (${p.customerEmail}) and activate V2 Pro (${p.billingCycle})?`,
                          note: 'This logs the revenue officially and sets their subscription expiry automatically.',
                          confirmText: 'Confirm & Activate Pro',
                          variant: 'success',
                          onConfirm: () =>
                            runAction('Confirming payment & activating Pro...', () =>
                              API.put(`/admin/payments/${p._id}/approve`, {
                                adminNote: noteDrafts[p._id] || '',
                              })
                            ),
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <CheckCircle2 size={13} /> Confirm &amp; Activate Pro
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMPLETE PAYMENT RECORDS TABLE */}
      <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
        <div
          className={`p-4 border-b flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            isDarkMode ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, email, receipt #, or bank ref..."
              className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
            >
              <option value="ALL">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
              <option value="Declined">Declined</option>
              <option value="Refunded">Refunded</option>
            </select>
            <select
              value={cycleFilter}
              onChange={(e) => setCycleFilter(e.target.value)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
            >
              <option value="ALL">All Cycles</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="biannual">6 Months</option>
              <option value="annual">Annual</option>
              <option value="lifetime">Lifetime</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse text-xs">
            <thead>
              <tr
                className={`border-b text-[10px] font-bold uppercase tracking-wider text-slate-500 ${
                  isDarkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <th className="px-4 py-3">Receipt / Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Plan &amp; Cycle</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3 text-right">Amount (₦)</th>
                <th className="px-4 py-3">Valid Until</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={8} className={`px-4 py-10 text-center ${subText}`}>
                    No payment records match your filter yet.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((p) => (
                  <tr key={p._id} className={isDarkMode ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-3">
                      <span className="font-mono font-bold block">{p.receiptNumber}</span>
                      <span className={`text-[10px] ${subText}`}>{fmtDate(p.verifiedAt || p.createdAt)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-semibold block ${titleText}`}>{p.customerName}</span>
                      <span className={`text-[10px] font-mono ${subText}`}>{p.customerEmail}</span>
                    </td>
                    <td className="px-4 py-3 capitalize">
                      <span className="font-semibold">V2 {p.targetPlan || 'pro'}</span>
                      <span className={`block text-[10px] ${subText}`}>{p.billingCycle}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-[11px] block">{p.transferReference || '—'}</span>
                      {p.senderBank && <span className={`text-[10px] ${subText}`}>{p.senderBank}</span>}
                    </td>
                    <td className={`px-4 py-3 text-right font-mono font-bold ${titleText}`}>
                      {fmtNaira(p.amount)}
                    </td>
                    <td className={`px-4 py-3 font-mono text-[11px] ${subText}`}>
                      {p.billingCycle === 'lifetime' ? 'Lifetime' : fmtDate(p.coverageEnd)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${statusPill(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {p.proofImage && (
                          <button
                            type="button"
                            onClick={() => setPreviewImage(p.proofImage)}
                            className={`p-1.5 rounded-lg border ${
                              isDarkMode ? 'border-slate-800 text-slate-400 hover:text-white' : 'border-slate-200 text-slate-500 hover:text-slate-900'
                            }`}
                            title="View receipt screenshot"
                          >
                            <ImageIcon size={13} />
                          </button>
                        )}
                        {p.status === 'Paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: `Mark ${p.receiptNumber} as Refunded?`,
                                message: `Mark ${p.customerName}'s ${fmtNaira(p.amount)} payment as Refunded and revert their account to V1 Free?`,
                                note: 'The receipt stays in your audit log as Refunded and is deducted from net revenue.',
                                confirmText: 'Mark Refunded',
                                variant: 'danger',
                                onConfirm: () =>
                                  runAction('Marking payment refunded...', () =>
                                    API.put(`/admin/payments/${p._id}/refund`, {
                                      reason: 'Refunded by Super Admin',
                                      downgradeUser: true,
                                    })
                                  ),
                              })
                            }
                            className={`p-1.5 rounded-lg border ${
                              isDarkMode
                                ? 'border-slate-800 text-slate-400 hover:text-rose-400'
                                : 'border-slate-200 text-slate-500 hover:text-rose-600'
                            }`}
                            title="Mark as Refunded"
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MANUAL RECORD PAYMENT MODAL */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setManualOpen(false)}
        >
          <form
            onSubmit={handleRecordManualPayment}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'}`}>
              <div>
                <h3 className="text-sm font-bold">Record Confirmed Bank Payment</h3>
                <p className="text-[11px] text-slate-500">Logs receipt &amp; activates user&apos;s V2 plan automatically</p>
              </div>
              <button type="button" onClick={() => setManualOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Select User *
                </label>
                <select
                  required
                  value={manualForm.userId}
                  onChange={(e) => setManualForm({ ...manualForm, userId: e.target.value })}
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
                >
                  <option value="">Choose registered user...</option>
                  {nonAdminUsers.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.fullName} — {u.email} ({(u.plan || 'free').toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Amount Received (₦) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={manualForm.amount}
                    onChange={(e) => setManualForm({ ...manualForm, amount: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-mono font-bold outline-none ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Billing Duration *
                  </label>
                  <select
                    value={manualForm.billingCycle}
                    onChange={(e) => {
                      const cycle = e.target.value;
                      const suggested =
                        cycle === 'annual'
                          ? String(serverSettings.annualPrice || 50000)
                          : cycle === 'monthly'
                          ? String(serverSettings.monthlyPrice || 5000)
                          : manualForm.amount;
                      setManualForm({ ...manualForm, billingCycle: cycle, amount: suggested });
                    }}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
                  >
                    <option value="monthly">1 Month (30 Days)</option>
                    <option value="quarterly">3 Months (90 Days)</option>
                    <option value="biannual">6 Months (180 Days)</option>
                    <option value="annual">1 Year (365 Days)</option>
                    <option value="lifetime">Lifetime (No Expiry)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Sender Bank
                  </label>
                  <input
                    type="text"
                    value={manualForm.senderBank}
                    onChange={(e) => setManualForm({ ...manualForm, senderBank: e.target.value })}
                    placeholder="e.g. GTBank, OPay"
                    className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Transfer Reference
                  </label>
                  <input
                    type="text"
                    value={manualForm.transferReference}
                    onChange={(e) => setManualForm({ ...manualForm, transferReference: e.target.value })}
                    placeholder="Bank session / narration"
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Admin Note
                </label>
                <input
                  type="text"
                  value={manualForm.adminNote}
                  onChange={(e) => setManualForm({ ...manualForm, adminNote: e.target.value })}
                  placeholder="Optional internal confirmation note"
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                />
              </div>
            </div>

            <div className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${isDarkMode ? 'border-slate-800 bg-slate-900/40' : 'border-slate-100 bg-slate-50'}`}>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className={`px-4 py-2 rounded-xl border text-xs font-semibold ${isDarkMode ? 'border-slate-800 text-slate-300' : 'border-slate-200 bg-white text-slate-700'}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Record &amp; Activate Pro
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RECEIPT IMAGE LIGHTBOX */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-2xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-lg"
            >
              <X size={16} />
            </button>
            <img
              src={previewImage}
              alt="Payment receipt"
              className="max-w-full max-h-[85vh] rounded-2xl border border-white/20 shadow-2xl object-contain"
            />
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
        onCancel={() => setConfirmState((p) => ({ ...p, open: false, onConfirm: null }))}
      />
    </div>
  );
};

export default AdminRevenuePanel;
