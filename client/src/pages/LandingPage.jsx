import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Landmark,
  BookOpen,
  BarChart3,
  Users,
  Calendar,
  Search,
  Scale,
  Lock,
  FileSpreadsheet,
  Layers,
  Check,
  X,
  EyeOff,
} from 'lucide-react';
import Logo from '../components/Logo';

const SHOWCASE_TABS = [
  { id: 'cockpit', label: 'Balance Sheet & Cockpit', icon: BarChart3 },
  { id: 'journal', label: 'Journal & 6-Gate Validation', icon: BookOpen },
  { id: 'reconcile', label: 'Bank Reconciliation', icon: Scale },
];

const CORE_CAPABILITIES = [
  {
    icon: BookOpen,
    title: 'Double-Entry General Journal',
    desc: 'Post single-line offset entries or multi-line split vouchers with automatic batch sequencing, audit-safe draft reversals, and a live 6-gate server validation engine before anything hits the ledger.',
    tags: ['Dr = Cr Enforced', '6-Gate Validation', 'Draft Reversals'],
  },
  {
    icon: Landmark,
    title: 'Cash, Bank & Reconciliation',
    desc: 'Monitor every commercial and neobank account in one cockpit. Execute inter-bank transfers with automated 510100 Bank Charges posting, inspect unified bank transactions, and reconcile to ₦0.00.',
    tags: ['Multi-Bank Vaults', 'Strict ₦0.00 Proof', 'Audit Checkpoints'],
  },
  {
    icon: BarChart3,
    title: 'Real-Time IFRS / GAAP Statements',
    desc: 'Generate Net Trial Balance (Debit | Credit | Net), Monthly & Year-to-Date Profit & Loss with 12-month trends, Balance Sheet (Assets = Liabilities + Equity), and IAS 7 Cash Flow Statement instantly.',
    tags: ['Trial Balance', 'P&L & Balance Sheet', 'Excel (.xlsx)'],
  },
  {
    icon: Users,
    title: 'Customers (AR) & Vendors (AP)',
    desc: 'Go beyond cash-only tracking with true accrual accounting. Record unpaid customer invoices, supplier bills, and loans before cash moves, then settle partially or in full with complete audit trails.',
    tags: ['Accrual Billing', 'Partial Settlements', 'Full Statements'],
  },
  {
    icon: Calendar,
    title: 'Fiscal Periods & Year-End Close',
    desc: 'Control your January–December financial calendar with Open, On Hold, and permanently Closed periods, granular per-module posting locks, and automated Year-End Close into Retained Earnings.',
    tags: ['Module Locks', 'Period Sealing', 'Retained Earnings'],
  },
  {
    icon: Search,
    title: 'Global Search, Live Alerts & Privacy',
    desc: 'Jump to any account or double-entry voucher in milliseconds with Ctrl+K search, stay ahead of drafts, payables, and receivables via live alerts, and mask every Naira figure with 1-click Privacy Mode.',
    tags: ['Ctrl + K Search', 'Live Ledger Alerts', '1-Click Privacy'],
  },
];

const COMPARISON_ROWS = [
  {
    feature: 'Accounting Engine',
    basic: 'Single-entry notes — easy to lose track or double-count',
    ti: 'Strict IFRS / GAAP double-entry (Total Debits = Total Credits)',
  },
  {
    feature: 'Bank Accuracy Proof',
    basic: 'Guesswork against your bank app balance',
    ti: 'Formal Bank Reconciliation enforcing ₦0.00 variance + audit history',
  },
  {
    feature: 'Financial Statements',
    basic: 'Simple pie charts with no balance proof',
    ti: 'Live Net Trial Balance, P&L (Monthly & YTD), Balance Sheet & IAS 7 Cash Flow',
  },
  {
    feature: 'Receivables & Payables',
    basic: 'No proper tracking of unpaid bills, loans, or customer debt',
    ti: 'Full accrual AR & AP ledgers with partial settlements & statements',
  },
  {
    feature: 'Audit Trail & Period Locks',
    basic: 'Silent deletions that destroy historical accuracy',
    ti: 'Immutable posted vouchers, reversing drafts, Fiscal Period & System Locks',
  },
];

const LandingPage = () => {
  const [activePreview, setActivePreview] = useState('cockpit');

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans">
      {/* ================================================================ */}
      {/* 1. HERO SECTION + INTERACTIVE PRODUCT PREVIEW                    */}
      {/* ================================================================ */}
      <section className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-gradient-to-b from-slate-50/80 to-white">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 shadow-xs mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
              IFRS &amp; GAAP Double-Entry Accounting · Built by Victech
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 leading-[1.08]">
              Real Double-Entry Accounting.{' '}
              <span className="text-blue-600">Built for Total Clarity.</span>
            </h1>

            <p className="mt-6 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
              Treasury Intelligence gives founders, businesses, and disciplined individuals an institutional financial ledger — combining multi-bank management, strict ₦0.00 bank reconciliation, accrual receivables &amp; payables, fiscal period controls, and real-time financial statements in one calm workspace.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                to="/auth?mode=register"
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
              >
                Create Free Account
                <ArrowRight size={16} />
              </Link>
              <Link
                to="/auth?mode=login"
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-800 text-sm font-semibold transition-all text-center"
              >
                Sign In to Your Ledger
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" /> Free V1 Core — No Card Required
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" /> Native NGN (₦) + Multi-Currency Ready
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" /> Private, Isolated User Ledgers
              </span>
            </div>
          </div>

          {/* INTERACTIVE PRODUCT PREVIEW FRAME */}
          <div className="mt-14 max-w-5xl mx-auto">
            {/* Switcher Tabs */}
            <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
              {SHOWCASE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activePreview === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePreview(tab.id)}
                    className={`px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${
                      active
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <Icon size={14} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* App Window Chrome */}
            <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-xl shadow-slate-900/5">
              {/* Top Browser / App Bar */}
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                  <span className="ml-3 text-[11px] font-mono text-slate-500">
                    treasury-intelligence / dashboard
                  </span>
                </div>
                <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono text-slate-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  LIVE DOUBLE-ENTRY LEDGER PREVIEW
                </div>
              </div>

              {/* Preview Body */}
              <div className="p-6 sm:p-8 bg-slate-50/60">
                {activePreview === 'cockpit' && (
                  <div className="space-y-5 animate-in fade-in duration-300">
                    {/* Balanced Proof Bar */}
                    <div className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <CheckCircle2 size={18} />
                        </div>
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-900">
                            Accounting Equation Balanced (Assets = Liabilities + Equity)
                          </p>
                          <p className="text-[11px] font-mono text-slate-600 mt-0.5">
                            Assets (₦4,850,000.00) = Liabilities (₦620,000.00) + Equity (₦4,230,000.00)
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 self-start sm:self-auto">
                        Debt / Assets: 12.8%
                      </span>
                    </div>

                    {/* 4 KPI Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {[
                        { label: 'Liquid Capital', val: '₦2,410,500.00', sub: 'Across 4 active banks' },
                        { label: 'Net Worth (Equity)', val: '₦4,230,000.00', sub: 'Assets − Liabilities' },
                        { label: 'This Month P&L', val: '+₦685,000.00', sub: '▲ Profit · 41.2% margin', positive: true },
                        { label: 'Monthly Burn', val: '₦975,000.00', sub: 'Posted operating expenses' },
                      ].map((kpi) => (
                        <div key={kpi.label} className="p-4 rounded-2xl border border-slate-200 bg-white">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {kpi.label}
                          </p>
                          <p
                            className={`text-lg sm:text-xl font-bold font-mono mt-1.5 ${
                              kpi.positive ? 'text-emerald-600' : 'text-slate-900'
                            }`}
                          >
                            {kpi.val}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-1">{kpi.sub}</p>
                        </div>
                      ))}
                    </div>

                    {/* Mini Statement Preview */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">Assets</span>
                          <span className="font-mono text-xs font-bold text-slate-900">₦4,850,000.00</span>
                        </div>
                        {[
                          { code: '140001', name: 'GTBank Operating Vault', amt: '₦1,620,000.00' },
                          { code: '140002', name: 'OPay Business Mobility', amt: '₦790,500.00' },
                          { code: '170001', name: 'Accounts Receivable (Clients)', amt: '₦840,000.00' },
                          { code: '130001', name: 'Fixed Assets & Investments', amt: '₦1,599,500.00' },
                        ].map((r) => (
                          <div key={r.code} className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-slate-700">
                              <span className="font-mono text-[10px] text-slate-400">{r.code}</span>
                              {r.name}
                            </span>
                            <span className="font-mono font-semibold text-slate-900">{r.amt}</span>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                            Liabilities &amp; Equity
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-900">₦4,850,000.00</span>
                        </div>
                        {[
                          { code: '210001', name: 'Trade Vendors Payable', amt: '₦270,000.00' },
                          { code: '230001', name: 'Working Capital Facility', amt: '₦350,000.00' },
                          { code: '310100', name: 'Opening Net Worth Base', amt: '₦3,545,000.00' },
                          { code: 'P&L', name: 'Current Period Net Profit', amt: '₦685,000.00', green: true },
                        ].map((r) => (
                          <div key={r.code} className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 text-slate-700">
                              <span className="font-mono text-[10px] text-slate-400">{r.code}</span>
                              {r.name}
                            </span>
                            <span
                              className={`font-mono font-semibold ${
                                r.green ? 'text-emerald-600' : 'text-slate-900'
                              }`}
                            >
                              {r.amt}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activePreview === 'journal' && (
                  <div className="space-y-5 animate-in fade-in duration-300">
                    {/* 6-Gate Pre-Posting Validation Cleared */}
                    <div className="rounded-2xl border border-emerald-200 bg-white overflow-hidden">
                      <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <ShieldCheck size={17} className="text-emerald-600" />
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                            All 6 Pre-Posting Checks Cleared — Go for Posting
                          </span>
                        </div>
                        <span className="px-3 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider">
                          Post to Ledger
                        </span>
                      </div>
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        {[
                          { name: 'Global System Lock', detail: 'Ledger unlocked & accepting entries' },
                          { name: 'Fiscal Period Open', detail: 'FY 2026 P12 Open · Journal allowed' },
                          { name: 'Line Integrity', detail: '2 structured lines verified' },
                          { name: 'Double-Entry Balance', detail: 'Dr ₦250,000.00 = Cr ₦250,000.00' },
                          { name: 'Chart of Accounts', detail: 'All accounts verified active' },
                          { name: 'Bank Liquidity', detail: 'Sufficient positive bank balance' },
                        ].map((chk) => (
                          <div
                            key={chk.name}
                            className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start gap-2"
                          >
                            <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="text-[11px] font-bold text-slate-900">{chk.name}</p>
                              <p className="text-[10px] text-slate-500 mt-0.5">{chk.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Sample Voucher Lines */}
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                      <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500 bg-slate-50">
                            <th className="px-4 py-3">Account</th>
                            <th className="px-4 py-3">Description</th>
                            <th className="px-4 py-3 text-right">Debit</th>
                            <th className="px-4 py-3 text-right">Credit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono">
                          <tr>
                            <td className="px-4 py-3 font-sans">
                              <span className="font-mono text-[11px] text-slate-400 mr-2">500002</span>
                              <span className="font-semibold text-slate-900">Cloud &amp; Server Infrastructure</span>
                            </td>
                            <td className="px-4 py-3 font-sans text-slate-600">Monthly AWS &amp; Atlas hosting</td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-900">₦250,000.00</td>
                            <td className="px-4 py-3 text-right text-slate-400">—</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-3 font-sans">
                              <span className="font-mono text-[11px] text-slate-400 mr-2">140001</span>
                              <span className="font-semibold text-slate-900">GTBank Operating Vault</span>
                            </td>
                            <td className="px-4 py-3 font-sans text-slate-600">Settlement from GTBank</td>
                            <td className="px-4 py-3 text-right text-slate-400">—</td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-900">₦250,000.00</td>
                          </tr>
                        </tbody>
                      </table>
                      </div>
                    </div>
                  </div>
                )}

                {activePreview === 'reconcile' && (
                  <div className="space-y-5 animate-in fade-in duration-300">
                    {/* Proof Strip */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Opening Reconciled</p>
                        <p className="text-base font-bold font-mono text-slate-900 mt-1">₦1,200,000.00</p>
                      </div>
                      <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Cleared Movements</p>
                        <p className="text-base font-bold font-mono text-slate-900 mt-1">+₦420,000.00</p>
                      </div>
                      <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Bank Statement Bal</p>
                        <p className="text-base font-bold font-mono text-slate-900 mt-1">₦1,620,000.00</p>
                      </div>
                      <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Difference</p>
                        <p className="text-base font-bold font-mono text-emerald-600 mt-1">₦0.00</p>
                        <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Reconciled — Ready</p>
                      </div>
                    </div>

                    {/* Matched Items */}
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                      <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500 bg-slate-50">
                            <th className="px-4 py-3 w-12 text-center">Clear</th>
                            <th className="px-4 py-3">Voucher</th>
                            <th className="px-4 py-3">Description</th>
                            <th className="px-4 py-3 text-right">Inflow (Dr)</th>
                            <th className="px-4 py-3 text-right">Outflow (Cr)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {[
                            { v: 'TI-000018', desc: 'Client Retainer Settlement', dr: '₦670,150.00', cr: '—' },
                            { v: 'TI-000019', desc: 'Cloud Infrastructure Hosting', dr: '—', cr: '₦250,000.00' },
                            { v: 'TI-000020', desc: '510100 Bank Charges & Stamp Duty', dr: '—', cr: '₦150.00' },
                          ].map((row) => (
                            <tr key={row.v} className="bg-blue-50/40">
                              <td className="px-4 py-3 text-center">
                                <span className="inline-flex w-4 h-4 rounded bg-blue-600 text-white items-center justify-center">
                                  <Check size={11} strokeWidth={3} />
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono font-semibold text-slate-700">{row.v}</td>
                              <td className="px-4 py-3 text-slate-800">{row.desc}</td>
                              <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">{row.dr}</td>
                              <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">{row.cr}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 2. CORE PLATFORM CAPABILITIES (#platform)                        */}
      {/* ================================================================ */}
      <section id="platform" className="py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-600">
              What&apos;s Inside The Platform
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">
              Every module you need to run disciplined, audit-ready books.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
              No disconnected spreadsheets or shallow calculators. Every module writes to the same real-time double-entry General Ledger.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {CORE_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="p-6 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 flex items-center justify-center mb-4">
                      <Icon size={18} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 tracking-tight">{cap.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed mt-2.5">{cap.desc}</p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-1.5">
                    {cap.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[10px] font-mono text-slate-600"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 3. ACCOUNTING STANDARDS COMPARISON (#engine)                     */}
      {/* ================================================================ */}
      <section id="engine" className="py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-slate-50">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-600">
              True Accounting Architecture
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">
              Why serious founders outgrow basic expense trackers.
            </h2>
            <p className="text-sm text-slate-600 mt-3">
              Built on the same accounting fundamentals as enterprise ERPs — without the enterprise complexity or USD price tag.
            </p>
          </div>

          <div className="mt-12 rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="grid grid-cols-12 border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <div className="col-span-12 sm:col-span-3 px-5 py-3.5">Capability</div>
              <div className="col-span-6 sm:col-span-4 px-5 py-3.5 border-t sm:border-t-0 sm:border-l border-slate-200">
                Ordinary Expense Apps
              </div>
              <div className="col-span-6 sm:col-span-5 px-5 py-3.5 border-t sm:border-t-0 border-l border-slate-200 text-slate-900">
                Treasury Intelligence
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {COMPARISON_ROWS.map((row) => (
                <div key={row.feature} className="grid grid-cols-12 text-xs">
                  <div className="col-span-12 sm:col-span-3 px-5 py-4 font-bold text-slate-900">
                    {row.feature}
                  </div>
                  <div className="col-span-6 sm:col-span-4 px-5 py-4 text-slate-500 border-t sm:border-t-0 sm:border-l border-slate-100 flex items-start gap-2">
                    <X size={14} className="text-slate-400 shrink-0 mt-0.5" />
                    <span>{row.basic}</span>
                  </div>
                  <div className="col-span-6 sm:col-span-5 px-5 py-4 text-slate-800 border-t sm:border-t-0 border-l border-slate-100 bg-blue-50/40 flex items-start gap-2">
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>{row.ti}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 4. HOW IT WORKS (#workflow)                                      */}
      {/* ================================================================ */}
      <section id="workflow" className="py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-600">
              Fast Onboarding
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">
              From sign-up to balanced financial statements in minutes.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                num: '01',
                title: 'Create & Verify Your Account',
                desc: 'Register in seconds and verify via 6-digit email OTP. Your workspace is provisioned with strict single-tenant database isolation.',
              },
              {
                num: '02',
                title: 'Calibrate Your Opening Balances',
                desc: 'Walk through the guided setup to register your banks, revenue streams, expenses, vendors, and customers. System accounts (Opening Net Worth, Retained Earnings, Bank Charges) are configured automatically.',
              },
              {
                num: '03',
                title: 'Post, Reconcile & Export Reports',
                desc: 'Record vouchers, settle invoices & vendor bills, reconcile real bank statements to ₦0.00, and export Excel-ready financial statements anytime.',
              },
            ].map((step) => (
              <div key={step.num} className="p-6 rounded-2xl border border-slate-200 bg-slate-50/50">
                <span className="font-mono text-xs font-bold text-blue-600">{step.num}</span>
                <h3 className="text-base font-bold text-slate-900 mt-2">{step.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed mt-2">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 5. TRANSPARENT PLANS (#pricing) — V1 FREE VS V2 PRO              */}
      {/* ================================================================ */}
      <section id="pricing" className="py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-slate-50">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-600">
              Simple, Transparent Tiers
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mt-2">
              Start with full double-entry accounting for free.
            </h2>
            <p className="text-sm text-slate-600 mt-3">
              V1 Core gives you complete manual accounting free forever. Upgrade to V2 Pro when you want automated imports and enterprise scaling tools.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* V1 FREE TIER */}
            <div className="p-8 rounded-3xl border border-slate-200 bg-white flex flex-col justify-between shadow-xs">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">V1 Core</span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold uppercase text-emerald-700">
                    Live Now
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-4xl font-bold font-mono text-slate-900">₦0</span>
                  <span className="text-xs text-slate-500">/ forever</span>
                </div>
                <p className="text-xs text-slate-600 mt-2">
                  Complete IFRS/GAAP double-entry accounting for individuals, freelancers, and early-stage businesses.
                </p>

                <ul className="mt-6 space-y-2.5 text-xs text-slate-700">
                  {[
                    'Guided Onboarding & Chart of Accounts Manager',
                    'Double-Entry General Journal + 6-Gate Pre-Posting Validation',
                    'Cash & Bank Management + Strict ₦0.00 Manual Reconciliation',
                    'All Customers (AR) & All Vendors (AP) with Accrual Billing',
                    'Live Trial Balance, P&L (Monthly & YTD), Balance Sheet & Cash Flow',
                    'Fiscal Periods, Module Locks & Automated Year-End Close',
                    'Global Ctrl+K Search, Live Alerts, Privacy Mode & Excel Exports',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to="/auth?mode=register"
                className="mt-8 w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wider text-center transition-all"
              >
                Get Started Free
              </Link>
            </div>

            {/* V2 PRO TIER */}
            <div className="p-8 rounded-3xl border-2 border-blue-600/25 bg-white flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-900">V2 Pro</span>
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold uppercase text-blue-700">
                    Early Beta · Coming Soon
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-4xl font-bold font-mono text-slate-900">Pro</span>
                  <span className="text-xs text-slate-500">/ automation &amp; SME suite</span>
                </div>
                <p className="text-xs text-slate-600 mt-2">
                  Built for growing SMEs and power users who want zero-friction automation on top of their double-entry ledger.
                </p>

                <ul className="mt-6 space-y-2.5 text-xs text-slate-700">
                  {[
                    'Everything in V1 Core included',
                    'Bulk Excel Onboarding Template & Opening Balance Importer (.xlsx)',
                    'Bank Statement Upload & Smart Auto-Categorization Engine',
                    'Monthly Expense Budgets, Variance Tracking & Overspend Alerts',
                    'Branded PDF Customer Invoices & Payment Receipts',
                    'Nigeria Tax / VAT & WHT Summary Reports',
                    'Multi-User Workspace Roles (Business Owner + Accountant)',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Lock size={13} className="text-blue-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to="/auth?mode=register"
                className="mt-8 w-full py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold uppercase tracking-wider text-center transition-all"
              >
                Start on V1 Free &amp; Unlock Early Beta
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 6. SECURITY & PRIVACY ARCHITECTURE (#security)                   */}
      {/* ================================================================ */}
      <section id="security" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            {[
              {
                icon: ShieldCheck,
                title: 'Bank-Grade Account Protection',
                desc: 'Protected by strong encryption, 6-digit email verification, brute-force lockouts, and automatic session sign-out whenever passwords change.',
              },
              {
                icon: Layers,
                title: 'Private Workspace Isolation',
                desc: 'Every workspace is strictly isolated — your accounts, vouchers, fiscal periods, and financial statements are accessible only to you.',
              },
              {
                icon: EyeOff,
                title: 'Privacy-First By Design',
                desc: 'Platform oversight tracks system health only — your Naira balances and ledger transactions remain strictly private.',
              },
              {
                icon: FileSpreadsheet,
                title: 'Full Data Portability',
                desc: 'Export your Trial Balance, P&L, Balance Sheet, Cash Flow, Journal Register, and Reconciliations to .xlsx anytime.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="p-5 rounded-2xl border border-slate-200 bg-slate-50/60">
                  <Icon size={18} className="text-slate-700 mb-3" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">{item.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1.5">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 7. FINAL CTA + FOOTER                                            */}
      {/* ================================================================ */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-4xl mx-auto text-center p-10 sm:p-12 rounded-3xl border border-slate-200 bg-slate-50">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Ready to run your finances on a real double-entry ledger?
          </h2>
          <p className="text-sm text-slate-600 mt-3 max-w-xl mx-auto">
            Create your free Treasury Intelligence workspace today and see your exact liquidity, net worth, and live financial statements in minutes.
          </p>
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/auth?mode=register"
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
            >
              Start Free Account
              <ArrowRight size={15} />
            </Link>
            <Link
              to="/auth?mode=login"
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-sm font-semibold transition-all text-center"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo size="sm" variant="full" isDarkMode={false} />
          </div>
          <p className="text-xs text-slate-500 text-center sm:text-right">
            © {new Date().getFullYear()} Victech · Treasury Intelligence. IFRS / GAAP Double-Entry Financial Platform.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
