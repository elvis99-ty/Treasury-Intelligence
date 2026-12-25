import React from 'react';
import { Lock, Sparkles } from 'lucide-react';

/**
 * Helper to determine if a user has access to V2 Pro / Beta features.
 * Super Admin accounts always retain unrestricted access.
 */
export const hasProAccess = (user) => {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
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
 * Reusable locked overlay/card for V2 Pro features when viewed by a V1 Free user.
 */
const ProFeatureGate = ({
  user,
  title = 'Treasury Intelligence Pro Feature',
  description = 'Upgrade to V2 Pro to unlock automated workflows, bulk imports, and advanced financial controls.',
  highlights = [],
  isDarkMode = true,
  children,
}) => {
  if (hasProAccess(user)) {
    return <>{children}</>;
  }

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
        <ProBadge locked={true} label="PRO FEATURE" isDarkMode={isDarkMode} />
      </div>

      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className={`text-xs leading-relaxed mt-2 max-w-md mx-auto ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
        {description}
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

      <div className="mt-6">
        <span
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-[11px] font-semibold ${
            isDarkMode
              ? 'bg-slate-950 border-slate-800 text-slate-400'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          Your current plan: <strong className="uppercase text-blue-500">{user?.plan || 'Free'}</strong> · Contact admin for V2 Beta/Pro access
        </span>
      </div>
    </div>
  );
};

export default ProFeatureGate;
