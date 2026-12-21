import React from 'react';
import Logo from './Logo';

const LoadingScreen = ({
  message = 'Synchronizing Treasury Nodes...',
  submessage = 'Verifying cryptographic ledger nodes and live account balances...',
  fullScreen = true,
}) => {
  return (
    <div
      className={`${
        fullScreen ? 'fixed inset-0 min-h-screen z-[9999]' : 'w-full h-full min-h-[400px] z-20'
      } bg-slate-950 flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden animate-in fade-in duration-300`}
    >
      {/* Subtle Ambient Accent */}
      <div className="absolute w-80 h-80 bg-blue-600/10 rounded-full blur-[110px] pointer-events-none" />

      {/* Emblem with Orbital Ring */}
      <div className="relative mb-8 flex items-center justify-center">
        {/* Outer Rotating Ring */}
        <div className="absolute w-36 h-36 rounded-full border-2 border-slate-800 border-t-blue-500 animate-spin" />

        {/* Secondary Counter-Rotating Hairline Ring */}
        <div
          className="absolute w-44 h-44 rounded-full border border-slate-800/80 border-b-slate-600 animate-spin"
          style={{ animationDirection: 'reverse', animationDuration: '6s' }}
        />

        {/* Center Logo Emblem */}
        <div className="relative z-10 p-4 rounded-3xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-2xl">
          <Logo size="hero" variant="icon" animated={true} />
        </div>
      </div>

      {/* Brand Typography */}
      <div className="relative z-10 flex flex-col items-center space-y-2 max-w-md">
        <div className="flex items-center gap-2">
          <span className="font-black text-xl md:text-2xl tracking-tight text-white">
            TREASURY
          </span>
          <span className="font-black text-xl md:text-2xl tracking-[0.22em] text-blue-500 uppercase">
            INTELLIGENCE
          </span>
        </div>

        {/* Dynamic Status Message */}
        <h3 className="text-xs md:text-sm font-semibold text-slate-200 tracking-wide mt-2">
          {message}
        </h3>

        {/* Submessage */}
        {submessage && (
          <p className="text-[11px] text-slate-500 font-medium max-w-xs leading-relaxed">
            {submessage}
          </p>
        )}

        {/* Sleek Animated Progress Track */}
        <div className="w-56 h-1 bg-slate-900 rounded-full overflow-hidden mt-6 border border-slate-800">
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
