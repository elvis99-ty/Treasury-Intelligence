import React, { useEffect, useState } from 'react';
import API from '../api/axios';
import {
  X,
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  User,
  ArrowRight,
  AlertTriangle,
  Scale,
} from 'lucide-react';
import LoadingScreen from './LoadingScreen';

const formatMoney = (amount, hidden = false) => {
  if (hidden) return '₦ ••••••';
  return `₦${Number(amount || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (dateVal) => {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const VoucherDetailModal = ({
  voucherId,
  isDarkMode = true,
  balancesHidden = false,
  onClose,
  onOpenJournal,
}) => {
  const [voucher, setVoucher] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!voucherId) return;
    let active = true;

    const loadVoucher = async () => {
      setLoading(true);
      setError('');
      setVoucher(null);
      try {
        const { data } = await API.get(`/journal/${voucherId}`);
        if (active) setVoucher(data);
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Unable to load voucher details.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadVoucher();
    return () => {
      active = false;
    };
  }, [voucherId]);

  useEffect(() => {
    if (!voucherId) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [voucherId, onClose]);

  if (!voucherId) return null;

  if (loading) {
    return (
      <LoadingScreen
        message="Opening Journal Voucher..."
        submessage="Retrieving verified double-entry ledger lines and audit metadata..."
      />
    );
  }

  // Expand single-line offset entries visually into balanced debit/credit posting rows
  const displayRows = [];
  if (voucher?.lines?.length) {
    voucher.lines.forEach((line, idx) => {
      const d = Number(line.debit) || 0;
      const c = Number(line.credit) || 0;
      displayRows.push({
        key: `${idx}-primary`,
        accountCode: line.accountCode,
        accountName: line.accountName,
        category: line.category,
        description: line.description || voucher.description || '—',
        debit: d,
        credit: c,
        isOffset: false,
      });
      if (line.offsetAccountCode) {
        displayRows.push({
          key: `${idx}-offset`,
          accountCode: line.offsetAccountCode,
          accountName: line.offsetAccountName || line.offsetAccountCode,
          category: line.offsetCategory || 'Offset',
          description: line.description || voucher.description || '—',
          debit: c,
          credit: d,
          isOffset: true,
        });
      }
    });
  }

  const totalDebit = displayRows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = displayRows.reduce((s, r) => s + r.credit, 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;

  const borderCol = isDarkMode ? 'border-slate-800' : 'border-slate-200';
  const subText = isDarkMode ? 'text-slate-400' : 'text-slate-500';

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 ${
          isDarkMode
            ? 'bg-slate-950 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-5 border-b flex items-start justify-between gap-4 shrink-0 ${
            isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isDarkMode
                  ? 'bg-slate-900 border-slate-800 text-slate-300'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[11px] font-mono font-bold uppercase tracking-wider ${subText}`}>
                  {voucher?.batchId || voucher?.voucherNumber || 'Voucher'}
                </span>
                {voucher?.journalType && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                      isDarkMode
                        ? 'bg-slate-900 border-slate-800 text-slate-300'
                        : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    {voucher.journalType}
                  </span>
                )}
                {voucher?.status && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                      voucher.status === 'Posted'
                        ? 'bg-emerald-500/10 text-emerald-500'
                        : 'bg-amber-500/10 text-amber-500'
                    }`}
                  >
                    {voucher.status === 'Posted' ? <CheckCircle2 size={10} /> : <Clock size={10} />}
                    {voucher.status}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold tracking-tight mt-0.5 truncate">
                {voucher?.description || 'Journal Voucher Detail'}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${
              isDarkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200'
            }`}
            aria-label="Close voucher detail"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error ? (
            <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400 flex items-center gap-3 text-sm">
              <AlertTriangle size={18} />
              <span>{error}</span>
            </div>
          ) : voucher ? (
            <>
              {/* Metadata Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`p-3 rounded-2xl border ${borderCol} ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}>
                  <p className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 ${subText}`}>
                    <Calendar size={11} /> Entry Date
                  </p>
                  <p className="text-xs font-bold mt-1">{formatDate(voucher.entryDate)}</p>
                </div>

                <div className={`p-3 rounded-2xl border ${borderCol} ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}>
                  <p className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 ${subText}`}>
                    <CheckCircle2 size={11} /> Posted On
                  </p>
                  <p className="text-xs font-bold mt-1">{formatDate(voucher.postedAt)}</p>
                </div>

                <div className={`p-3 rounded-2xl border ${borderCol} ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}>
                  <p className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 ${subText}`}>
                    <User size={11} /> Modified By
                  </p>
                  <p className="text-xs font-bold mt-1 truncate">{voucher.modifiedBy || 'Admin'}</p>
                </div>

                <div className={`p-3 rounded-2xl border ${borderCol} ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}>
                  <p className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 ${subText}`}>
                    <Scale size={11} /> Double-Entry
                  </p>
                  <p className={`text-xs font-black mt-1 ${isBalanced ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isBalanced ? 'Balanced' : 'Unbalanced'}
                  </p>
                </div>
              </div>

              {/* Lines Table */}
              <div className={`rounded-2xl border overflow-hidden ${borderCol}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className={`border-b ${borderCol} ${isDarkMode ? 'bg-slate-900/70' : 'bg-slate-50'}`}>
                        <th className={`px-4 py-3 text-[10px] font-semibold uppercase tracking-wider ${subText}`}>
                          Account
                        </th>
                        <th className={`px-4 py-3 text-[10px] font-semibold uppercase tracking-wider ${subText}`}>
                          Narration
                        </th>
                        <th className={`px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-right ${subText}`}>
                          Debit
                        </th>
                        <th className={`px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-right ${subText}`}>
                          Credit
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayRows.map((row) => (
                        <tr
                          key={row.key}
                          className={`border-b last:border-0 ${
                            isDarkMode ? 'border-slate-800/60' : 'border-slate-100'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className={`font-mono text-[11px] font-semibold ${subText}`}>
                                {row.accountCode}
                              </span>
                              <span className="text-xs font-semibold">{row.accountName}</span>
                              {row.isOffset && (
                                <span className={`text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
                                  Offset
                                </span>
                              )}
                            </div>
                            <p className={`text-[10px] ${subText}`}>{row.category}</p>
                          </td>
                          <td className={`px-4 py-3 text-xs ${subText}`}>{row.description}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold">
                            {row.debit > 0 ? formatMoney(row.debit, balancesHidden) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold">
                            {row.credit > 0 ? formatMoney(row.credit, balancesHidden) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className={`border-t ${borderCol} ${isDarkMode ? 'bg-slate-900/80' : 'bg-slate-50'}`}>
                        <td colSpan={2} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider">
                          Voucher Totals
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                          {formatMoney(totalDebit, balancesHidden)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                          {formatMoney(totalCredit, balancesHidden)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div
          className={`px-6 py-4 border-t flex items-center justify-between gap-3 shrink-0 ${
            isDarkMode ? 'border-slate-800 bg-slate-900/40' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <p className={`text-[11px] ${subText}`}>
            Audit Voucher ID: <span className="font-mono">{voucher?.voucherNumber || voucherId}</span>
          </p>

          <div className="flex items-center gap-2.5">
            {onOpenJournal && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onOpenJournal();
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
              >
                Open General Journal <ArrowRight size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl border text-xs font-bold transition-all ${
                isDarkMode
                  ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300'
                  : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
              }`}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VoucherDetailModal;
