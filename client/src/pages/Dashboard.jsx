import { useEffect, useState } from 'react';
import API from '../api/axios';
import { 
  LayoutDashboard, Wallet, BarChart3, Settings, LogOut, Shield, 
  Bell, Search, ChevronRight, ChevronDown, Sun, Moon 
} from 'lucide-react';
import GeneralJournal from './GeneralJournal';
import ProfitLossReport from '../components/ProfitLossReport';
import TrialBalance from '../components/TrialBalance';

const Dashboard = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Overview');
  const [isTreasuryOpen, setIsTreasuryOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);

  useEffect(() => {
    const syncDashboardData = async () => {
      try {
        const stored = localStorage.getItem("userInfo");
        if (!stored) {
          window.location.href = "/";
          return;
        }

        const userInfo = JSON.parse(stored);
        if (!userInfo.token) {
          window.location.href = "/";
          return;
        }

        // FETCH LIVE DATA FROM DATABASE
        const response = await API.get('/user/dashboard-data');



        // Strict Onboarding Check
        if (response.data.isOnboarded !== true) {
          window.location.href = "/dashboard/setup";
          return;
        }

        setUser(response.data);
      } catch (error) {
        console.error("Vault synchronization failed:", error);
        if (error.response?.status === 401) {
          localStorage.removeItem("userInfo");
          window.location.href = "/";
        }
      } finally {
        setLoading(false);
      }
    };

    syncDashboardData();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("userInfo");
    window.location.href = "/";
  };

  const getSum = (arr) => (
    arr ? arr.reduce((acc, item) => acc + (Number(item.balance) || 0), 0) : 0
  );

  // Synchronizing View
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-6"></div>
        <h3 className="text-xs font-black uppercase tracking-[0.4em] text-slate-500 animate-pulse">
          Synchronizing Treasury Nodes...
        </h3>
      </div>
    );
  }

  // Safety break if user fetch failed but loading finished
  if (!user) return null;

  const treasuryModules = [
    { id: 'Customers', label: 'All Customers' },
    { id: 'Vendors', label: 'All Vendors' },
    { id: 'BankTrans', label: 'Bank Transaction' },
    { id: 'BankReport', label: 'Bank Account Balance Report' },
    { id: 'Fiscal', label: 'Fiscal Calendar' },
    { id: 'LedgerCal', label: 'Ledger Calendar' },
    { id: 'Journal', label: 'General Journal' },
    { id: 'TrialBalance', label: 'Trial Balance' },
  ];

  const theme = {
    bg: isDarkMode ? 'bg-slate-950' : 'bg-slate-50',
    sidebar: isDarkMode ? 'bg-slate-950 border-slate-900' : 'bg-white border-slate-200',
    header: isDarkMode ? 'bg-slate-950/50 border-slate-900' : 'bg-white/80 border-slate-200',
    text: isDarkMode ? 'text-slate-200' : 'text-slate-900',
    card: isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm',
    input: isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-100 border-slate-200 text-slate-900',
    subText: isDarkMode ? 'text-slate-500' : 'text-slate-400'
  };

  return (
    <div className={`min-h-screen ${theme.bg} ${theme.text} font-sans flex overflow-hidden transition-colors duration-300`}>
      
      {/* SIDEBAR */}
      <aside className={`w-64 border-r ${theme.sidebar} flex flex-col shrink-0 transition-colors duration-300`}>
        <div className="p-6 flex items-center gap-3">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Shield size={20} className="text-white" />
          </div>
          <span className={`font-black tracking-tighter text-lg ${!isDarkMode ? 'text-slate-900' : ''}`}>TREASURY</span>
        </div>

        <nav className="flex-1 px-4 space-y-2 mt-4 overflow-y-auto">
          <NavItem 
            isDarkMode={isDarkMode}
            icon={<LayoutDashboard size={18} />} 
            label="Overview" 
            active={activeTab === 'Overview'} 
            onClick={() => setActiveTab('Overview')} 
          />
          
          <div className="space-y-1">
            <button 
              onClick={() => setIsTreasuryOpen(!isTreasuryOpen)}
              className={`flex items-center justify-between w-full px-4 py-3 rounded-xl transition-all group ${isTreasuryOpen ? (isDarkMode ? 'text-white' : 'text-blue-600') : 'text-slate-500 hover:bg-blue-500/5'}`}
            >
              <div className="flex items-center gap-3 text-sm font-bold uppercase tracking-wider">
                <Wallet size={18} />
                Treasury
              </div>
              {isTreasuryOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            
            {isTreasuryOpen && (
              <div className={`ml-9 space-y-1 border-l ${isDarkMode ? 'border-slate-800' : 'border-slate-200'} pl-2`}>
                {treasuryModules.map((module) => (
                  <button
                    key={module.id}
                    onClick={() => setActiveTab(module.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === module.id ? 'text-blue-500 bg-blue-500/5' : 'text-slate-500 hover:text-slate-400'}`}
                  >
                    {module.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <NavItem isDarkMode={isDarkMode} icon={<BarChart3 size={18} />} label="P&L Analytics" active={activeTab === 'Analytics'} onClick={() => setActiveTab('Analytics')} />
          <NavItem isDarkMode={isDarkMode} icon={<Settings size={18} />} label="Node Settings" />
        </nav>

        <div className={`p-4 border-t ${isDarkMode ? 'border-slate-900' : 'border-slate-100'}`}>
          <button onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-3 text-slate-500 hover:text-red-500 rounded-xl transition-all text-sm font-bold uppercase">
            <LogOut size={18} /> Logout
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className={`h-20 border-b ${theme.header} flex items-center justify-between px-8 backdrop-blur-md sticky top-0 z-10 shrink-0 transition-colors duration-300`}>
          <div className="relative w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input 
              type="text" 
              placeholder="Search Ledger..." 
              className={`w-full ${theme.input} rounded-full py-2 pl-10 pr-4 text-xs outline-none transition-all`}
            />
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`p-2 rounded-lg border transition-all ${isDarkMode ? 'border-slate-800 text-yellow-500 hover:bg-slate-900' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`}
            >
              {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <button className="text-slate-500 hover:text-blue-500 transition-colors relative">
              <Bell size={20} />
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-blue-600 rounded-full"></span>
            </button>
            <div className={`flex items-center gap-3 pl-6 border-l ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className="text-right">
                <p className={`text-xs font-bold uppercase tracking-tight ${!isDarkMode ? 'text-slate-900' : ''}`}>
                  {user.fullName || "Admin Node"}
                </p>
                <p className="text-[10px] text-slate-500 font-medium">Node Admin</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white shadow-lg shadow-blue-600/20">
                {user.fullName?.charAt(0) || "A"}
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8">
          {activeTab === 'Overview' && (
            <section className="animate-in fade-in duration-500">
              <div className="mb-8 flex justify-between items-end">
                <div>
                  <h2 className={`text-2xl font-bold tracking-tight ${!isDarkMode ? 'text-slate-900' : ''}`}>System Overview</h2>
                  <p className={theme.subText}>Live ledger distribution from database nodes.</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.3em] mb-1">Total Treasury Position</p>
                  <p className={`text-2xl font-black ${!isDarkMode ? 'text-slate-900' : ''}`}>
                    ₦{getSum(user.banks).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <StatCard isDarkMode={isDarkMode} title="Treasury Nodes" value={`${user.banks?.length || 0} Banks Active`} trend={`₦${getSum(user.banks).toLocaleString()}`} />
                <StatCard isDarkMode={isDarkMode} title="Asset Registry" value={`${user.assets?.length || 0} Assets Map`} trend={`Value: ₦${getSum(user.assets).toLocaleString()}`} />
                <StatCard isDarkMode={isDarkMode} title="Receivables" value={`${user.customers?.length || 0} Customers`} trend={`Current: ₦${getSum(user.customers).toLocaleString()}`} />
                <StatCard isDarkMode={isDarkMode} title="Payables" value={`${user.vendors?.length || 0} Vendors`} trend={`Due: ₦${getSum(user.vendors).toLocaleString()}`} />
                <StatCard isDarkMode={isDarkMode} title="Liabilities" value={`${user.liabilities?.length || 0} Liabilities`} trend={`Due: ₦${getSum(user.liabilities).toLocaleString()}`} />
                <StatCard isDarkMode={isDarkMode} title="Income Streams" value={`${user.revenue?.length || 0} Channels`} trend="Status: Operational" />
                <StatCard isDarkMode={isDarkMode} title="Cost Centers" value={`${user.expenses?.length || 0} Categories`} trend="Status: Monitoring" />
              </div>
            </section>
          )}

          {activeTab === 'Journal' && <GeneralJournal user={user} isDarkMode={isDarkMode} setActiveTab={setActiveTab} />}
          
          {activeTab === 'Fiscal' && <FiscalCalendar user={user} isDarkMode={isDarkMode} />}
          {activeTab === 'Analytics' && <ProfitLossReport isDarkMode={isDarkMode} />}
          {activeTab === 'TrialBalance' && <TrialBalance isDarkMode={isDarkMode} />}

          {!['Overview', 'Journal', 'Fiscal', 'Analytics', 'TrialBalance'].includes(activeTab) && (
            <div className={`bg-slate-900/10 border-2 border-dashed ${isDarkMode ? 'border-slate-800' : 'border-slate-200'} rounded-[2rem] p-20 flex flex-col items-center text-center`}>
              <Shield size={40} className="text-blue-500/20 mb-4" />
              <h3 className={`text-xs font-black uppercase tracking-[0.4em] ${theme.subText}`}>Initializing {activeTab} Module...</h3>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

// HELPER COMPONENTS
const NavItem = ({ icon, label, active = false, onClick, isDarkMode }) => (
  <button 
    onClick={onClick}
    className={`flex items-center justify-between w-full px-4 py-3 rounded-xl transition-all group ${active ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : `text-slate-500 hover:bg-blue-500/5 ${!isDarkMode ? 'hover:text-blue-600' : ''}`}`}
  >
    <div className="flex items-center gap-3 text-sm font-bold uppercase tracking-wider">
      {icon} {label}
    </div>
    {active && <ChevronRight size={14} />}
  </button>
);

const FiscalCalendar = ({ user, isDarkMode }) => {
  const [fiscalYear, setFiscalYear] = useState("2026-2027");

  const periods = [
    { p: 1, month: "April", year: 2026, status: "Open" },
    { p: 2, month: "May", year: 2026, status: "Open" },
    { p: 3, month: "June", year: 2026, status: "Open" },
    { p: 4, month: "July", year: 2026, status: "Open" },
    { p: 5, month: "August", year: 2026, status: "Open" },
    { p: 6, month: "September", year: 2026, status: "Open" },
    { p: 7, month: "October", year: 2026, status: "Open" },
    { p: 8, month: "November", year: 2026, status: "Open" },
    { p: 9, month: "December", year: 2026, status: "Open" },
    { p: 10, month: "January", year: 2027, status: "Open" },
    { p: 11, month: "February", year: 2027, status: "Open" },
    { p: 12, month: "March", year: 2027, status: "Open" },
  ];

  return (
    <div className="animate-in fade-in duration-500">
      <div className="mb-8 flex justify-between items-center">
        <div>
          <h2 className={`text-2xl font-bold tracking-tight ${!isDarkMode ? 'text-slate-900' : ''}`}>Fiscal Calendar</h2>
          <p className="text-slate-500 text-sm">Define the boundaries for financial posting.</p>
        </div>
        <select 
          value={fiscalYear}
          onChange={(e) => setFiscalYear(e.target.value)}
          className={`p-3 rounded-xl border text-xs font-bold outline-none ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
        >
          <option>2025-2026</option>
          <option>2026-2027</option>
        </select>
      </div>

      <div className={`rounded-[2rem] border ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200'} overflow-hidden`}>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className={`border-b ${isDarkMode ? 'border-slate-800' : 'border-slate-100'}`}>
              <th className="p-6 text-[10px] font-black uppercase tracking-widest text-blue-500">Period</th>
              <th className="p-6 text-[10px] font-black uppercase tracking-widest text-blue-500">Timeline</th>
              <th className="p-6 text-[10px] font-black uppercase tracking-widest text-blue-500">Status</th>
              <th className="p-6 text-[10px] font-black uppercase tracking-widest text-blue-500 text-right">Control</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((item) => (
              <tr key={item.p} className={`border-b last:border-0 ${isDarkMode ? 'border-slate-800/50 hover:bg-white/5' : 'border-slate-50 hover:bg-slate-50'}`}>
                <td className="p-6">
                  <span className="font-mono text-xs opacity-50 mr-2">{item.p.toString().padStart(2, '0')}</span>
                  <span className="font-bold text-sm">Period {item.p}</span>
                </td>
                <td className="p-6 font-medium text-sm text-slate-500">{item.month} {item.year}</td>
                <td className="p-6">
                  <div className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full ${item.status === 'Open' ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                    <span className={`text-[10px] font-black uppercase tracking-widest ${item.status === 'Open' ? 'text-green-500' : 'text-red-500'}`}>
                      {item.status}
                    </span>
                  </div>
                </td>
                <td className="p-6 text-right">
                  <button className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-all ${isDarkMode ? 'border-slate-800 hover:bg-white hover:text-black' : 'border-slate-200 hover:bg-slate-900 hover:text-white'}`}>
                    {item.status === 'Open' ? 'Close Period' : 'Re-Open'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const StatCard = ({ title, value, trend, isDarkMode }) => (
  <div className={`p-6 rounded-[1.5rem] border transition-all ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
    <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mb-1">{title}</p>
    <p className={`text-2xl font-black mb-2 ${!isDarkMode ? 'text-slate-900' : ''}`}>{value}</p>
    <span className="text-[10px] font-bold px-2 py-1 rounded-md bg-blue-500/10 text-blue-500">
      {trend}
    </span>
  </div>
);

export default Dashboard;