import { useEffect, useState, useRef, useCallback } from 'react';
import API from '../api/axios';
import { 
  LayoutDashboard, Wallet, BarChart3, Settings, LogOut, Shield, Crown, Target, Menu, Megaphone,
  Bell, Search, ChevronRight, ChevronDown, Sun, Moon, Eye, EyeOff, MessageSquarePlus,
  X, FileText, Layers, AlertTriangle, ShieldAlert, Info, CheckCircle2, RefreshCw
} from 'lucide-react';
import GeneralJournal from './GeneralJournal';
import ProfitLossReport from '../components/ProfitLossReport';
import BalanceSheet from '../components/BalanceSheet';
import CashFlowStatement from '../components/CashFlowStatement';
import TrialBalance from '../components/TrialBalance';
import CashBankManagement from '../components/CashBankManagement';
import CustomersManagement from '../components/CustomersManagement';
import VendorsManagement from '../components/VendorsManagement';
import FiscalPeriods from '../components/FiscalPeriods';
import SettingsAndCOA from '../components/SettingsAndCOA';
import SuperAdminConsole from '../components/SuperAdminConsole';
import BudgetPlanning from '../components/BudgetPlanning';
import ProFeatureGate, { ProBadge, hasProAccess } from '../components/ProFeatureGate';
import VoucherDetailModal from '../components/VoucherDetailModal';
import FeedbackModal from '../components/FeedbackModal';
import UpgradeProModal from '../components/UpgradeProModal';
import Logo from '../components/Logo';
import LoadingScreen from '../components/LoadingScreen';

const getAlertKey = (a) => `${a.id}|${a.title}|${a.amount ?? ''}|${a.message || ''}`;

const Dashboard = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Overview');
  const [isTreasuryOpen, setIsTreasuryOpen] = useState(false);
  const [isReportsOpen, setIsReportsOpen] = useState(true);
  // Default to Light Mode on login; user can toggle Night Mode anytime (persisted in localStorage)
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('ti_theme') === 'dark');
  const [balancesHidden, setBalancesHidden] = useState(false);
  const [overviewData, setOverviewData] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // User Feedback / Complaint Modal, Upgrade Pro Modal, Announcements & Mobile Navigation Drawer
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState([]);

  // Global Ledger Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState({ accounts: [], vouchers: [] });
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);

  // Live Header Alerts state + Read tracking (clears badge once viewed!)
  const [alerts, setAlerts] = useState([]);
  const [readAlertKeys, setReadAlertKeys] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertsContainerRef = useRef(null);

  // Clickable Voucher Detail Modal state (used by Overview Recent Transactions & Global Search)
  const [selectedVoucherId, setSelectedVoucherId] = useState(null);

  useEffect(() => {
    localStorage.setItem('ti_theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  const alertUserKey = user?._id || user?.email || null;

  useEffect(() => {
    if (!alertUserKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(`ti_read_alerts_${alertUserKey}`) || '[]');
      if (Array.isArray(saved)) setReadAlertKeys(saved);
    } catch {
      setReadAlertKeys([]);
    }
    try {
      const dismissed = JSON.parse(localStorage.getItem(`ti_dismissed_ann_${alertUserKey}`) || '[]');
      if (Array.isArray(dismissed)) setDismissedAnnouncementIds(dismissed);
    } catch {
      setDismissedAnnouncementIds([]);
    }
  }, [alertUserKey]);

  const dismissAnnouncement = (id) => {
    setDismissedAnnouncementIds((prev) => {
      const next = Array.from(new Set([...prev, id])).slice(-50);
      if (alertUserKey) {
        try {
          localStorage.setItem(`ti_dismissed_ann_${alertUserKey}`, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  useEffect(() => {
    if (!user) return;
    API.get('/billing/announcements')
      .then((res) => setAnnouncements(res.data?.announcements || []))
      .catch(() => setAnnouncements([]));
  }, [user]);

  const markAlertsRead = useCallback(
    (listToMark) => {
      if (!Array.isArray(listToMark) || listToMark.length === 0) return;
      const newKeys = listToMark.map(getAlertKey);
      setReadAlertKeys((prev) => {
        const merged = Array.from(new Set([...prev, ...newKeys])).slice(-100);
        if (alertUserKey) {
          try {
            localStorage.setItem(`ti_read_alerts_${alertUserKey}`, JSON.stringify(merged));
          } catch {
            // ignore storage errors
          }
        }
        return merged;
      });
    },
    [alertUserKey]
  );

  // If the dropdown is open when refreshed alerts arrive, mark them read automatically too
  useEffect(() => {
    if (alertsOpen && alerts.length > 0) {
      markAlertsRead(alerts);
    }
  }, [alertsOpen, alerts, markAlertsRead]);

  const unreadAlerts = alerts.filter((a) => !readAlertKeys.includes(getAlertKey(a)));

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
        if (error.response?.status === 401 || error.response?.data?.code === 'ACCOUNT_SUSPENDED') {
          localStorage.removeItem("userInfo");
          window.location.href = "/";
        }
      } finally {
        setLoading(false);
      }
    };

    syncDashboardData();
  }, []);

  useEffect(() => {
    const fetchOverview = async () => {
      setOverviewLoading(true);
      try {
        const { data } = await API.get('/reports/overview');
        setOverviewData(data);
      } catch (err) {
        console.error('Overview fetch failed:', err);
      } finally {
        setOverviewLoading(false);
      }
    };

    if (activeTab === 'Overview') {
      fetchOverview();
    }
  }, [activeTab]);

  // Fetch Live Header Alerts (runs after login & whenever switching tabs so counts stay fresh)
  const fetchAlerts = useCallback(async () => {
    if (!user) return;
    setAlertsLoading(true);
    try {
      const { data } = await API.get('/reports/alerts');
      setAlerts(data?.alerts || []);
    } catch (err) {
      console.error('Alerts fetch failed:', err);
    } finally {
      setAlertsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchAlerts();
    }
  }, [user, activeTab, fetchAlerts]);

  // Debounced Global Ledger Search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults({ accounts: [], vouchers: [] });
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await API.get('/reports/global-search', { params: { q: trimmed } });
        if (!cancelled) {
          setSearchResults({
            accounts: data?.accounts || [],
            vouchers: data?.vouchers || [],
          });
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Global search failed:', err);
          setSearchResults({ accounts: [], vouchers: [] });
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Keyboard shortcut (Ctrl+K / Cmd+K) + outside click close for Search & Alerts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setAlertsOpen(false);
      }
    };

    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
      if (alertsContainerRef.current && !alertsContainerRef.current.contains(e.target)) {
        setAlertsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    setMobileNavOpen(false);
  };

  const navigateToTab = (tabId) => {
    if (['CashBank', 'Customers', 'Vendors', 'Fiscal', 'Journal', 'TrialBalance'].includes(tabId)) {
      setIsTreasuryOpen(true);
    }
    if (['Analytics', 'BalanceSheet', 'CashFlow'].includes(tabId)) {
      setIsReportsOpen(true);
    }
    selectTab(tabId);
  };

  const handleLogout = () => {
    setIsLoggingOut(true);
    setTimeout(() => {
      localStorage.removeItem("userInfo");
      window.location.href = "/";
    }, 1000);
  };

  if (isLoggingOut) {
    return (
      <LoadingScreen
        isDarkMode={isDarkMode}
        message="Signing Out..."
        submessage="Closing your session safely..."
      />
    );
  }

  // Synchronizing View
  if (loading) {
    return (
      <LoadingScreen
        isDarkMode={isDarkMode}
        message="Loading Your Workspace..."
        submessage="Syncing your accounts, balances, and financial statements..."
      />
    );
  }

  // Safety break if user fetch failed but loading finished
  if (!user) return null;

  const treasuryModules = [
    { id: 'CashBank', label: 'Cash & Bank Management' },
    { id: 'Customers', label: 'All Customers' },
    { id: 'Vendors', label: 'All Vendors' },
    { id: 'Fiscal', label: 'Fiscal Periods' },
    { id: 'Journal', label: 'General Journal' },
    { id: 'TrialBalance', label: 'Trial Balance' },
  ];

  const reportModules = [
    { id: 'Analytics', label: 'Profit & Loss (P&L)' },
    { id: 'BalanceSheet', label: 'Balance Sheet' },
    { id: 'CashFlow', label: 'Cash Flow Statement' },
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
    <div className={`h-screen ${theme.bg} ${theme.text} font-sans flex overflow-hidden transition-colors duration-300 relative`}>

      {/* MOBILE DRAWER BACKDROP */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs lg:hidden animate-in fade-in duration-150"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* SIDEBAR (Pinned on desktop >= lg; smooth slide-over drawer on mobile/tablet) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 lg:w-64 lg:static lg:translate-x-0 h-full border-r ${theme.sidebar} flex flex-col shrink-0 transition-transform duration-200 ease-out ${
          mobileNavOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="p-5 lg:p-6 flex items-center justify-between gap-3">
          <Logo size="sm" variant="full" isDarkMode={isDarkMode} />
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className={`lg:hidden p-1.5 rounded-lg border ${
              isDarkMode ? 'border-slate-800 text-slate-400 hover:text-white' : 'border-slate-200 text-slate-500 hover:text-slate-900'
            }`}
            aria-label="Close navigation menu"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="flex-1 px-4 space-y-2 mt-2 lg:mt-4 overflow-y-auto">
          <NavItem 
            isDarkMode={isDarkMode}
            icon={<LayoutDashboard size={18} />} 
            label="Overview" 
            active={activeTab === 'Overview'} 
            onClick={() => selectTab('Overview')} 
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
                    onClick={() => selectTab(module.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === module.id ? 'text-blue-500 bg-blue-500/5' : 'text-slate-500 hover:text-slate-400'}`}
                  >
                    {module.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <button
              onClick={() => setIsReportsOpen(!isReportsOpen)}
              className={`flex items-center justify-between w-full px-4 py-3 rounded-xl transition-all group ${
                isReportsOpen || ['Analytics', 'BalanceSheet', 'CashFlow'].includes(activeTab)
                  ? isDarkMode
                    ? 'text-white'
                    : 'text-blue-600'
                  : 'text-slate-500 hover:bg-blue-500/5'
              }`}
            >
              <div className="flex items-center gap-3 text-sm font-bold uppercase tracking-wider">
                <BarChart3 size={18} />
                Reports
              </div>
              {isReportsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {isReportsOpen && (
              <div className={`ml-9 space-y-1 border-l ${isDarkMode ? 'border-slate-800' : 'border-slate-200'} pl-2`}>
                {reportModules.map((mod) => (
                  <button
                    key={mod.id}
                    onClick={() => selectTab(mod.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
                      activeTab === mod.id ? 'text-blue-500 bg-blue-500/5' : 'text-slate-500 hover:text-slate-400'
                    }`}
                  >
                    {mod.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <NavItem
            isDarkMode={isDarkMode}
            icon={<Target size={18} />}
            label="Budget & Planning"
            active={activeTab === 'Budget'}
            onClick={() => selectTab('Budget')}
            badge={
              <ProBadge
                locked={!hasProAccess(user)}
                label="PRO"
                isDarkMode={activeTab === 'Budget' ? true : isDarkMode}
              />
            }
          />

          <NavItem isDarkMode={isDarkMode} icon={<Settings size={18} />} label="COA & Settings" active={activeTab === 'Settings'} onClick={() => selectTab('Settings')} />

          {user?.role === 'superadmin' && (
            <div className={`pt-3 mt-3 border-t ${isDarkMode ? 'border-slate-900' : 'border-slate-100'}`}>
              <p className="px-4 mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-500">
                Platform Oversight
              </p>
              <NavItem
                isDarkMode={isDarkMode}
                icon={<Crown size={18} />}
                label="Super Admin"
                active={activeTab === 'SuperAdmin'}
                onClick={() => selectTab('SuperAdmin')}
              />
            </div>
          )}
        </nav>

        <div className={`p-4 border-t space-y-1 ${isDarkMode ? 'border-slate-900' : 'border-slate-100'}`}>
          {user?.role !== 'superadmin' && !hasProAccess(user) && (
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setUpgradeOpen(true);
              }}
              className="flex items-center justify-between gap-2 w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all text-xs font-bold uppercase tracking-wider mb-1"
            >
              <span className="flex items-center gap-2.5">
                <Crown size={16} /> Upgrade to Pro
              </span>
              <ChevronRight size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setFeedbackOpen(true);
            }}
            className={`flex items-center gap-3 w-full px-4 py-2.5 rounded-xl transition-all text-xs font-bold uppercase tracking-wider ${
              isDarkMode
                ? 'text-slate-400 hover:bg-slate-900 hover:text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <MessageSquarePlus size={17} /> Feedback &amp; Support
          </button>
          <button onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-2.5 text-slate-500 hover:text-red-500 rounded-xl transition-all text-xs font-bold uppercase tracking-wider">
            <LogOut size={17} /> Logout
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT (Scrolls independently inside viewport) */}
      <main className="flex-1 h-full flex flex-col min-w-0 overflow-hidden">
        <header className={`h-16 sm:h-20 border-b ${theme.header} flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-8 backdrop-blur-md sticky top-0 z-30 shrink-0 transition-colors duration-300`}>
          {/* LEFT: MOBILE MENU TOGGLE + GLOBAL LEDGER SEARCH */}
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className={`lg:hidden p-2 rounded-lg border shrink-0 transition-all ${
                isDarkMode
                  ? 'border-slate-800 text-slate-300 hover:bg-slate-900'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>

            <div ref={searchContainerRef} className="relative flex-1 min-w-0 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={15} />
              <input 
                ref={searchInputRef}
                type="text" 
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search accounts, vouchers..." 
                className={`w-full ${theme.input} border rounded-full py-2 pl-9 pr-8 sm:pr-20 text-xs outline-none focus:border-blue-500 transition-all`}
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults({ accounts: [], vouchers: [] });
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5"
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              ) : (
                <span className={`hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${isDarkMode ? 'border-slate-700 bg-slate-900 text-slate-500' : 'border-slate-300 bg-white text-slate-400'}`}>
                  Ctrl K
                </span>
              )}

              {/* SEARCH RESULTS DROPDOWN (Mobile full-width safe) */}
              {searchOpen && searchQuery.trim().length >= 2 && (
                <div
                  className={`fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:left-0 sm:right-0 sm:top-auto sm:mt-2 rounded-2xl border shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150 ${
                    isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
                  }`}
                >
                {searchLoading ? (
                  <div className="px-5 py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <RefreshCw size={14} className="animate-spin text-blue-500" />
                    Searching live ledger...
                  </div>
                ) : searchResults.accounts.length === 0 && searchResults.vouchers.length === 0 ? (
                  <div className="px-5 py-6 text-center text-xs text-slate-400">
                    No accounts or journal vouchers matched <strong className={isDarkMode ? 'text-slate-200' : 'text-slate-800'}>"{searchQuery.trim()}"</strong>.
                  </div>
                ) : (
                  <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-800/40">
                    {/* Matched Accounts */}
                    {searchResults.accounts.length > 0 && (
                      <div className="p-2">
                        <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                          <Layers size={11} /> Chart of Accounts ({searchResults.accounts.length})
                        </p>
                        {searchResults.accounts.map((acc) => (
                          <button
                            key={acc._id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigateToTab(acc.targetTab);
                            }}
                            className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                              isDarkMode ? 'hover:bg-slate-900' : 'hover:bg-slate-100'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-semibold text-slate-400">
                                  {acc.accountCode}
                                </span>
                                <span className="text-xs font-semibold truncate">{acc.accountName}</span>
                              </div>
                              <p className="text-[10px] text-slate-500">{acc.category}</p>
                            </div>
                            <span className="font-mono text-xs font-semibold shrink-0">
                              {balancesHidden ? '₦ ••••••' : `₦${Number(acc.balance || 0).toLocaleString()}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Matched Vouchers */}
                    {searchResults.vouchers.length > 0 && (
                      <div className="p-2">
                        <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                          <FileText size={11} /> Journal Vouchers ({searchResults.vouchers.length})
                        </p>
                        {searchResults.vouchers.map((v) => (
                          <button
                            key={v._id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setSelectedVoucherId(v._id);
                            }}
                            className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                              isDarkMode ? 'hover:bg-slate-900' : 'hover:bg-slate-100'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-semibold text-blue-500">
                                  {v.voucherNumber}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                    v.status === 'Posted'
                                      ? 'bg-emerald-500/10 text-emerald-500'
                                      : 'bg-amber-500/10 text-amber-500'
                                  }`}
                                >
                                  {v.status}
                                </span>
                              </div>
                              <p className="text-xs font-medium truncate mt-0.5">{v.description}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-xs font-semibold">
                                {balancesHidden ? '₦ ••••••' : `₦${Number(v.totalDebit || 0).toLocaleString()}`}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {new Date(v.entryDate).toLocaleDateString('en-NG', { day: '2-digit', month: 'short' })}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button 
              onClick={() => setBalancesHidden(!balancesHidden)}
              className={`p-2 rounded-lg border transition-all ${isDarkMode ? 'border-slate-800 text-slate-400 hover:bg-slate-900' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`}
              title={balancesHidden ? 'Show balances' : 'Hide balances'}
            >
              {balancesHidden ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>

            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`p-2 rounded-lg border transition-all ${isDarkMode ? 'border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-900' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`}
              title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {/* LIVE HEADER ALERTS BELL */}
            <div ref={alertsContainerRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !alertsOpen;
                  setAlertsOpen(next);
                  if (next) {
                    markAlertsRead(alerts);
                    fetchAlerts();
                  }
                }}
                className={`p-2 rounded-lg border transition-all relative ${
                  alertsOpen
                    ? 'border-blue-500/50 bg-slate-500/10 text-blue-600'
                    : isDarkMode
                    ? 'border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-blue-400'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-blue-600'
                }`}
                title="Live Treasury Alerts"
              >
                <Bell size={18} />
                {unreadAlerts.length > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center text-white shadow ${
                      unreadAlerts.some((a) => a.severity === 'danger')
                        ? 'bg-rose-600'
                        : unreadAlerts.some((a) => a.severity === 'warning')
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-blue-600'
                    }`}
                  >
                    {unreadAlerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div
                  className={`fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-2xl border shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150 ${
                    isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
                  }`}
                >
                  <div className={`px-4 py-3 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'}`}>
                    <div>
                      <p className="text-xs font-black uppercase tracking-wider">Treasury Alerts</p>
                      <p className="text-[10px] text-slate-500">
                        {unreadAlerts.length > 0
                          ? `${unreadAlerts.length} unread notification${unreadAlerts.length > 1 ? 's' : ''}`
                          : 'All notifications read'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {unreadAlerts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => markAlertsRead(alerts)}
                          className="text-[10px] font-bold text-blue-600 hover:text-blue-500 px-2 py-1 rounded-lg"
                        >
                          Mark read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={fetchAlerts}
                        disabled={alertsLoading}
                        className={`p-1.5 rounded-lg transition-colors ${isDarkMode ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-200 text-slate-500'}`}
                        title="Refresh alerts"
                      >
                        <RefreshCw size={13} className={alertsLoading ? 'animate-spin text-blue-500' : ''} />
                      </button>
                    </div>
                  </div>

                  <div className={`max-h-96 overflow-y-auto divide-y ${isDarkMode ? 'divide-slate-800/40' : 'divide-slate-100'}`}>
                    {alertsLoading && alerts.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">Checking ledger health...</div>
                    ) : alerts.length === 0 ? (
                      <div className="p-6 text-center space-y-2">
                        <CheckCircle2 size={26} className="mx-auto text-emerald-500" />
                        <p className="text-xs font-bold">All Clear!</p>
                        <p className="text-[11px] text-slate-500">
                          No unposted drafts, locked periods, or outstanding warnings right now.
                        </p>
                      </div>
                    ) : (
                      alerts.map((alert) => {
                        const isUnread = !readAlertKeys.includes(getAlertKey(alert));
                        const sevStyle =
                          alert.severity === 'danger'
                            ? { icon: ShieldAlert, wrap: 'bg-rose-500/15 text-rose-500' }
                            : alert.severity === 'warning'
                            ? { icon: AlertTriangle, wrap: 'bg-amber-500/15 text-amber-600' }
                            : { icon: Info, wrap: 'bg-blue-500/15 text-blue-600' };
                        const SevIcon = sevStyle.icon;

                        return (
                          <div
                            key={alert.id}
                            className={`p-4 flex items-start gap-3 transition-colors ${
                              isDarkMode ? 'hover:bg-slate-900/60' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${sevStyle.wrap}`}>
                              <SevIcon size={15} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-bold leading-snug">{alert.title}</p>
                                {isUnread && <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                                {alert.message}
                                {typeof alert.amount === 'number' && (
                                  <span className={`font-mono font-bold ml-1 ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>
                                    {balancesHidden ? '₦ ••••••' : `₦${alert.amount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                  </span>
                                )}
                              </p>
                              {alert.targetTab && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    markAlertsRead([alert]);
                                    setAlertsOpen(false);
                                    navigateToTab(alert.targetTab);
                                  }}
                                  className="mt-2 text-[10px] font-black uppercase tracking-wider text-blue-600 hover:text-blue-500 transition-colors"
                                >
                                  {alert.actionLabel || 'Review'} →
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className={`flex items-center gap-2 sm:gap-3 pl-2 sm:pl-4 md:pl-6 border-l ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className="hidden md:block text-right">
                <p className={`text-xs font-bold uppercase tracking-tight ${!isDarkMode ? 'text-slate-900' : ''}`}>
                  {user.fullName || "Admin Node"}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {user.role === 'superadmin'
                    ? 'Super Admin · All Access'
                    : user.plan === 'pro'
                    ? 'Treasury Member · V2 Pro'
                    : user.plan === 'beta'
                    ? 'Treasury Member · V2 Beta'
                    : 'Treasury Member · V1 Free'}
                </p>
              </div>
              <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs border shrink-0 ${
                isDarkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-slate-900 border-slate-900 text-white'
              }`}>
                {user.fullName?.charAt(0) || "A"}
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {/* PLATFORM-WIDE ANNOUNCEMENT BANNERS */}
          {announcements.filter((a) => !dismissedAnnouncementIds.includes(a._id)).length > 0 && (
            <div className="space-y-2.5 mb-5">
              {announcements
                .filter((a) => !dismissedAnnouncementIds.includes(a._id))
                .map((ann) => {
                  const tone =
                    ann.type === 'warning'
                      ? isDarkMode
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                      : ann.type === 'feature'
                      ? isDarkMode
                        ? 'bg-blue-600/10 border-blue-500/30 text-slate-100'
                        : 'bg-blue-50 border-blue-200 text-slate-900'
                      : isDarkMode
                      ? 'bg-slate-900 border-slate-800 text-slate-200'
                      : 'bg-white border-slate-200 text-slate-900 shadow-xs';
                  return (
                    <div
                      key={ann._id}
                      className={`px-4 py-3 rounded-2xl border flex items-start justify-between gap-3 text-xs animate-in fade-in duration-200 ${tone}`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Megaphone
                          size={15}
                          className={`shrink-0 mt-0.5 ${
                            ann.type === 'warning' ? 'text-amber-500' : 'text-blue-600'
                          }`}
                        />
                        <div className="min-w-0">
                          <span className="font-bold mr-2">{ann.title}:</span>
                          <span className={isDarkMode ? 'text-slate-300' : 'text-slate-700'}>
                            {ann.message}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => dismissAnnouncement(ann._id)}
                        className="p-1 rounded-lg opacity-60 hover:opacity-100 shrink-0"
                        title="Dismiss announcement"
                        aria-label="Dismiss announcement"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
            </div>
          )}

          {activeTab === 'Overview' && (
            <section className="animate-in fade-in duration-500 space-y-6 sm:space-y-8">
              {/* PAGE HEADER */}
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
                <div>
                  <h2 className={`text-xl sm:text-2xl font-bold tracking-tight ${!isDarkMode ? 'text-slate-900' : ''}`}>
                    Treasury Overview
                  </h2>
                  <p className={`text-xs sm:text-sm mt-0.5 ${theme.subText}`}>Live ledger cockpit — real-time position from posted vouchers.</p>
                </div>
                <div className="flex flex-wrap gap-2 sm:gap-3">
                  <button
                    onClick={() => navigateToTab('Journal')}
                    className="px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white transition-all"
                  >
                    + Record Transaction
                  </button>
                  <button
                    onClick={() => navigateToTab('Analytics')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'}`}
                  >
                    View P&L Report
                  </button>
                </div>
              </div>

              {/* KPI CARDS */}
              {overviewLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className={`p-6 rounded-2xl border animate-pulse ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <div className="h-3 w-24 bg-slate-800 rounded mb-3" />
                      <div className="h-8 w-32 bg-slate-800 rounded mb-2" />
                      <div className="h-3 w-16 bg-slate-800 rounded" />
                    </div>
                  ))}
                </div>
              ) : overviewData ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* Liquid Capital */}
                  <div 
                    onClick={() => navigateToTab('CashBank')}
                    className={`p-6 rounded-2xl border cursor-pointer transition-all group ${isDarkMode ? 'bg-slate-900/70 border-slate-800 hover:border-slate-700' : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'}`}
                    title="Open Cash and Bank Management"
                  >
                    <div className="flex items-center justify-between text-slate-500 mb-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider">Liquid Capital</p>
                      <ChevronRight size={14} className="group-hover:translate-x-1 text-slate-400 group-hover:text-blue-500 transition-all" />
                    </div>
                    <p className={`text-2xl font-bold font-mono mb-2 ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                      {balancesHidden ? '₦ ••••••' : `₦${(overviewData.liquidCapital || 0).toLocaleString()}`}
                    </p>
                    <span className="text-[11px] font-medium text-slate-500 group-hover:text-blue-500 transition-colors">
                      Cash &amp; Bank Accounts →
                    </span>
                  </div>

                  {/* Net Worth */}
                  <div className={`p-6 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                    <p className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider mb-2">Net Worth</p>
                    <p className={`text-2xl font-bold font-mono mb-2 ${overviewData.netWorth >= 0 ? (isDarkMode ? 'text-white' : 'text-slate-900') : 'text-rose-500'}`}>
                      {balancesHidden ? '₦ ••••••' : `₦${(overviewData.netWorth || 0).toLocaleString()}`}
                    </p>
                    <span className="text-[11px] font-medium text-slate-500">
                      Assets − Liabilities
                    </span>
                  </div>

                  {/* This Month P&L */}
                  <div className={`p-6 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                    <p className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider mb-2">This Month P&L</p>
                    <p className={`text-2xl font-bold font-mono mb-2 ${overviewData.monthly?.isProfitable ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {balancesHidden ? '₦ ••••••' : `${overviewData.monthly?.isProfitable ? '+' : '-'}₦${Math.abs(overviewData.monthly?.net || 0).toLocaleString()}`}
                    </p>
                    <span className={`text-[11px] font-semibold ${overviewData.monthly?.isProfitable ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {overviewData.monthly?.isProfitable ? '▲ Profit' : '▼ Loss'} · {overviewData.monthly?.margin || '0.0'}% margin
                    </span>
                  </div>

                  {/* Monthly Burn */}
                  <div className={`p-6 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                    <p className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider mb-2">Monthly Burn</p>
                    <p className={`text-2xl font-bold font-mono mb-2 ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                      {balancesHidden ? '₦ ••••••' : `₦${(overviewData.monthly?.expense || 0).toLocaleString()}`}
                    </p>
                    <span className="text-[11px] font-medium text-slate-500">
                      Total Expenses This Month
                    </span>
                  </div>
                </div>
              ) : (
                <div className={`p-8 rounded-2xl border border-dashed text-center ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                  <p className="text-slate-500 text-sm">No ledger data yet. Post your first journal voucher to see live metrics.</p>
                  <button onClick={() => navigateToTab('Journal')} className="mt-4 px-4 py-2 rounded-xl text-xs font-bold uppercase bg-blue-600 text-white hover:bg-blue-500 transition-all">
                    Open General Journal
                  </button>
                </div>
              )}

              {/* RECENT TRANSACTIONS */}
              {overviewData && overviewData.recentTransactions?.length > 0 && (
                <div>
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                    <div>
                      <h3 className={`text-xs font-bold uppercase tracking-widest ${!isDarkMode ? 'text-slate-900' : 'text-slate-200'}`}>Recent Transactions</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">Click any row to inspect its full double-entry voucher</p>
                    </div>
                    <button onClick={() => navigateToTab('Journal')} className="text-blue-500 text-xs font-semibold hover:underline shrink-0">
                      View All Vouchers →
                    </button>
                  </div>
                  <div className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left border-collapse">
                      <thead>
                        <tr className={`border-b ${isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50/70'}`}>
                          <th className="px-6 py-3.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Voucher</th>
                          <th className="px-6 py-3.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Description</th>
                          <th className="px-6 py-3.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Type</th>
                          <th className="px-6 py-3.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Date</th>
                          <th className="px-6 py-3.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 text-right">Amount (₦)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overviewData.recentTransactions.map((tx, i) => (
                          <tr
                            key={tx._id || i}
                            onClick={() => (tx._id ? setSelectedVoucherId(tx._id) : navigateToTab('Journal'))}
                            title="Click to inspect full double-entry voucher"
                            className={`border-b last:border-0 cursor-pointer transition-colors group ${isDarkMode ? 'border-slate-800/50 hover:bg-slate-800/40' : 'border-slate-100 hover:bg-slate-50'}`}
                          >
                            <td className="px-6 py-4 font-mono text-xs font-semibold group-hover:text-blue-500 group-hover:underline">{tx.voucherNumber}</td>
                            <td className="px-6 py-4 text-xs font-medium">{tx.description}</td>
                            <td className="px-6 py-4">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                                {tx.journalType}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-xs text-slate-500">
                              {new Date(tx.date).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </td>
                            <td className="px-6 py-4 text-right font-mono text-xs font-semibold">
                              {balancesHidden ? '••••••' : `₦${(tx.amount || 0).toLocaleString()}`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ACCOUNT SUMMARY STRIP */}
              {overviewData && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className={`p-4 rounded-2xl border flex justify-between items-center ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                    <div>
                      <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Total Assets</p>
                      <p className={`text-lg font-bold font-mono mt-1 ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                        {balancesHidden ? '••••••' : `₦${(overviewData.totalAssets || 0).toLocaleString()}`}
                      </p>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-1 rounded-md border ${isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>ASSETS</span>
                  </div>
                  <div className={`p-4 rounded-2xl border flex justify-between items-center ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                    <div>
                      <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Total Liabilities</p>
                      <p className={`text-lg font-bold font-mono mt-1 ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>
                        {balancesHidden ? '••••••' : `₦${(overviewData.totalLiabilities || 0).toLocaleString()}`}
                      </p>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-1 rounded-md border ${isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>LIAB.</span>
                  </div>
                  <div className={`p-4 rounded-2xl border flex justify-between items-center ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                    <div>
                      <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Chart of Accounts</p>
                      <p className={`text-lg font-bold font-mono mt-1 ${!isDarkMode ? 'text-slate-900' : 'text-white'}`}>{overviewData.accountCount} Accounts</p>
                    </div>
                    <button onClick={() => navigateToTab('TrialBalance')} className={`text-[10px] font-semibold px-2.5 py-1 rounded-md border transition-colors ${isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white' : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-blue-600'}`}>
                      TRIAL BAL →
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {['CashBank', 'BankReport', 'BankTrans'].includes(activeTab) && (
            <CashBankManagement user={user} isDarkMode={isDarkMode} setActiveTab={setActiveTab} balancesHidden={balancesHidden} />
          )}

          {activeTab === 'Customers' && (
            <CustomersManagement user={user} isDarkMode={isDarkMode} setActiveTab={setActiveTab} balancesHidden={balancesHidden} />
          )}

          {activeTab === 'Vendors' && (
            <VendorsManagement user={user} isDarkMode={isDarkMode} setActiveTab={setActiveTab} balancesHidden={balancesHidden} />
          )}

          {activeTab === 'Journal' && (
            <GeneralJournal
              user={user}
              isDarkMode={isDarkMode}
              setActiveTab={setActiveTab}
              balancesHidden={balancesHidden}
            />
          )}
          
          {['Fiscal', 'LedgerCal'].includes(activeTab) && (
            <FiscalPeriods isDarkMode={isDarkMode} balancesHidden={balancesHidden} />
          )}
          {activeTab === 'Analytics' && <ProfitLossReport isDarkMode={isDarkMode} balancesHidden={balancesHidden} />}
          {activeTab === 'BalanceSheet' && (
            <BalanceSheet isDarkMode={isDarkMode} balancesHidden={balancesHidden} />
          )}
          {activeTab === 'CashFlow' && (
            <CashFlowStatement isDarkMode={isDarkMode} balancesHidden={balancesHidden} />
          )}
          {activeTab === 'Budget' && (
            <ProFeatureGate
              user={user}
              isDarkMode={isDarkMode}
              onUpgradeClick={() => setUpgradeOpen(true)}
              title="Monthly Expense Budgets & Overspend Insights"
              description="Plan next month's expense limits, see excess overspending at a glance, get live header & journal alerts, and export monthly or YTD variance sheets."
              highlights={[
                'Plan next month side-by-side against last month’s budget & actual excess',
                '1-click Copy Previous Month Budget into editable inputs before approving',
                'Soft advisory Gate 7 check inside General Journal Validate (never blocks real postings)',
                'Live Header Alerts when categories hit 80% or go over budget + Excel (.xlsx) export',
              ]}
            >
              <BudgetPlanning
                isDarkMode={isDarkMode}
                balancesHidden={balancesHidden}
                onBudgetChanged={fetchAlerts}
              />
            </ProFeatureGate>
          )}
          {activeTab === 'TrialBalance' && <TrialBalance isDarkMode={isDarkMode} balancesHidden={balancesHidden} />}
          {activeTab === 'Settings' && (
            <SettingsAndCOA
              isDarkMode={isDarkMode}
              balancesHidden={balancesHidden}
              onUserUpdate={(updates) => setUser((prev) => ({ ...prev, ...updates }))}
            />
          )}

          {activeTab === 'SuperAdmin' && user?.role === 'superadmin' && (
            <SuperAdminConsole
              isDarkMode={isDarkMode}
              currentUserEmail={user.email}
            />
          )}

          {!['Overview', 'CashBank', 'BankReport', 'BankTrans', 'Customers', 'Vendors', 'Journal', 'Fiscal', 'LedgerCal', 'Analytics', 'BalanceSheet', 'CashFlow', 'Budget', 'TrialBalance', 'Settings', 'SuperAdmin'].includes(activeTab) && (
            <div className={`bg-slate-900/10 border-2 border-dashed ${isDarkMode ? 'border-slate-800' : 'border-slate-200'} rounded-[2rem] p-20 flex flex-col items-center text-center`}>
              <Shield size={40} className="text-blue-500/20 mb-4" />
              <h3 className={`text-xs font-black uppercase tracking-[0.4em] ${theme.subText}`}>Initializing {activeTab} Module...</h3>
            </div>
          )}
        </div>
      </main>

      {/* VOUCHER DETAIL MODAL (Overview Recent Transactions & Global Search) */}
      <VoucherDetailModal
        voucherId={selectedVoucherId}
        isDarkMode={isDarkMode}
        balancesHidden={balancesHidden}
        onClose={() => setSelectedVoucherId(null)}
        onOpenJournal={() => navigateToTab('Journal')}
      />

      {/* USER FEEDBACK & COMPLAINT MODAL */}
      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        user={user}
        activeTab={activeTab}
        isDarkMode={isDarkMode}
      />

      {/* UPGRADE TO V2 PRO (BANK TRANSFER & PAYMENT PROOF) MODAL */}
      <UpgradeProModal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        user={user}
        isDarkMode={isDarkMode}
      />
    </div>
  );
};

// HELPER COMPONENTS
const NavItem = ({ icon, label, active = false, onClick, isDarkMode, badge = null }) => (
  <button 
    onClick={onClick}
    className={`flex items-center justify-between w-full px-4 py-2.5 rounded-xl transition-all group ${
      active
        ? 'bg-blue-600 text-white'
        : isDarkMode
        ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`}
  >
    <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider min-w-0">
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </div>
    {badge ? <span className="shrink-0 ml-2">{badge}</span> : active && <ChevronRight size={14} />}
  </button>
);

export default Dashboard;
