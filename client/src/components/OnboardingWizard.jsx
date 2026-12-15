import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import Logo from './Logo';
import LoadingScreen from './LoadingScreen';
import ConfirmDialog from './ConfirmDialog';
import { 
  Plus, Shield, ArrowRight, Trash2, AlertCircle, 
  LogOut, Bell, User, Scale, Sun, Moon, Landmark, 
  Wallet, TrendingUp, Users, Truck, Briefcase 
} from 'lucide-react';

const OnboardingWizard = () => {
  const [step, setStep] = useState(1);
  const [isDarkMode, setIsDarkMode] = useState(true);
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

  // Security: If user tries to access this while already onboarded, App.js handles it,
  // but we add a local safety check here for consistency.
  const handleLogout = () => {
    setIsLoggingOut(true);
    setTimeout(() => {
      localStorage.removeItem("userInfo");
      window.location.href = "/";
    }, 1000);
  };

  const handleAddEntry = () => {
    if (!currentName.trim()) return;
    
    // Convert balance to number safely
    const cleanBalance = parseFloat(currentBalance.replace(/,/g, '')) || 0;

    // Step 1 (Bank Setup): a bank must always have a positive starting balance
    if (step === 1 && cleanBalance <= 0) return;
    
    const entry = { 
      name: currentName.trim(),
      balance: cleanBalance 
    };
    
    switch(step) {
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
    
    // Reset inputs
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
      const stored = localStorage.getItem("userInfo");
      if (!stored) throw new Error("Session expired");
      const userInfo = JSON.parse(stored);
      
      const onboardingData = {
        accounts: [
          ...banks.map(b => ({ name: b.name, code: b.code })),
          ...expenses.map(e => ({ name: e.name, code: e.code })),
          ...revenue.map(r => ({ name: r.name, code: r.code })),
          ...vendors.map(v => ({ name: v.name, code: v.code })),
          ...customers.map(c => ({ name: c.name, code: c.code })),
          ...liabilities.map(l => ({name : l.name, code : l.code})),
          ...assets.map(a => ({ name: a.name, code: a.code })),
        ],
        balances: banks.map(b => ({ name: b.name, account: b.name, balance: b.balance })),
        vendors: vendors.map(v => ({ name: v.name, balance: v.balance })),
        customers: customers.map(c => ({ name: c.name, balance: c.balance })),
        liabilities : liabilities.map(l => ({ name : l.name, balance : l.balance})),
        revenue: revenue.map(r => ({ name: r.name, balance: r.balance })),
        expenses: expenses.map(e => ({ name: e.name, balance: e.balance })),
        assets: assets.map(a => ({ name: a.name, balance: a.balance })),
        reportingCurrency: 'NGN'
      };

      await API.post('/user/onboarding', onboardingData);



      // Redirect triggers a fresh check in App.js
      window.location.href = "/dashboard";
    } catch (error) {
      console.error("Activation protocol failed:", error);
      setErrorDialog(error.response?.data?.message || "Protocol activation failed. Ensure server is online.");
    } finally {
      setIsActivating(false);
    }
  };

  const getStepDetails = () => {
    const details = {
      1: { title: "Bank Setup", icon: <Landmark size={48} />, label: "Bank Name", hasBalance: true, rule: "Enter commercial bank names and current opening balances (140-series).", list: banks },
      2: { title: "Expense Setup", icon: <Wallet size={48} />, label: "Expense Category", hasBalance: false, rule: "Map operational cost centers (500-series).", list: expenses },
      3: { title: "Revenue Setup", icon: <TrendingUp size={48} />, label: "Revenue Stream", hasBalance: false, rule: "Identify income channels (400-series).", list: revenue },
      4: { title: "Vendor Setup", icon: <Truck size={48} />, label: "Vendor Name", hasBalance: true, rule: "List suppliers and current outstanding balances (210-series).", list: vendors },
      5: { title: "Customer Setup", icon: <Users size={48} />, label: "Customer Name", hasBalance: true, rule: "Register clients and current receivables (170-series).", list: customers },
      6: { title: "Liability Setup", icon: <Scale size={48} />, label: "Liabilty Name", hasBalance: true, rule: "Capture obligations such as loans, payables, and accrued expenses(230-series).", list: liabilities},
      7: { title: "Asset Setup", icon: <Briefcase size={48} />, label: "Asset Description", hasBalance: true, rule: "List fixed assets and their current book value (130-series).", list: assets }
    };
    return details[step];
  };

  const stepInfo = getStepDetails();

  if (isLoggingOut) {
    return (
      <LoadingScreen
        message="Terminating Security Session..."
        submessage="Sealing cryptographic session tokens and clearing local cache..."
      />
    );
  }

  if (isActivating) {
    return (
      <LoadingScreen
        message="Finalizing Vault Setup..."
        submessage="Seeding Chart of Accounts, configuring opening balances, and securing financial node..."
      />
    );
  }

  return (
    <div className={`min-h-screen flex font-sans transition-colors duration-500 ${isDarkMode ? 'bg-[#020408] text-slate-200' : 'bg-slate-50 text-slate-900'}`}>
      <ConfirmDialog
        open={Boolean(errorDialog)}
        title="Onboarding Activation Failed"
        message={errorDialog || ''}
        confirmText="Acknowledge"
        variant="danger"
        hideCancel={true}
        isDarkMode={isDarkMode}
        onConfirm={() => setErrorDialog(null)}
        onCancel={() => setErrorDialog(null)}
      />
      
      {/* Sidebar Navigation */}
      <aside className={`w-64 border-r flex flex-col py-10 px-6 justify-between shrink-0 transition-colors ${isDarkMode ? 'border-white/5 bg-[#020408]' : 'border-slate-200 bg-white'}`}>
        <div className="space-y-8">
          <div className="px-2">
            <Logo size="sm" variant="full" isDarkMode={isDarkMode} />
          </div>

          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 7].map((num) => (
              <div key={num} className="flex items-center gap-3 group">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black transition-all ${step === num ? 'bg-blue-600 text-white shadow-lg' : (step > num ? 'bg-green-500/20 text-green-500' : 'bg-slate-800 text-slate-500')}`}>
                  {step > num ? '✓' : num}
                </div>
                <span className={`text-[10px] font-bold uppercase tracking-widest ${step === num ? 'text-blue-500' : 'text-slate-600'}`}>
                  Phase {num}
                </span>
              </div>
            ))}
          </div>
        </div>

        <button onClick={handleLogout} className="flex items-center gap-3 px-4 py-3 text-slate-500 font-bold text-sm hover:text-red-500 transition-all">
          <LogOut size={16} /> Logout
        </button>
      </aside>

      <div className="flex-1 flex flex-col h-screen">
        {/* Top Header */}
        <nav className={`h-20 border-b flex items-center justify-between px-10 shrink-0 ${isDarkMode ? 'border-white/5 bg-[#020408]' : 'border-slate-200 bg-white'}`}>
          <button onClick={() => setIsDarkMode(!isDarkMode)} className={`p-2 rounded-lg border ${isDarkMode ? 'border-white/10 text-yellow-500' : 'border-slate-200 text-slate-600'}`}>
            {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-4">
              <Bell size={18} className="text-slate-500" />
              <div className={`w-9 h-9 rounded-full flex items-center justify-center border ${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-slate-100 border-slate-200'}`}>
                <User size={18} />
              </div>
            </div>
          </div>
        </nav>

        <main className="flex-1 flex overflow-hidden">
          {/* Input Panel */}
          <div className="w-[450px] p-12 border-r border-white/5 flex flex-col overflow-y-auto">
            <div className="mb-8">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                <span className="text-[10px] font-black text-blue-500 uppercase tracking-[0.3em]">Step 0{step} Protocol</span>
              </div>
              <h1 className="text-3xl font-black uppercase tracking-tighter mb-4">{stepInfo.title}</h1>
              
              <div className={`p-5 rounded-2xl border-l-4 border-blue-600 mb-8 ${isDarkMode ? 'bg-blue-600/5' : 'bg-blue-50'}`}>
                <div className="flex items-center gap-2 text-blue-600 text-[10px] font-black uppercase tracking-widest mb-2">
                  <AlertCircle size={14} /> Rule of Engagement
                </div>
                <p className="text-xs leading-relaxed font-medium opacity-70">{stepInfo.rule}</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest opacity-40">Entry Name</label>
                  <input 
                    value={currentName}
                    onChange={(e) => setCurrentName(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleAddEntry()}
                    placeholder={stepInfo.label}
                    className={`w-full mt-2 p-4 rounded-xl text-sm font-bold border transition-all outline-none ${isDarkMode ? 'bg-white/5 border-white/10 focus:border-blue-500' : 'bg-white border-slate-200 focus:border-blue-600'}`}
                  />
                </div>
                
                {stepInfo.hasBalance && (
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-widest opacity-40">
                      Opening Balance (NGN){step === 1 ? ' *' : ''}
                    </label>
                    <input 
                      type="text"
                      value={currentBalance}
                      onChange={(e) => setCurrentBalance(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && handleAddEntry()}
                      placeholder={step === 1 ? "Must be greater than 0.00" : "0.00"}
                      className={`w-full mt-2 p-4 rounded-xl text-sm font-bold border transition-all outline-none ${isDarkMode ? 'bg-white/5 border-white/10 focus:border-blue-500' : 'bg-white border-slate-200 focus:border-blue-600'}`}
                    />
                    {step === 1 && (
                      <p className="text-[10px] text-amber-400/80 mt-1.5 font-medium">
                        Every bank account must have a balance greater than ₦0.00.
                      </p>
                    )}
                  </div>
                )}
                
                <button 
                  onClick={handleAddEntry} 
                  disabled={!currentName.trim() || (step === 1 && !(parseFloat(currentBalance.replace(/,/g, '')) > 0))}
                  className="w-full bg-blue-600 text-white py-4 rounded-xl shadow-lg shadow-blue-600/20 font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-blue-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus size={18} /> Add to Ledger
                </button>
              </div>
            </div>

            <div className="mt-auto flex justify-between items-center pt-8">
              {step > 1 ? (
                <button onClick={() => setStep(step - 1)} className="text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-blue-500 transition-all">
                  Back
                </button>
              ) : <div />}
              
              <button 
                onClick={step === 7 ? handleActivate : () => setStep(step + 1)}
                disabled={([1, 2, 3].includes(step) && stepInfo.list.length === 0) || isActivating}
                className="bg-blue-600 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-3 hover:bg-blue-500 transition-all shadow-xl shadow-blue-600/20 disabled:opacity-20 disabled:cursor-not-allowed"
                title={[1, 2, 3].includes(step) && stepInfo.list.length === 0 ? `Add at least one entry in ${stepInfo.title} before proceeding` : ''}
              >
                {isActivating ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>{step === 7 ? "Activate Node" : "Next Protocol"} <ArrowRight size={18} /></>
                )}
              </button>
            </div>
          </div>

          {/* List Display Panel */}
          <div className={`flex-1 p-12 overflow-y-auto ${isDarkMode ? 'bg-[#05070a]' : 'bg-white'}`}>
            <div className="max-w-xl mx-auto">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-xs font-black uppercase tracking-[0.3em] opacity-40">Live Protocol Display</h3>
                <span className="text-[10px] font-mono opacity-40">COUNT: {stepInfo.list.length}</span>
              </div>

              {stepInfo.list.length === 0 ? (
                <div className="h-64 border-2 border-dashed border-white/5 rounded-3xl flex flex-col items-center justify-center text-slate-600">
                  <div className="opacity-20 mb-4">{stepInfo.icon}</div>
                  <p className="text-xs uppercase font-bold tracking-widest opacity-20 text-center">
                    No entries detected in<br/>current buffer
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 animate-in fade-in duration-500">
                  {stepInfo.list.map((item, i) => (
                    <div key={i} className={`flex items-center justify-between p-4 rounded-2xl border transition-all group ${isDarkMode ? 'bg-[#0a0f1a] border-white/5 hover:border-blue-500/30' : 'bg-white border-slate-100 shadow-sm'}`}>
                      <div className="flex items-center gap-4">
                        <div className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold ${isDarkMode ? 'bg-black text-blue-500' : 'bg-slate-50 text-blue-600'}`}>
                          {item.code}
                        </div>
                        <div>
                          <p className="text-sm font-bold tracking-tight">{item.name}</p>
                          {item.balance > 0 && (
                            <p className="text-[10px] font-mono text-slate-500">
                              BAL: ₦{item.balance.toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>
                      <button onClick={() => removeEntry(i)} className="p-2 opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-500 transition-all">
                        <Trash2 size={16} />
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