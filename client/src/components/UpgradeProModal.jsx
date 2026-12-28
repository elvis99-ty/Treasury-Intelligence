import React, { useState, useEffect, useCallback } from 'react';
import API from '../api/axios';
import {
  X,
  Crown,
  Copy,
  Check,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Clock,
  Landmark,
  MessageCircle,
  Trash2,
} from 'lucide-react';

const UpgradeProModal = ({ open, onClose, user, isDarkMode = false }) => {
  const [view, setView] = useState('upgrade'); // 'upgrade' | 'history'
  const [loading, setLoading] = useState(false);
  const [billingData, setBillingData] = useState(null);

  const [billingCycle, setBillingCycle] = useState('monthly');
  const [amount, setAmount] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderBank, setSenderBank] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);
  const [copiedAcct, setCopiedAcct] = useState(false);

  const fetchBilling = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await API.get('/billing/info');
      setBillingData(data);
      const defaultPrice =
        billingCycle === 'annual'
          ? data?.settings?.annualPrice || 50000
          : data?.settings?.monthlyPrice || 5000;
      setAmount(String(defaultPrice));
      if (!senderName && user?.fullName) {
        setSenderName(user.fullName);
      }
    } catch {
      setNotice({ type: 'error', text: 'Could not load upgrade & bank details.' });
    } finally {
      setLoading(false);
    }
  }, [billingCycle, senderName, user?.fullName]);

  useEffect(() => {
    if (open) {
      setNotice(null);
      fetchBilling();
    }
  }, [open, fetchBilling]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const settings = billingData?.settings || {};
  const payments = billingData?.payments || [];
  const monthlyPrice = Number(settings.monthlyPrice) || 5000;
  const annualPrice = Number(settings.annualPrice) || 50000;
  const annualSavings = Math.max(0, monthlyPrice * 12 - annualPrice);

  const selectCycle = (cycle) => {
    setBillingCycle(cycle);
    setAmount(String(cycle === 'annual' ? annualPrice : monthlyPrice));
  };

  const handleCopyAccount = () => {
    if (!settings.accountNumber) return;
    navigator.clipboard?.writeText(settings.accountNumber);
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 1800);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setNotice({ type: 'error', text: 'Please upload a PNG, JPG, or WebP receipt screenshot.' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'Receipt screenshot must be smaller than 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setProofImage(String(reader.result || ''));
      setProofFileName(file.name);
      setNotice(null);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const { data } = await API.post('/billing/submit-proof', {
        billingCycle,
        amount: parseFloat(String(amount).replace(/,/g, '')) || 0,
        senderName,
        senderBank,
        transferReference,
        proofImage,
      });
      setNotice({
        type: 'success',
        text: data?.message || 'Payment proof submitted! Admin will verify and activate Pro shortly.',
      });
      setTransferReference('');
      setProofImage('');
      setProofFileName('');
      await fetchBilling();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err.response?.data?.message || 'Could not submit payment proof. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatWhatsappLink = (rawNum) => {
    const digits = String(rawNum || '').replace(/[^\d]/g, '');
    if (!digits) return null;
    const msg = encodeURIComponent(
      `Hello Victechnologies, I am ${user?.fullName || ''} (${user?.email || ''}) and I need assistance upgrading to Treasury Intelligence V2 Pro.`
    );
    return `https://wa.me/${digits}?text=${msg}`;
  };

  const whatsappUrl = formatWhatsappLink(settings.whatsappNumber);

  const inputClass = isDarkMode
    ? 'bg-slate-900 border-slate-800 text-white placeholder:text-slate-500 focus:border-blue-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white';

  const statusBadge = (status) => {
    if (status === 'Paid') {
      return isDarkMode
        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (status === 'Declined' || status === 'Refunded') {
      return isDarkMode
        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
        : 'bg-rose-50 text-rose-700 border-rose-200';
    }
    return isDarkMode
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
      : 'bg-amber-50 text-amber-700 border-amber-200';
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 ${
          isDarkMode
            ? 'bg-slate-950 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header with Inline Tabs */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50/90'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                isDarkMode
                  ? 'bg-slate-950 border-slate-800 text-blue-500'
                  : 'bg-white border-slate-200 text-blue-600'
              }`}
            >
              <Crown size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight leading-tight">Upgrade to V2 Pro</h3>
              <p className="text-[11px] text-slate-500 truncate">
                Pay via direct bank transfer to Victechnologies
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`inline-flex p-0.5 rounded-xl border ${
                isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setView('upgrade')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  view === 'upgrade'
                    ? 'bg-blue-600 text-white'
                    : isDarkMode
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bank Transfer
              </button>
              <button
                type="button"
                onClick={() => setView('history')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  view === 'history'
                    ? 'bg-blue-600 text-white'
                    : isDarkMode
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Payments ({payments.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg transition-colors ${
                isDarkMode
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200'
              }`}
              aria-label="Close upgrade modal"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading && !billingData ? (
          <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 size={15} className="animate-spin text-blue-600" />
            Loading payment instructions...
          </div>
        ) : view === 'upgrade' ? (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Step 1: Select Billing Cycle */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => selectCycle('monthly')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    billingCycle === 'monthly'
                      ? 'border-blue-600 bg-blue-600/5 ring-1 ring-blue-600'
                      : isDarkMode
                      ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Monthly Pro</p>
                  <p className="text-base font-bold font-mono mt-0.5">
                    ₦{monthlyPrice.toLocaleString()}
                  </p>
                  <p className="text-[10px] text-slate-500">30 days full V2 access</p>
                </button>

                <button
                  type="button"
                  onClick={() => selectCycle('annual')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    billingCycle === 'annual'
                      ? 'border-blue-600 bg-blue-600/5 ring-1 ring-blue-600'
                      : isDarkMode
                      ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Annual Pro</p>
                    {annualSavings > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 text-[9px] font-bold">
                        Save ₦{annualSavings.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <p className="text-base font-bold font-mono mt-0.5">
                    ₦{annualPrice.toLocaleString()}
                  </p>
                  <p className="text-[10px] text-slate-500">365 days full V2 access</p>
                </button>
              </div>

              {/* Step 2: Official Victechnologies Bank Details */}
              <div
                className={`p-3.5 rounded-xl border space-y-2 ${
                  isDarkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Landmark size={12} /> Official Victechnologies Account
                  </span>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <MessageCircle size={12} /> Need Help? WhatsApp
                    </a>
                  )}
                </div>

                {settings.accountNumber ? (
                  <div className="flex items-center justify-between gap-3 pt-0.5">
                    <div className="min-w-0 text-xs space-y-0.5">
                      <p className="font-bold truncate">{settings.accountName || 'Victechnologies'}</p>
                      <p className="text-slate-500 text-[11px]">{settings.bankName || 'Bank Account'}</p>
                      <p className="font-mono text-sm font-bold tracking-wider text-blue-600">
                        {settings.accountNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyAccount}
                      className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition-all ${
                        isDarkMode
                          ? 'bg-slate-950 border-slate-700 text-slate-200 hover:bg-slate-800'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {copiedAcct ? (
                        <>
                          <Check size={12} className="text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={12} /> Copy Acct #
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Bank account details are being finalized by Victechnologies. Please contact support to complete your transfer.
                  </p>
                )}
              </div>

              {/* Step 3: Submit Transfer Proof */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Sender Name (On Transfer) *
                  </label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Name shown on bank alert"
                    className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputClass}`}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Sender Bank
                  </label>
                  <input
                    type="text"
                    value={senderBank}
                    onChange={(e) => setSenderBank(e.target.value)}
                    placeholder="e.g. GTBank, OPay, Access"
                    className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputClass}`}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Amount Transferred (₦) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-mono font-semibold outline-none ${inputClass}`}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Transfer Reference / Session ID
                  </label>
                  <input
                    type="text"
                    value={transferReference}
                    onChange={(e) => setTransferReference(e.target.value)}
                    placeholder="Optional bank ref #"
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputClass}`}
                  />
                </div>
              </div>

              {/* Optional Receipt Screenshot Upload */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Receipt Screenshot (Optional · PNG/JPG up to 2 MB)
                </label>
                {proofImage ? (
                  <div
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 ${
                      isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={proofImage}
                        alt="Receipt preview"
                        className="w-10 h-10 rounded-lg object-cover border border-slate-300/40 shrink-0"
                      />
                      <span className="text-xs font-medium truncate">{proofFileName || 'Receipt attached'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProofImage('');
                        setProofFileName('');
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      title="Remove image"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ) : (
                  <label
                    className={`w-full px-3.5 py-2.5 rounded-xl border border-dashed text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      isDarkMode
                        ? 'border-slate-700 text-slate-400 hover:border-blue-500 hover:text-slate-200'
                        : 'border-slate-300 text-slate-600 hover:border-blue-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload size={14} />
                    Attach Transfer Receipt Screenshot
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {notice && (
                <div
                  className={`p-2.5 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    notice.type === 'success'
                      ? isDarkMode
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : isDarkMode
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {notice.type === 'success' ? (
                    <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  )}
                  <span>{notice.text}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className={`px-5 py-3.5 border-t flex items-center justify-between gap-3 shrink-0 ${
                isDarkMode ? 'border-slate-800 bg-slate-900/40' : 'border-slate-100 bg-slate-50/80'
              }`}
            >
              <span className="text-[11px] text-slate-500 truncate">
                Account: <strong>{user?.email}</strong>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                    isDarkMode
                      ? 'border-slate-800 text-slate-300 hover:bg-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 transition-all"
                >
                  {submitting && <Loader2 size={13} className="animate-spin" />}
                  {submitting ? 'Submitting...' : 'Submit Payment Proof'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="p-5 overflow-y-auto flex-1 space-y-3">
            {payments.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="text-xs font-bold">No payment submissions yet</p>
                <p className="text-[11px] text-slate-500">
                  Once you submit a transfer proof, you can track its approval status and receipt number here.
                </p>
              </div>
            ) : (
              payments.map((p) => (
                <div
                  key={p._id}
                  className={`p-3.5 rounded-xl border space-y-1.5 ${
                    isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${statusBadge(p.status)}`}>
                        {p.status}
                      </span>
                      <span className="font-mono text-[11px] font-bold">{p.receiptNumber}</span>
                    </div>
                    <span className="font-mono text-xs font-bold">
                      ₦{(Number(p.amount) || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="capitalize">
                      V2 {p.targetPlan || 'Pro'} · {p.billingCycle}
                      {p.coverageEnd &&
                        ` · Valid until ${new Date(p.coverageEnd).toLocaleDateString('en-NG', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}`}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={10} />
                      {new Date(p.createdAt).toLocaleDateString('en-NG', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  {p.adminNote && (
                    <div
                      className={`mt-1.5 p-2 rounded-lg border text-[11px] ${
                        isDarkMode
                          ? 'bg-slate-950 border-slate-800 text-slate-300'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span className="font-bold text-blue-600">Victechnologies Note: </span>
                      {p.adminNote}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default UpgradeProModal;
