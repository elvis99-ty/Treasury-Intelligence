import React, { useEffect, useState, useRef } from 'react';
import { ShieldCheck, BarChart3, Lock, Clock } from 'lucide-react';
import Logo from './Logo';
import LoadingScreen from './LoadingScreen';
import API from '../api/axios';

// Official Launch: 1 January 2027, 12:00:00 AM West Africa Time (Nigeria, UTC+1)
export const LAUNCH_TARGET_ISO = '2027-01-01T00:00:00+01:00';
export const LAUNCH_TARGET_MS = Date.parse(LAUNCH_TARGET_ISO);

// 24-hour window prior to launch used for the subtle progress bar
const COUNTDOWN_WINDOW_MS = 24 * 60 * 60 * 1000;

const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');

const LaunchCountdownGate = ({ onUnlocked, testSeconds = null }) => {
  // If founder runs ?preview=victech&test=10, use a local 10s target to preview the midnight unlock
  const targetMsRef = useRef(
    testSeconds && Number(testSeconds) > 0
      ? Date.now() + Number(testSeconds) * 1000
      : LAUNCH_TARGET_MS
  );

  // Server clock offset (serverNow - deviceNow) to prevent local clock skew
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, targetMsRef.current - Date.now())
  );
  const [isTransitioning, setIsTransitioning] = useState(false);
  const unlockedRef = useRef(false);

  // Silently sync with Render backend UTC timestamp so device clock drift never misaligns midnight
  useEffect(() => {
    if (testSeconds) return;
    let active = true;
    const syncClock = async () => {
      try {
        const started = Date.now();
        const { data } = await API.get('/health', { timeout: 6000 });
        if (!active || !data?.timestamp) return;
        const serverMs = Date.parse(data.timestamp);
        if (!Number.isFinite(serverMs)) return;
        const rttHalf = Math.round((Date.now() - started) / 2);
        const offset = serverMs + rttHalf - Date.now();
        // Only apply offset if realistic (prevents stale proxy cache anomalies)
        if (Math.abs(offset) < 48 * 60 * 60 * 1000) {
          setServerOffsetMs(offset);
        }
      } catch {
        // Fallback smoothly to device clock while backend wakes up
      }
    };
    syncClock();
    return () => {
      active = false;
    };
  }, [testSeconds]);

  // Live 250ms ticker for crisp second transitions and automatic midnight unlock
  useEffect(() => {
    const tick = () => {
      const syncedNow = Date.now() + serverOffsetMs;
      const diff = Math.max(0, targetMsRef.current - syncedNow);
      setRemainingMs(diff);

      if (diff <= 0 && !unlockedRef.current) {
        unlockedRef.current = true;
        setIsTransitioning(true);
        setTimeout(() => {
          onUnlocked?.();
        }, 2300);
      }
    };

    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [serverOffsetMs, onUnlocked]);

  // Smooth midnight unlock reveal using the signature app LoadingScreen
  if (isTransitioning) {
    return (
      <LoadingScreen
        message="We Are Live — Opening Treasury Intelligence..."
        submessage="Welcome to January 2027. Initializing your institutional workspace..."
        isDarkMode={false}
        fullScreen={true}
      />
    );
  }

  const totalSeconds = Math.ceil(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const isFinalMinute = totalSeconds <= 60;

  // Progress bar fill (moves toward 100% as midnight approaches)
  const progressPct = testSeconds
    ? Math.min(100, Math.max(4, ((Number(testSeconds) * 1000 - remainingMs) / (Number(testSeconds) * 1000)) * 100))
    : Math.min(99.5, Math.max(8, ((COUNTDOWN_WINDOW_MS - Math.min(remainingMs, COUNTDOWN_WINDOW_MS)) / COUNTDOWN_WINDOW_MS) * 100));

  const timeBlocks = [
    ...(days > 0 ? [{ label: 'Days', value: pad2(days), highlight: false }] : []),
    { label: 'Hours', value: pad2(hours), highlight: false },
    { label: 'Minutes', value: pad2(minutes), highlight: false },
    { label: 'Seconds', value: pad2(seconds), highlight: isFinalMinute },
  ];

  return (
    <div className="min-h-screen w-full bg-white text-slate-900 relative overflow-x-clip flex flex-col justify-between select-none">
      {/* Subtle Architectural Ledger Grid */}
      <div
        className="pointer-events-none fixed inset-0 opacity-60"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(15, 23, 42, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.035) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(circle at 50% 38%, black 30%, transparent 82%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 38%, black 30%, transparent 82%)',
        }}
      />

      {/* Subtle Institutional Blue Top Glow */}
      <div className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full bg-blue-600/[0.06] blur-[110px]" />

      {/* Top Subtle Brand Bar */}
      <header className="relative z-10 w-full max-w-5xl mx-auto px-5 sm:px-8 pt-5 sm:pt-7 flex items-center justify-between">
        <Logo size="sm" variant="full" isDarkMode={false} />
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-600">
          <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
          <span className="hidden sm:inline">1 Jan 2027 • 12:00 AM WAT</span>
          <span className="sm:hidden">12:00 AM WAT</span>
        </div>
      </header>

      {/* Center Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 py-8 sm:py-10 text-center max-w-3xl mx-auto w-full">
        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-[11px] sm:text-xs font-extrabold tracking-[0.2em] uppercase mb-7 sm:mb-8">
          <Clock className="w-3.5 h-3.5 text-blue-600" />
          <span>{testSeconds ? 'Launch Preview Countdown' : 'Launching Tonight at 12:00 AM'}</span>
        </div>

        {/* Signature Dual-Orbital Emblem */}
        <div className="relative mb-7 sm:mb-8 flex items-center justify-center">
          {/* Outer Rotating Ring */}
          <div className="absolute w-32 h-32 sm:w-36 sm:h-36 rounded-full border-2 border-slate-200 border-t-blue-600 animate-spin" />
          {/* Secondary Counter-Rotating Hairline Ring */}
          <div
            className="absolute w-40 h-40 sm:w-44 sm:h-44 rounded-full border border-slate-200/80 border-b-slate-400 animate-spin"
            style={{ animationDirection: 'reverse', animationDuration: '7s' }}
          />
          {/* Emblem Card */}
          <div className="relative z-10 p-3.5 sm:p-4 rounded-3xl bg-white border border-slate-200 shadow-xl shadow-slate-900/5">
            <Logo size={76} variant="icon" animated={false} />
          </div>
        </div>

        {/* Brand Lockup */}
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 mb-3">
          <span className="font-black text-2xl sm:text-3xl md:text-4xl tracking-tight text-slate-900">
            TREASURY
          </span>
          <span className="font-black text-2xl sm:text-3xl md:text-4xl tracking-[0.2em] uppercase text-blue-600">
            INTELLIGENCE
          </span>
        </div>

        <h1 className="text-base sm:text-lg md:text-xl font-bold text-slate-800 max-w-xl leading-snug mb-2">
          Institutional Financial Clarity Goes Live at Midnight.
        </h1>

        <p className="text-xs sm:text-sm text-slate-500 max-w-lg leading-relaxed mb-7 sm:mb-9">
          Double-entry accounting, live Balance Sheet, Profit &amp; Loss, Cash Flow, and Budget Intelligence — engineered by <span className="font-semibold text-slate-700">Victechnologies</span>.
        </p>

        {/* Live Countdown Tiles */}
        <div
          className={`grid gap-3 sm:gap-4 w-full max-w-lg mb-6 ${
            timeBlocks.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {timeBlocks.map((block) => (
            <div
              key={block.label}
              className={`rounded-2xl border px-3 py-4 sm:px-5 sm:py-6 flex flex-col items-center justify-center transition-colors shadow-sm ${
                block.highlight
                  ? 'bg-blue-50/70 border-blue-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <span
                className={`font-mono font-black tabular-nums leading-none text-3xl sm:text-5xl md:text-6xl tracking-tight ${
                  block.highlight ? 'text-blue-600' : 'text-slate-900'
                }`}
              >
                {block.value}
              </span>
              <span className="mt-2.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-slate-500">
                {block.label}
              </span>
            </div>
          ))}
        </div>

        {/* Live Launch Progress Track */}
        <div className="w-full max-w-md mb-3">
          <div className="w-full h-1.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <p className="text-[11px] sm:text-xs font-medium text-slate-500 mb-7 sm:mb-9">
          {isFinalMinute
            ? 'Final seconds — unlocking automatically at 12:00 AM...'
            : 'This page will automatically unlock and load the platform at 12:00 AM WAT — no refresh needed.'}
        </p>

        {/* Institutional Trust Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-600">
            <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
            <span>IFRS / GAAP Double-Entry</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-600">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>Live Financial Statements</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-600">
            <Lock className="w-3.5 h-3.5 text-blue-600" />
            <span>Private Workspace Isolation</span>
          </div>
        </div>
      </main>

      {/* Clean Institutional Footer */}
      <footer className="relative z-10 w-full py-5 px-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-center gap-2 text-[10px] sm:text-[11px] font-mono tracking-[0.18em] uppercase text-slate-500">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>TREASURY INTELLIGENCE</span>
        </div>
        <span className="hidden sm:inline text-slate-300">•</span>
        <span>A PRODUCT OF VICTECHNOLOGIES</span>
      </footer>
    </div>
  );
};

export default LaunchCountdownGate;
