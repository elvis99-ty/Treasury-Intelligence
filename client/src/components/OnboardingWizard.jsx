import React, { useState } from 'react';
import API from '../api/axios';
import Logo from './Logo';
import LoadingScreen from './LoadingScreen';
import ConfirmDialog from './ConfirmDialog';
import {
  Plus,
  ArrowRight,
  Trash2,
  AlertCircle,
  LogOut,
  Scale,
  Sun,
  Moon,
  Landmark,
  Wallet,
  TrendingUp,
  Users,
  Truck,
  Briefcase,
} from 'lucide-react';

const OnboardingWizard = () => {
  const [step, setStep] = useState(1);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [currentName, setCurrentName] = useState('');
  const [currentBalance, setCurrentBalance] = useState('');
  const [errorDialog, setErrorDialog] = useState(null);

  const [banks, setBanks] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [revenue, setRevenue] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [liabilities, setLiabilities] = useState([]);
  const [assets, setAssets] = useState([]);

  const handleLogout = () => {
    setIsLoggingOut(true);
    setTimeout(() => {
      localStorage.removeItem('userInfo');
      window.location.href = '/';
    }, 1000);
  };

  const handleAddEntry = () => {
    if (!currentName.trim()) return;
    const cleanBalance = parseFloat(currentBalance.replace(/,/g, '')) || 0;
    if (step === 1 && cleanBalance <= 0) return;

    const entry = {
      name: currentName.trim(),
      balance: cleanBalance,
    };

    switch (step) {
      case 1:
        entry.code = (140001 + banks.length).toString();
        setBanks([...banks, entry]);
        break;
      case 2:
        entry.code = (500001 + expenses.length).toString();
        setExpenses([...expenses, entry]);
        break;
      case 3:
        entry.code = (400001 + revenue.length).toString();
        setRevenue([...revenue, entry]);
        break;
      case 4:
        entry.code = (210001 + vendors.length).toString();
        setVendors([...vendors, entry]);
        break;
      case 5:
        entry.code = (170001 + customers.length).toString();
        setCustomers([...customers, entry]);
        break;
      case 6:
        entry.code = (230001 + liabilities.length).toString();
        setLiabilities([...liabilities, entry]);
        break;
      case 7:
        entry.code = (130001 + assets.length).toString();
        setAssets([...assets, entry]);
        break;
      default:
        break;
    }

    setCurrentName('');
    setCurrentBalance('');
  };

  const removeEntry = (index) => {
    const setters = [setBanks, setExpenses, setRevenue, setVendors, setCustomers, setLiabilities, setAssets];
    const lists = [banks, expenses, revenue, vendors, customers, liabilities, assets];
    setters[step - 1](lists[step - 1].filter((_, i) => i !== index));
  };

  const handleActivate = async () => {
    setIsActivating(true);
    try {
      const stored = localStorage.getItem('userInfo');
      if (!stored) throw new Error('Session expired');

      const onboardingData = {
        accounts: [
          ...banks.map((b) => ({ name: b.name, code: b.code })),
          ...expenses.map((e) => ({ name: e.name, code: e.code })),
          ...revenue.map((r) => ({ name: r.name, code: r.code })),
          ...vendors.map((v) => ({ name: v.name, code: v.code })),
          ...customers.map((c) => ({ name: c.name, code: c.code })),
          ...liabilities.map((l) => ({ name: l.name, code: l.code })),
          ...assets.map((a) => ({ name: a.name, code: a.code })),
        ],
        balances: banks.map((b) => ({ name: b.name, account: b.name, balance: b.balance })),
        vendors: vendors.map((v) => ({ name: v.name, balance: v.balance })),
        customers: customers.map((c) => ({ name: c.name, balance: c.balance })),
        liabilities: liabilities.map((l) => ({ name: l.name, balance: l.balance })),
        revenue: revenue.map((r) => ({ name: r.name, balance: r.balance })),
        expenses: expenses.map((e) => ({ name: e.name, balance: e.balance })),
        assets: assets.map((a) => ({ name: a.name, balance: a.balance })),
        reportingCurrency: 'NGN',
      };

      await API.post('/user/onboarding', onboardingData);
      window.location.href = '/dashboard';
    } catch (error) {
      console.error('Onboarding activation failed:', error);
      setErrorDialog(error.response?.data?.message || 'Setup could not be completed. Please try again.');
    } finally {
      setIsActivating(false);
    }
  };

  const getStepDetails = () => {
    const details = {
      1: {
        title: 'Bank Setup',
        short: 'Banks',
        icon: <Landmark size={40} />,
        label: 'Bank Name (e.g. GTBank, OPay)',
        hasBalance: true,
        rule: 'Enter your bank accounts and their current opening balances (140-series). Required to continue.',
        list: banks,
      },
      2: {
        title: 'Expense Setup',
        short: 'Expenses',
        icon: <Wallet size={40} />,
        label: 'Expense Category (e.g. Food, Rent)',
        hasBalance: false,
        rule: 'Add your expense categories (500-series). Required to continue.',
        list: expenses,
      },
      3: {
        title: 'Revenue Setup',
        short: 'Revenue',
        icon: <TrendingUp size={40} />,
        label: 'Revenue Stream (e.g. Salary, Business)',
        hasBalance: false,
        rule: 'Add your income streams (400-series). Required to continue.',
        list: revenue,
      },
      4: {
        title: 'Vendor Setup',
        short: 'Vendors',
        icon: <Truck size={40} />,
        label: 'Vendor / Supplier Name',
        hasBalance: true,
        rule: 'Optional — list suppliers you currently owe and any opening balances (210-series).',
        list: vendors,
      },
      5: {
        title: 'Customer Setup',
        short: 'Customers',
        icon: <Users size={40} />,
        label: 'Customer / Client Name',
        hasBalance: true,
        rule: 'Optional — register clients who currently owe you (170-series).',
        list: customers,
      },
      6: {
        title: 'Liability Setup',
        short: 'Liabilities',
        icon: <Scale size={40} />,
        label: 'Loan / Liability Name',
        hasBalance: true,
        rule: 'Optional — capture loans or personal obligations (230-series).',
        list: liabilities,
      },
      7: {
        title: 'Asset Setup',
        short: 'Assets',
        icon: <Briefcase size={40} />,
        label: 'Asset Description (e.g. Laptop, Land)',
        hasBalance: true,
        rule: 'Optional — list fixed assets and their current book value (130-series).',
        list: assets,
      },
    };
    return details[step];
  };

  const stepInfo = getStepDetails();

  if (isLoggingOut) {
    return (
      <LoadingScreen
        isDarkMode={isDarkMode}
        message="Signing Out..."
        submessage="Closing your session safely..."
      />
    );
  }

  if (isActivating) {
    return (
      <LoadingScreen
        isDarkMode={isDarkMode}
        message="Finalizing Your Workspace..."
        submessage="Building your Chart of Accounts and calibrating your opening balances..."
      />
    );
  }

  const STEP_LABELS = ['Banks', 'Expenses', 'Revenue', 'Vendors', 'Customers', 'Liabilities', 'Assets'];

  return (
    <div
      className={`min-h-screen flex flex-col lg:flex-row font-sans transition-colors duration-300 ${
        isDarkMode ? 'bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <ConfirmDialog
        open={Boolean(errorDialog)}
        title="Setup Could Not Complete"
        message={errorDialog || ''}
        confirmText="Acknowledge"
        variant="danger"
        hideCancel={true}
        isDarkMode={isDarkMode}
        onConfirm={() => setErrorDialog(null)}
        onCancel={() => setErrorDialog(null)}
      />

      {/* Desktop Left Step Sidebar (>= lg) */}
      <aside
        className={`hidden lg:flex w-64 border-r flex-col py-8 px-6 justify-between shrink-0 transition-colors ${
          isDarkMode ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="space-y-8">
          <div className="px-2">
            <Logo size="sm" variant="full" isDarkMode={isDarkMode} />
          </div>

          <div className="space-y-3">
            {STEP_LABELS.map((lbl, idx) => {
              const num = idx + 1;
              return (
                <div key={num} className="flex items-center gap-3">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                      step === num
                        ? 'bg-blue-600 text-white'
                        : step > num
                        ? 'bg-emerald-500/20 text-emerald-600'
                        : isDarkMode
                        ? 'bg-slate-800 text-slate-500'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {step > num ? '✓' : num}
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      step === num
                        ? 'text-blue-600 font-bold'
                        : isDarkMode
                        ? 'text-slate-400'
                        : 'text-slate-600'
                    }`}
                  >
                    {lbl}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-4 py-3 text-slate-500 font-bold text-xs uppercase tracking-wider hover:text-rose-500 transition-all"
        >
          <LogOut size={16} /> Logout
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-screen">
        {/* Top Bar (Works cleanly on Mobile + Desktop) */}
        <nav
          className={`h-16 border-b flex items-center justify-between px-4 sm:px-8 shrink-0 ${
            isDarkMode ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <Logo size="sm" variant="full" isDarkMode={isDarkMode} />
            </div>
            <span className="hidden lg:inline text-xs font-semibold text-slate-500">
              Guided Workspace Setup · Step {step} of 7
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`p-2 rounded-lg border ${
                isDarkMode
                  ? 'border-slate-800 text-slate-400 hover:text-slate-200'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              title="Toggle theme"
            >
              {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              onClick={handleLogout}
              className={`lg:hidden px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${
                isDarkMode
                  ? 'border-slate-800 text-slate-300 hover:text-rose-400'
                  : 'border-slate-200 text-slate-700 hover:text-rose-600'
              }`}
            >
              <LogOut size={14} /> Logout
            </button>
          </div>
        </nav>

        {/* Mobile Horizontal Stepper (< lg) */}
        <div
          className={`lg:hidden px-4 py-3 border-b flex items-center justify-between gap-2 overflow-x-auto ${
            isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-white'
          }`}
        >
          {STEP_LABELS.map((lbl, idx) => {
            const num = idx + 1;
            return (
              <div key={num} className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    step === num
                      ? 'bg-blue-600 text-white'
                      : step > num
                      ? 'bg-emerald-500/20 text-emerald-600'
                      : isDarkMode
                      ? 'bg-slate-800 text-slate-500'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {step > num ? '✓' : num}
                </span>
                {step === num && (
                  <span className="text-[11px] font-bold text-blue-600">{lbl}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Content Split (Stacked vertically on mobile, side-by-side on desktop >= lg) */}
        <main className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden">
          {/* Input Panel */}
          <div
            className={`w-full lg:w-[440px] p-5 sm:p-8 lg:p-10 lg:border-r flex flex-col lg:overflow-y-auto shrink-0 ${
              isDarkMode ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-2 h-2 rounded-full bg-blue-600" />
                <span className="text-[11px] font-bold text-blue-600 uppercase tracking-widest">
                  Step {step} of 7
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-4">{stepInfo.title}</h1>

              <div
                className={`p-4 rounded-2xl border-l-4 border-blue-600 mb-6 ${
                  isDarkMode ? 'bg-blue-600/10 text-slate-300' : 'bg-blue-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 text-blue-600 text-[10px] font-bold uppercase tracking-widest mb-1">
                  <AlertCircle size={13} /> Setup Guide
                </div>
                <p className="text-xs leading-relaxed">{stepInfo.rule}</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Account / Entry Name
                  </label>
                  <input
                    value={currentName}
                    onChange={(e) => setCurrentName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddEntry()}
                    placeholder={stepInfo.label}
                    className={`w-full mt-1.5 p-3.5 rounded-xl text-sm font-medium border transition-all outline-none ${
                      isDarkMode
                        ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500'
                        : 'bg-white border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  />
                </div>

                {stepInfo.hasBalance && (
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Opening Balance (₦){step === 1 ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={currentBalance}
                      onChange={(e) => setCurrentBalance(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddEntry()}
                      placeholder={step === 1 ? 'Must be greater than 0.00' : '0.00'}
                      className={`w-full mt-1.5 p-3.5 rounded-xl text-sm font-mono font-semibold border transition-all outline-none ${
                        isDarkMode
                          ? 'bg-slate-900 border-slate-800 text-white focus:border-blue-500'
                          : 'bg-white border-slate-200 text-slate-900 focus:border-blue-600'
                      }`}
                    />
                    {step === 1 && (
                      <p className="text-[11px] text-amber-600 mt-1.5 font-medium">
                        Every bank account must have a starting balance greater than ₦0.00.
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddEntry}
                  disabled={!currentName.trim() || (step === 1 && !(parseFloat(currentBalance.replace(/,/g, '')) > 0))}
                  className="w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-blue-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus size={16} /> Add to List
                </button>
              </div>
            </div>

            <div className="mt-auto flex justify-between items-center pt-5 border-t border-slate-200/20">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(step - 1)}
                  className="text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-blue-600 transition-all px-3 py-2"
                >
                  ← Back
                </button>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={step === 7 ? handleActivate : () => setStep(step + 1)}
                disabled={([1, 2, 3].includes(step) && stepInfo.list.length === 0) || isActivating}
                className="bg-blue-600 text-white px-6 py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:bg-blue-700 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {isActivating ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    {step === 7 ? 'Complete Setup' : 'Next Step'} <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Added Items Preview Panel */}
          <div className={`flex-1 p-5 sm:p-8 lg:p-10 lg:overflow-y-auto ${isDarkMode ? 'bg-slate-900/40' : 'bg-white'}`}>
            <div className="max-w-xl mx-auto">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500">
                  Added {stepInfo.short}
                </h3>
                <span className="text-[11px] font-mono text-slate-500">COUNT: {stepInfo.list.length}</span>
              </div>

              {stepInfo.list.length === 0 ? (
                <div
                  className={`h-48 sm:h-60 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-slate-400 ${
                    isDarkMode ? 'border-slate-800' : 'border-slate-200'
                  }`}
                >
                  <div className="opacity-30 mb-3">{stepInfo.icon}</div>
                  <p className="text-xs font-semibold text-center px-4">
                    No {stepInfo.short.toLowerCase()} added yet
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 animate-in fade-in duration-300">
                  {stepInfo.list.map((item, i) => (
                    <div
                      key={i}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all group ${
                        isDarkMode
                          ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold shrink-0 ${
                            isDarkMode ? 'bg-slate-950 text-slate-300' : 'bg-white border border-slate-200 text-slate-700'
                          }`}
                        >
                          {item.code}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold tracking-tight truncate">{item.name}</p>
                          {item.balance > 0 && (
                            <p className="text-[11px] font-mono text-slate-500">
                              ₦{item.balance.toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeEntry(i)}
                        className="p-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 text-slate-400 hover:text-rose-500 transition-all shrink-0"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default OnboardingWizard;
