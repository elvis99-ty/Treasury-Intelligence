import React, { useEffect } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  Info,
  CheckCircle2,
  X,
} from 'lucide-react';

const VARIANTS = {
  danger: {
    icon: ShieldAlert,
    iconWrap: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    btn: 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/20',
    callout: 'bg-rose-500/10 border-rose-500/25 text-rose-300',
  },
  warning: {
    icon: AlertTriangle,
    iconWrap: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    btn: 'bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/20',
    callout: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
  },
  info: {
    icon: Info,
    iconWrap: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    btn: 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20',
    callout: 'bg-blue-500/10 border-blue-500/25 text-blue-300',
  },
  success: {
    icon: CheckCircle2,
    iconWrap: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    btn: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20',
    callout: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300',
  },
};

/**
 * Treasury Intelligence Custom Modal Dialog
 * Replaces native browser confirm() and alert() with branded dark/light modals.
 */
const ConfirmDialog = ({
  open,
  title = 'Confirm Action',
  message = '',
  note = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'warning', // 'danger' | 'warning' | 'info' | 'success'
  hideCancel = false,
  isDarkMode = true,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        onCancel?.();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  const style = VARIANTS[variant] || VARIANTS.warning;
  const Icon = style.icon;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 ${
          isDarkMode
            ? 'bg-slate-950 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-5 border-b flex items-start justify-between gap-4 ${
            isDarkMode ? 'border-slate-800/80 bg-slate-900/50' : 'border-slate-100 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${style.iconWrap}`}
            >
              <Icon size={20} />
            </div>
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-blue-500">
                Treasury Intelligence
              </p>
              <h3 className="text-base font-black tracking-tight mt-0.5">{title}</h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className={`p-1.5 rounded-xl transition-colors ${
              isDarkMode ? 'text-slate-500 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200'
            }`}
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          <p className={`text-sm leading-relaxed ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
            {message}
          </p>

          {note && (
            <div
              className={`p-3.5 rounded-xl border text-xs leading-relaxed font-medium ${
                isDarkMode
                  ? style.callout
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {note}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className={`px-6 py-4 border-t flex items-center justify-end gap-2.5 ${
            isDarkMode ? 'border-slate-800/80 bg-slate-900/30' : 'border-slate-100 bg-slate-50/50'
          }`}
        >
          {!hideCancel && (
            <button
              type="button"
              onClick={onCancel}
              className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                isDarkMode
                  ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300'
                  : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
              }`}
            >
              {cancelText}
            </button>
          )}

          <button
            type="button"
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${style.btn}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
