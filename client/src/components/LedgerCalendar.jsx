import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import { 
  Layers, RefreshCw, Download, Lock, Unlock, PauseCircle, 
  CheckCircle2, AlertCircle, Shield, ChevronRight, Landmark, Users, 
  Truck, BookOpen, Briefcase, Activity
} from 'lucide-react';

const LedgerCalendar = ({ user, isDarkMode = true }) => {
  const [fiscalYear, setFiscalYear] = useState('2026-2027');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [selectedPeriodNum, setSelectedPeriodNum] = useState(8); // Default to Period 8 (November 2026)

  // Periods State
  const [periods, setPeriods] = useState([
    { p: 0, name: 'Opening Period', month: 'Opening', year: 2026, status: 'Closed' },
    { p: 1, name: 'Period 1', month: 'April', year: 2026, status: 'Closed' },
    { p: 2, name: 'Period 2', month: 'May', year: 2026, status: 'Closed' },
    { p: 3, name: 'Period 3', month: 'June', year: 2026, status: 'Closed' },
    { p: 4, name: 'Period 4', month: 'July', year: 2026, status: 'Closed' },
    { p: 5, name: 'Period 5', month: 'August', year: 2026, status: 'Closed' },
    { p: 6, name: 'Period 6', month: 'September', year: 2026, status: 'Closed' },
    { p: 7, name: 'Period 7', month: 'October', year: 2026, status: 'Closed' },
    { p: 8, name: 'Period 8', month: 'November', year: 2026, status: 'Open' },
    { p: 9, name: 'Period 9', month: 'December', year: 2026, status: 'Open' },
    { p: 10, name: 'Period 10', month: 'January', year: 2027, status: 'Open' },
    { p: 11, name: 'Period 11', month: 'February', year: 2027, status: 'Open' },
    { p: 12, name: 'Period 12', month: 'March', year: 2027, status: 'Open' },
    { p: 13, name: 'Closing Period', month: 'Closing', year: 2027, status: 'Open' },
  ]);

  // Dynamics 365 Module-Level Access Control Matrix per Period
  const [moduleAccess, setModuleAccess] = useState({
    // Period 8 default permissions
    8: [
      { module: 'General ledger', code: 'Ledger', access: 'All', status: 'Open', icon: 'BookOpen', description: 'Journal entries, voucher lines, account adjustments' },
      { module: 'Accounts payable', code: 'Vendors', access: 'All', status: 'Open', icon: 'Truck', description: 'Vendor invoices, supplier settlement vouchers' },
      { module: 'Accounts receivable', code: 'Customers', access: 'All', status: 'Open', icon: 'Users', description: 'Customer billing, invoice settlements, cash receipts' },
      { module: 'Bank', code: 'CashBank', access: 'All', status: 'Open', icon: 'Landmark', description: 'Inter-bank transfers, liquidity balances, bank reconciliation' },
      { module: 'Fixed assets & Capital', code: 'Assets', access: 'All', status: 'Open', icon: 'Briefcase', description: 'Bmax logistics capital, depreciation, asset additions' },
      { module: 'Cost Centers & Expenses', code: 'CostCenters', access: 'All', status: 'Open', icon: 'Activity', description: 'Operating expenses (500-series cost center allocations)' },
    ],
  });

  // Ensure every period has module access initialized
  const getModulesForPeriod = (pNum) => {
    if (moduleAccess[pNum]) return moduleAccess[pNum];
    const periodObj = periods.find((p) => p.p === pNum);
    const defaultStatus = periodObj?.status || 'Open';
    return [
      { module: 'General ledger', code: 'Ledger', access: defaultStatus === 'Open' ? 'All' : 'None', status: defaultStatus, icon: 'BookOpen', description: 'Journal entries, voucher lines, account adjustments' },
      { module: 'Accounts payable', code: 'Vendors', access: defaultStatus === 'Open' ? 'All' : 'None', status: defaultStatus, icon: 'Truck', description: 'Vendor invoices, supplier settlement vouchers' },
      { module: 'Accounts receivable', code: 'Customers', access: defaultStatus === 'Open' ? 'All' : 'None', status: defaultStatus, icon: 'Users', description: 'Customer billing, invoice settlements, cash receipts' },
      { module: 'Bank', code: 'CashBank', access: defaultStatus === 'Open' ? 'All' : 'None', status: defaultStatus, icon: 'Landmark', description: 'Inter-bank transfers, liquidity balances, bank reconciliation' },
      { module: 'Fixed assets & Capital', code: 'Assets', access: defaultStatus === 'Open' ? 'All' : 'None', status: defaultStatus, icon: 'Briefcase', description: 'Bmax logistics capital, depreciation, asset additions' },
      { module: 'Cost Centers & Expenses', code: 'CostCenters', access: defaultStatus === 'Open' ? 'All' : 'None', status: defaultStatus, icon: 'Activity', description: 'Operating expenses (500-series cost center allocations)' },
    ];
  };

  useEffect(() => {
    const initLedgerCal = async () => {
      setLoading(true);
      await new Promise((r) => setTimeout(r, 650));
      setLoading(false);
    };
    initLedgerCal();
  }, []);

  const handleYearChange = (newYear) => {
    setActionLoading({
      message: `Loading Ledger Calendar for FY ${newYear}...`,
      submessage: 'Connecting to Dynamics 365 ledger nodes, verifying module posting permissions and period locks...',
    });
    setTimeout(() => {
      setFiscalYear(newYear);
      setActionLoading(null);
    }, 600);
  };

  const handleRefresh = () => {
    setActionLoading({
      message: 'Synchronizing Ledger Calendar Rules...',
      submessage: 'Auditing module posting permissions across General Ledger, Accounts Payable, Accounts Receivable, and Bank...',
    });
    setTimeout(() => {
      setActionLoading(null);
    }, 600);
  };

  // Toggle Module Status (Open / On Hold / Closed)
  const handleToggleModuleStatus = (moduleCode, newStatus) => {
    const currentModules = getModulesForPeriod(selectedPeriodNum);
    const mod = currentModules.find((m) => m.code === moduleCode);
    const modName = mod ? mod.module : moduleCode;
    const targetPeriod = periods.find((p) => p.p === selectedPeriodNum);

    setActionLoading({
      message: `Updating Module Access: ${modName}...`,
      submessage: `Setting posting status to "${newStatus}" for ${targetPeriod?.name || 'Period'} (${targetPeriod?.month} ${targetPeriod?.year})...`,
    });

    setTimeout(() => {
      const updatedModules = currentModules.map((m) =>
        m.code === moduleCode
          ? { ...m, status: newStatus, access: newStatus === 'Open' ? 'All' : newStatus === 'On Hold' ? 'User Group' : 'None' }
          : m
      );
      setModuleAccess((prev) => ({
        ...prev,
        [selectedPeriodNum]: updatedModules,
      }));
      setActionLoading(null);
    }, 650);
  };

  // Mass period action (Hold all modules / Open all modules)
  const handleMassPeriodAction = (actionType) => {
    const targetPeriod = periods.find((p) => p.p === selectedPeriodNum);
    const newStatus = actionType === 'hold' ? 'On Hold' : actionType === 'close' ? 'Closed' : 'Open';
    const newAccess = newStatus === 'Open' ? 'All' : newStatus === 'On Hold' ? 'User Group' : 'None';

    setActionLoading({
      message: `${actionType === 'hold' ? 'Placing All Subledgers On Hold' : actionType === 'close' ? 'Closing Ledger Period' : 'Opening All Subledgers'}...`,
      submessage: `Enforcing posting restrictions across GL, AP, AR, and Bank for ${targetPeriod?.name}...`,
    });

    setTimeout(() => {
      // 1. Update overall period
      setPeriods((prev) =>
        prev.map((p) => (p.p === selectedPeriodNum ? { ...p, status: newStatus } : p))
      );

      // 2. Update all modules for this period
      const currentMods = getModulesForPeriod(selectedPeriodNum);
      const updatedMods = currentMods.map((m) => ({
        ...m,
        status: newStatus,
        access: newAccess,
      }));
      setModuleAccess((prev) => ({
        ...prev,
        [selectedPeriodNum]: updatedMods,
      }));

      setActionLoading(null);
    }, 700);
  };

  const exportExcel = () => {
    setActionLoading({
      message: 'Exporting Ledger Calendar Matrix...',
      submessage: 'Formatting Dynamics 365 module permissions and posting controls...',
    });

    setTimeout(() => {
      try {
        const sheetRows = [
          ['Treasury Intelligence - Dynamics 365 Ledger Calendar & Module Access'],
          [`Fiscal Year: ${fiscalYear}`],
          [`Exported: ${new Date().toLocaleDateString('en-NG')}`],
          [],
          ['Period', 'Month / Year', 'Overall Status', 'Module Name', 'Module Code', 'Access Level', 'Posting Status'],
        ];

        periods.forEach((p) => {
          const mods = getModulesForPeriod(p.p);
          mods.forEach((m) => {
            sheetRows.push([
              p.p,
              `${p.month} ${p.year}`,
              p.status,
              m.module,
              m.code,
              m.access,
              m.status,
            ]);
          });
        });

        const ws = XLSX.utils.aoa_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Ledger Calendar');
        XLSX.writeFile(wb, `Ledger_Calendar_${fiscalYear}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } catch (err) {
        console.error('Export error:', err);
      } finally {
        setActionLoading(null);
      }
    }, 500);
  };

  if (loading) {
    return (
      <LoadingScreen
        message="Connecting to Ledger Calendar Rules..."
        submessage="Auditing module posting permissions across General Ledger, Accounts Payable, Accounts Receivable, and Bank..."
      />
    );
  }

  const selectedPeriod = periods.find((p) => p.p === selectedPeriodNum) || periods[8];
  const currentModules = getModulesForPeriod(selectedPeriodNum);

  const getModuleIcon = (iconName) => {
    switch (iconName) {
      case 'Landmark': return <Landmark size={18} />;
      case 'Users': return <Users size={18} />;
      case 'Truck': return <Truck size={18} />;
      case 'Briefcase': return <Briefcase size={18} />;
      case 'Activity': return <Activity size={18} />;
      default: return <BookOpen size={18} />;
    }
  };

  const theme = {
    card: isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm',
    header: isDarkMode ? 'text-white' : 'text-slate-900',
    subText: isDarkMode ? 'text-slate-400' : 'text-slate-500',
    tableBorder: isDarkMode ? 'border-slate-800' : 'border-slate-200',
    th: isDarkMode ? 'bg-slate-950 text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-700 border-slate-200',
    td: isDarkMode ? 'border-slate-800/60 text-slate-300' : 'border-slate-200 text-slate-700',
    hover: isDarkMode ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50',
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen
          message={actionLoading.message}
          submessage={actionLoading.submessage}
        />
      )}

      {/* TOP D365 HEADER & ACTION PANE */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/40">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-400">
              General Ledger &gt; Calendars
            </span>
            <span className="text-slate-500 text-xs font-mono">• Subledger Control</span>
          </div>
          <h2 className={`text-2xl font-black tracking-tight ${theme.header}`}>
            Ledger Calendar
          </h2>
          <p className={`text-xs ${theme.subText} mt-1`}>
            Manage period posting permissions and module access across General Ledger, AP, AR, and Bank accounts.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Year selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Year:</span>
            <select
              value={fiscalYear}
              onChange={(e) => handleYearChange(e.target.value)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
                isDarkMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <option value="2025-2026">2025-2026</option>
              <option value="2026-2027">2026-2027</option>
              <option value="2027-2028">2027-2028</option>
            </select>
          </div>

          <button
            onClick={exportExcel}
            className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all ${
              isDarkMode ? 'border-slate-800 hover:bg-slate-800 text-emerald-400' : 'border-slate-200 hover:bg-slate-100 text-emerald-600'
            }`}
          >
            <Download size={14} /> Export .xlsx
          </button>

          <button
            onClick={handleRefresh}
            title="Refresh Ledger Calendar"
            className={`p-2 rounded-xl border transition-all ${
              isDarkMode ? 'border-slate-800 hover:bg-slate-800 text-slate-400' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
            }`}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* MASTER-DETAIL D365 WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: PERIOD SELECTOR LIST */}
        <div className="lg:col-span-4 space-y-3">
          <div className={`p-4 rounded-xl border ${theme.card}`}>
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
              <Layers size={14} className="text-blue-500" />
              Fiscal Periods ({fiscalYear})
            </h3>
            <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1">
              {periods.map((item) => {
                const isSelected = selectedPeriodNum === item.p;
                return (
                  <button
                    key={item.p}
                    onClick={() => setSelectedPeriodNum(item.p)}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between transition-all ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-600/20'
                        : isDarkMode
                        ? 'border-slate-800/80 bg-slate-900/40 hover:bg-slate-800/60 text-slate-300'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs opacity-75">
                          P{item.p.toString().padStart(2, '0')}
                        </span>
                        <span className="font-bold text-xs">{item.name}</span>
                      </div>
                      <p className={`text-[11px] mt-0.5 ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                        {item.month} {item.year}
                      </p>
                    </div>

                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : item.status === 'Open'
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : item.status === 'On Hold'
                        ? 'bg-amber-500/10 text-amber-400'
                        : 'bg-rose-500/10 text-rose-400'
                    }`}>
                      {item.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: MODULE ACCESS CONTROL MATRIX */}
        <div className="lg:col-span-8 space-y-4">
          
          {/* Header Card for Selected Period */}
          <div className={`p-6 rounded-2xl border ${theme.card} flex flex-col md:flex-row md:items-center justify-between gap-4`}>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-blue-500 font-bold">
                  PERIOD {selectedPeriod.p.toString().padStart(2, '0')}
                </span>
                <span className="text-slate-500">•</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  selectedPeriod.status === 'Open' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                  selectedPeriod.status === 'On Hold' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                  'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                }`}>
                  Period Status: {selectedPeriod.status}
                </span>
              </div>
              <h3 className={`text-xl font-black tracking-tight ${theme.header} mt-1`}>
                {selectedPeriod.name} — {selectedPeriod.month} {selectedPeriod.year}
              </h3>
              <p className={`text-xs ${theme.subText} mt-1`}>
                Configure module-level posting permissions for this financial period.
              </p>
            </div>

            {/* Mass Period Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => handleMassPeriodAction('open')}
                className="px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all"
              >
                <Unlock size={14} /> Open All
              </button>

              <button
                onClick={() => handleMassPeriodAction('hold')}
                className="px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5 shadow-md shadow-amber-600/20 transition-all"
              >
                <PauseCircle size={14} /> Hold All
              </button>

              <button
                onClick={() => handleMassPeriodAction('close')}
                className="px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 shadow-md shadow-rose-600/20 transition-all"
              >
                <Lock size={14} /> Close
              </button>
            </div>
          </div>

          {/* Module Access Matrix Grid */}
          <div className={`rounded-2xl border ${theme.tableBorder} overflow-hidden bg-slate-900/30`}>
            <div className="p-4 border-b border-slate-800/60 flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-300">
                  Dynamics 365 Module Access Control
                </h4>
                <p className="text-[11px] text-slate-500">
                  Subledger posting boundaries and transaction journal controls
                </p>
              </div>
              <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-md font-bold">
                {currentModules.filter((m) => m.status === 'Open').length} of {currentModules.length} Modules Open
              </span>
            </div>

            <div className="divide-y divide-slate-800/60">
              {currentModules.map((mod) => (
                <div
                  key={mod.code}
                  className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${theme.hover} transition-all`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl border ${
                      mod.status === 'Open'
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                        : mod.status === 'On Hold'
                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                        : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                    }`}>
                      {getModuleIcon(mod.icon)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm">{mod.module}</span>
                        <span className="font-mono text-[10px] text-slate-500">[{mod.code}]</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{mod.description}</p>
                    </div>
                  </div>

                  {/* Access Level Badge & Toggle Buttons */}
                  <div className="flex items-center gap-3 self-end md:self-auto">
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider ${
                      mod.status === 'Open'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : mod.status === 'On Hold'
                        ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    }`}>
                      Status: {mod.status} ({mod.access})
                    </span>

                    <div className="flex items-center gap-1">
                      {mod.status !== 'Open' && (
                        <button
                          onClick={() => handleToggleModuleStatus(mod.code, 'Open')}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-all"
                          title="Open Module"
                        >
                          Open
                        </button>
                      )}

                      {mod.status !== 'On Hold' && (
                        <button
                          onClick={() => handleToggleModuleStatus(mod.code, 'On Hold')}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-all"
                          title="Hold Module"
                        >
                          Hold
                        </button>
                      )}

                      {mod.status !== 'Closed' && (
                        <button
                          onClick={() => handleToggleModuleStatus(mod.code, 'Closed')}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 transition-all"
                          title="Close Module"
                        >
                          Close
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};

export default LedgerCalendar;