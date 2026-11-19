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
      {/* Background Radial Glow */}
      <div className="absolute w-96 h-96 bg-blue-600/15 rounded-full blur-[100px] pointer-events-none animate-pulse" />
      <div className="absolute w-64 h-64 bg-cyan-500/10 rounded-full blur-[80px] pointer-events-none delay-500 animate-pulse" />

      {/* Emblem with Orbital Ring */}
      <div className="relative mb-8 flex items-center justify-center">
        {/* Outer Rotating Glowing Ring */}
        <div className="absolute w-36 h-36 rounded-full border-2 border-blue-500/20 border-t-cyan-400 border-r-blue-600 animate-spin" />
        
        {/* Secondary Counter-Rotating Subtle Ring */}
        <div
          className="absolute w-44 h-44 rounded-full border border-slate-800 border-b-blue-500/30 animate-spin"
          style={{ animationDirection: 'reverse', animationDuration: '6s' }}
        />

        {/* Center Animated Logo Emblem */}
        <div className="relative z-10 p-4 rounded-3xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-xl shadow-2xl shadow-blue-900/40">
          <Logo size="hero" variant="icon" animated={true} />
        </div>
      </div>

      {/* Brand Typography */}
      <div className="relative z-10 flex flex-col items-center space-y-2 max-w-md">
        <div className="flex items-center gap-2">
          <span className="font-black text-xl md:text-2xl tracking-tighter text-white">
            TREASURY
          </span>
          <span className="font-black text-xl md:text-2xl tracking-[0.25em] text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500 uppercase">
            INTELLIGENCE
          </span>
        </div>

        {/* Dynamic Status Message */}
        <h3 className="text-xs md:text-sm font-bold text-slate-300 tracking-wide mt-2">
          {message}
        </h3>

        {/* Submessage */}
        {submessage && (
          <p className="text-[11px] text-slate-500 font-medium max-w-xs leading-relaxed">
            {submessage}
          </p>
        )}

        {/* Sleek Animated Progress Track */}
        <div className="w-56 h-1 bg-slate-900 rounded-full overflow-hidden mt-6 border border-slate-800/60">
          <div className="h-full bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600 rounded-full animate-[progress_1.8s_ease-in-out_infinite]" />
        </div>

        {/* Security / System Footer Note */}
        <div className="pt-6 flex items-center gap-2 text-[10px] text-slate-600 font-mono tracking-widest uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>D365 FINANCIAL OPERATING SYSTEM • ENCRYPTED</span>
        </div>
      </div>
    </div>
  );
};

export default LoadingScreen;
