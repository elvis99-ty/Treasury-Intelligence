import React from 'react';
import Logo from './Logo';

const LoadingScreen = ({
  message = 'Synchronizing Treasury Ledger...',
  submessage = 'Loading your accounts and live balances...',
  fullScreen = true,
  isDarkMode = true,
}) => {
  return (
    <div
      className={`${
        fullScreen ? 'fixed inset-0 min-h-screen z-[9999]' : 'w-full h-full min-h-[400px] z-20'
      } ${
        isDarkMode ? 'bg-slate-950' : 'bg-white'
      } flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden animate-in fade-in duration-300`}
    >
      {/* Subtle Ambient Accent */}
      <div
        className={`absolute w-80 h-80 rounded-full blur-[110px] pointer-events-none ${
          isDarkMode ? 'bg-blue-600/10' : 'bg-blue-600/5'
        }`}
      />

      {/* Emblem with Orbital Ring */}
      <div className="relative mb-8 flex items-center justify-center">
        {/* Outer Rotating Ring */}
        <div
          className={`absolute w-36 h-36 rounded-full border-2 animate-spin ${
            isDarkMode ? 'border-slate-800 border-t-blue-500' : 'border-slate-200 border-t-blue-600'
          }`}
        />

        {/* Secondary Counter-Rotating Hairline Ring */}
        <div
          className={`absolute w-44 h-44 rounded-full border animate-spin ${
            isDarkMode ? 'border-slate-800/80 border-b-slate-600' : 'border-slate-200/80 border-b-slate-400'
          }`}
          style={{ animationDirection: 'reverse', animationDuration: '6s' }}
        />

        {/* Center Logo Emblem */}
        <div
          className={`relative z-10 p-4 rounded-3xl border backdrop-blur-xl ${
            isDarkMode
              ? 'bg-slate-900/80 border-slate-800 shadow-2xl'
              : 'bg-white border-slate-200 shadow-xl shadow-slate-900/5'
          }`}
        >
          <Logo size="hero" variant="icon" animated={true} />
        </div>
      </div>

      {/* Brand Typography */}
      <div className="relative z-10 flex flex-col items-center space-y-2 max-w-md">
        <div className="flex items-center gap-2">
          <span
            className={`font-black text-xl md:text-2xl tracking-tight ${
              isDarkMode ? 'text-white' : 'text-slate-900'
            }`}
          >
            TREASURY
          </span>
          <span
            className={`font-black text-xl md:text-2xl tracking-[0.22em] uppercase ${
              isDarkMode ? 'text-blue-500' : 'text-blue-600'
            }`}
          >
            INTELLIGENCE
          </span>
        </div>

        {/* Dynamic Status Message */}
        <h3
          className={`text-xs md:text-sm font-semibold tracking-wide mt-2 ${
            isDarkMode ? 'text-slate-200' : 'text-slate-800'
          }`}
        >
          {message}
        </h3>

        {/* Submessage */}
        {submessage && (
          <p className="text-[11px] text-slate-500 font-medium max-w-xs leading-relaxed">
            {submessage}
          </p>
        )}

        {/* Sleek Animated Progress Track */}
        <div
          className={`w-56 h-1 rounded-full overflow-hidden mt-6 border ${
            isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}
        >
          <div className="h-full bg-blue-600 rounded-full animate-[progress_1.8s_ease-in-out_infinite]" />
        </div>

        {/* System Footer Note */}
        <div className="pt-6 flex items-center gap-2 text-[10px] text-slate-500 font-mono tracking-widest uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>TREASURY INTELLIGENCE • DOUBLE-ENTRY LEDGER</span>
        </div>
      </div>
    </div>
  );
};

export default LoadingScreen;
