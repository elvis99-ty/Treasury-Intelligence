import React, { useState, useEffect, useCallback } from 'react';
import API from '../api/axios';
import {
  X,
  MessageSquarePlus,
  Send,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Clock,
  Mail,
} from 'lucide-react';

const CATEGORIES = [
  { id: 'Bug / Issue', label: 'Bug / Issue' },
  { id: 'Complaint', label: 'Complaint' },
  { id: 'Feature Suggestion', label: 'Feature Suggestion' },
  { id: 'General Feedback', label: 'General Feedback' },
];

const MODULE_OPTIONS = [
  'Overview',
  'Cash & Bank Management',
  'All Customers',
  'All Vendors',
  'Fiscal Periods',
  'General Journal',
  'Trial Balance',
  'Profit & Loss (P&L)',
  'Balance Sheet',
  'Cash Flow Statement',
  'Budget & Planning',
  'COA & Settings',
  'General / Other',
];

const TAB_TO_MODULE = {
  Overview: 'Overview',
  CashBank: 'Cash & Bank Management',
  BankReport: 'Cash & Bank Management',
  BankTrans: 'Cash & Bank Management',
  Customers: 'All Customers',
  Vendors: 'All Vendors',
  Fiscal: 'Fiscal Periods',
  LedgerCal: 'Fiscal Periods',
  Journal: 'General Journal',
  TrialBalance: 'Trial Balance',
  Analytics: 'Profit & Loss (P&L)',
  BalanceSheet: 'Balance Sheet',
  CashFlow: 'Cash Flow Statement',
  Budget: 'Budget & Planning',
  Settings: 'COA & Settings',
};

const FeedbackModal = ({ open, onClose, user, activeTab, isDarkMode = false }) => {
  const [view, setView] = useState('submit'); // 'submit' | 'history'
  const [category, setCategory] = useState('Bug / Issue');
  const [moduleName, setModuleName] = useState(TAB_TO_MODULE[activeTab] || 'Overview');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState(null); // { type: 'success' | 'error', text }

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setModuleName(TAB_TO_MODULE[activeTab] || 'Overview');
      setFeedbackMsg(null);
    }
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const { data } = await API.get('/feedback/mine');
      setHistory(data?.items || []);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && view === 'history') {
      fetchHistory();
    }
  }, [open, view, fetchHistory]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedbackMsg(null);
    setSubmitting(true);
    try {
      const { data } = await API.post('/feedback', {
        category,
        module: moduleName,
        subject,
        message,
      });
      setFeedbackMsg({
        type: 'success',
        text: data?.message || 'Thank you! Your feedback has been delivered to our team.',
      });
      setSubject('');
      setMessage('');
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text: err.response?.data?.message || 'Could not submit feedback. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (status) => {
    if (status === 'Resolved') {
      return isDarkMode
        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (status === 'Reviewed') {
      return isDarkMode
        ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
        : 'bg-blue-50 text-blue-700 border-blue-200';
    }
    return isDarkMode
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
      : 'bg-amber-50 text-amber-700 border-amber-200';
  };

  const inputClass = isDarkMode
    ? 'bg-slate-900 border-slate-800 text-white placeholder:text-slate-500 focus:border-blue-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 ${
          isDarkMode
            ? 'bg-slate-950 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-4 ${
            isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50/90'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                isDarkMode
                  ? 'bg-slate-950 border-slate-800 text-blue-500'
                  : 'bg-white border-slate-200 text-blue-600'
              }`}
            >
              <MessageSquarePlus size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">Feedback &amp; Support</h3>
              <p className="text-[11px] text-slate-500">
                Report a bug, share a suggestion, or lodge a complaint directly with our team
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-xl transition-colors ${
              isDarkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200'
            }`}
            aria-label="Close feedback modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className={`px-6 pt-4 flex items-center gap-2 border-b pb-3 ${isDarkMode ? 'border-slate-800/80' : 'border-slate-100'}`}>
          <button
            type="button"
            onClick={() => setView('submit')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              view === 'submit'
                ? 'bg-blue-600 text-white'
                : isDarkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-900'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Send Feedback
          </button>
          <button
            type="button"
            onClick={() => setView('history')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              view === 'history'
                ? 'bg-blue-600 text-white'
                : isDarkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-900'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            My Submissions
          </button>
        </div>

        {/* Body */}
        {view === 'submit' ? (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Category Selector */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Type of Feedback
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-all ${
                        active
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : isDarkMode
                          ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Related Area */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Area / Module
              </label>
              <select
                value={moduleName}
                onChange={(e) => setModuleName(e.target.value)}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-semibold outline-none transition-all ${inputClass}`}
              >
                {MODULE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {/* Subject */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your issue, complaint, or idea"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs outline-none transition-all ${inputClass}`}
              />
            </div>

            {/* Message */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Details
              </label>
              <textarea
                rows={4}
                required
                maxLength={2500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what happened or what you'd like improved..."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs outline-none resize-none transition-all ${inputClass}`}
              />
            </div>

            {/* Verified Sender Identity */}
            <div
              className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-2 text-[11px] ${
                isDarkMode
                  ? 'bg-slate-900/60 border-slate-800 text-slate-400'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <Mail size={13} className="shrink-0 text-slate-500" />
              <span className="truncate">
                Sending as <strong className={isDarkMode ? 'text-slate-200' : 'text-slate-900'}>{user?.fullName}</strong> ({user?.email})
              </span>
            </div>

            {feedbackMsg && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                  feedbackMsg.type === 'success'
                    ? isDarkMode
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : isDarkMode
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {feedbackMsg.type === 'success' ? (
                  <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                )}
                <span>{feedbackMsg.text}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                  isDarkMode
                    ? 'border-slate-800 text-slate-300 hover:bg-slate-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60 transition-all"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={13} />}
                {submitting ? 'Sending...' : 'Submit Feedback'}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 max-h-[420px] overflow-y-auto space-y-3">
            {historyLoading ? (
              <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 size={15} className="animate-spin text-blue-500" />
                Loading your submissions...
              </div>
            ) : history.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="text-xs font-bold">No submissions yet</p>
                <p className="text-[11px] text-slate-500">
                  Any bug reports, complaints, or feature ideas you send will appear here with live status updates.
                </p>
              </div>
            ) : (
              history.map((item) => (
                <div
                  key={item._id}
                  className={`p-4 rounded-2xl border space-y-2 ${
                    isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${statusBadge(
                          item.status
                        )}`}
                      >
                        {item.status}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 truncate">
                        {item.category} · {item.module}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 flex items-center gap-1 shrink-0">
                      <Clock size={10} />
                      {new Date(item.createdAt).toLocaleDateString('en-NG', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <p className="text-xs font-bold">{item.subject}</p>
                  <p className={`text-xs leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                    {item.message}
                  </p>
                  {item.adminNote && (
                    <div
                      className={`mt-2 p-2.5 rounded-xl border text-[11px] ${
                        isDarkMode
                          ? 'bg-slate-950 border-slate-800 text-slate-300'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span className="font-bold text-blue-500">Admin Note: </span>
                      {item.adminNote}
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

export default FeedbackModal;
