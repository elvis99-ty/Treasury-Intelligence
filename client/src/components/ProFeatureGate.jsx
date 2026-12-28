import React from 'react';
import { Lock, Sparkles, ArrowRight } from 'lucide-react';

/**
 * Helper to determine if a user has active access to V2 Pro / Beta features.
 * Super Admin accounts always retain unrestricted access; expired plans revert cleanly.
 */
export const hasProAccess = (user) => {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  if (user.isPlanExpired) return false;
  if (user.planExpiresAt && new Date(user.planExpiresAt) < new Date()) return false;
  if (user.hasProAccess === true) return true;
  return user.plan === 'pro' || user.plan === 'beta';
};

/**
 * Clean, understated institutional PRO badge (for locked V2 sidebar items or feature headers).
 */
export const ProBadge = ({ locked = true, label = 'PRO', isDarkMode = true }) => (
  <span
    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${
      locked
        ? isDarkMode
          ? 'bg-slate-900 border-slate-700 text-slate-400'
          : 'bg-slate-100 border-slate-300 text-slate-600'
        : 'bg-blue-600/15 border-blue-500/30 text-blue-500'
    }`}
  >
    {locked && <Lock size={9} />}
    {label}
  </span>
);

/**
 * Reusable locked overlay/card for V2 Pro features when viewed by a V1 Free (or expired) user.
 */
const ProFeatureGate = ({
  user,
  title = 'Treasury Intelligence Pro Feature',
  description = 'Upgrade to V2 Pro to unlock automated workflows, monthly expense budgets, and advanced financial controls.',
  highlights = [],
  isDarkMode = true,
  onUpgradeClick,
  children,
}) => {
  if (hasProAccess(user)) {
    return <>{children}</>;
  }

  const isExpired =
    Boolean(user?.isPlanExpired) ||
    Boolean(user?.planExpiresAt && new Date(user.planExpiresAt) < new Date());

  return (
    <div
      className={`rounded-3xl border p-5 sm:p-10 text-center max-w-2xl mx-auto my-4 sm:my-8 ${
        isDarkMode
          ? 'bg-slate-900/70 border-slate-800 text-slate-200'
          : 'bg-white border-slate-200 text-slate-900 shadow-sm'
      }`}
    >
      <div
        className={`w-12 h-12 rounded-2xl border mx-auto mb-4 flex items-center justify-center ${
          isDarkMode
            ? 'bg-slate-950 border-slate-800 text-blue-500'
            : 'bg-slate-50 border-slate-200 text-blue-600'
        }`}
      >
        <Lock size={20} />
      </div>

      <div className="mb-3">
        <ProBadge
          locked={true}
          label={isExpired ? 'PLAN EXPIRED' : 'PRO FEATURE'}
          isDarkMode={isDarkMode}
        />
      </div>

      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className={`text-xs leading-relaxed mt-2 max-w-md mx-auto ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
        {isExpired
          ? `Your V2 Pro subscription expired on ${new Date(user.planExpiresAt).toLocaleDateString('en-NG', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })}. All your data is completely safe — renew below to restore V2 Pro access.`
          : description}
      </p>

      {highlights.length > 0 && (
        <ul
          className={`mt-6 text-left max-w-md mx-auto space-y-2 p-4 rounded-2xl border text-xs ${
            isDarkMode ? 'bg-slate-950/70 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          {highlights.map((item, i) => (
            <li key={i} className="flex items-start gap-2">
              <Sparkles size={13} className="text-blue-500 shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-col items-center gap-3">
        {onUpgradeClick && (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-all"
          >
            {isExpired ? 'Renew V2 Pro Subscription' : 'Upgrade to V2 Pro'}
            <ArrowRight size={14} />
          </button>
        )}
        <span
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-[11px] font-semibold ${
            isDarkMode
              ? 'bg-slate-950 border-slate-800 text-slate-400'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          Current plan: <strong className="uppercase text-blue-600">{user?.plan || 'Free'}</strong> · Bank transfer to Victechnologies
        </span>
      </div>
    </div>
  );
};

export default ProFeatureGate;
