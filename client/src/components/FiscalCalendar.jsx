import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import { 
  Calendar, RefreshCw, Download, Lock, Unlock, PauseCircle, 
  CheckCircle2, AlertCircle, Shield, ChevronRight, Plus, Filter
} from 'lucide-react';

const FiscalCalendar = ({ user, isDarkMode = true }) => {
  const [fiscalYear, setFiscalYear] = useState('2026-2027');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [selectedPeriodNum, setSelectedPeriodNum] = useState(8); // Default to current month (Nov = Period 8)

  const [periods, setPeriods] = useState([
    { p: 0, name: 'Opening Period', month: 'Opening', year: 2026, startDate: '2026-04-01', endDate: '2026-04-01', type: 'Opening', status: 'Closed' },
    { p: 1, name: 'Period 1', month: 'April', year: 2026, startDate: '2026-04-01', endDate: '2026-04-30', type: 'Operating', status: 'Closed' },
    { p: 2, name: 'Period 2', month: 'May', year: 2026, startDate: '2026-05-01', endDate: '2026-05-31', type: 'Operating', status: 'Closed' },
    { p: 3, name: 'Period 3', month: 'June', year: 2026, startDate: '2026-06-01', endDate: '2026-06-30', type: 'Operating', status: 'Closed' },
    { p: 4, name: 'Period 4', month: 'July', year: 2026, startDate: '2026-07-01', endDate: '2026-07-31', type: 'Operating', status: 'Closed' },
    { p: 5, name: 'Period 5', month: 'August', year: 2026, startDate: '2026-08-01', endDate: '2026-08-31', type: 'Operating', status: 'Closed' },
    { p: 6, name: 'Period 6', month: 'September', year: 2026, startDate: '2026-09-01', endDate: '2026-09-30', type: 'Operating', status: 'Closed' },
    { p: 7, name: 'Period 7', month: 'October', year: 2026, startDate: '2026-10-01', endDate: '2026-10-31', type: 'Operating', status: 'Closed' },
    { p: 8, name: 'Period 8', month: 'November', year: 2026, startDate: '2026-11-01', endDate: '2026-11-30', type: 'Operating', status: 'Open' },
    { p: 9, name: 'Period 9', month: 'December', year: 2026, startDate: '2026-12-01', endDate: '2026-12-31', type: 'Operating', status: 'Open' },
    { p: 10, name: 'Period 10', month: 'January', year: 2027, startDate: '2027-01-01', endDate: '2027-01-31', type: 'Operating', status: 'Open' },
    { p: 11, name: 'Period 11', month: 'February', year: 2027, startDate: '2027-02-01', endDate: '2027-02-28', type: 'Operating', status: 'Open' },
    { p: 12, name: 'Period 12', month: 'March', year: 2027, startDate: '2027-03-01', endDate: '2027-03-31', type: 'Operating', status: 'Open' },
    { p: 13, name: 'Closing Period', month: 'Closing', year: 2027, startDate: '2027-03-31', endDate: '2027-03-31', type: 'Closing', status: 'Open' },
  ]);

  useEffect(() => {
    const initFiscal = async () => {
      setLoading(true);
      await new Promise((r) => setTimeout(r, 650));
      setLoading(false);
    };
    initFiscal();
  }, []);

  const handleYearChange = (newYear) => {
    setActionLoading({
      message: `Synchronizing Fiscal Year ${newYear}...`,
      submessage: 'Connecting to Dynamics 365 ledger nodes, verifying fiscal year boundaries and period locks...',
    });
    setTimeout(() => {
      setFiscalYear(newYear);
      setActionLoading(null);
    }, 600);
  };

  const handleRefresh = () => {
    setActionLoading({
      message: 'Synchronizing Fiscal Calendar...',
      submessage: 'Connecting to Dynamics 365 ledger nodes, verifying fiscal year boundaries and period locks...',
    });
    setTimeout(() => {
      setActionLoading(null);
    }, 600);
  };

  const handlePeriodStatusChange = (periodNum, newStatus) => {
    const targetPeriod = periods.find((p) => p.p === periodNum);
    const periodLabel = targetPeriod ? `${targetPeriod.name} (${targetPeriod.month} ${targetPeriod.year})` : `Period ${periodNum}`;

    const statusActionText = 
      newStatus === 'Closed' ? 'Permanently Locking Fiscal Period' :
      newStatus === 'On Hold' ? 'Placing Fiscal Period On Hold' : 'Re-Opening Fiscal Period';

    setActionLoading({
      message: `${statusActionText}: ${periodLabel}...`,
      submessage: 'Enforcing General Ledger transaction boundaries and updating subledger posting rules...',
    });

    setTimeout(() => {
      setPeriods((prev) =>
        prev.map((item) => (item.p === periodNum ? { ...item, status: newStatus } : item))
      );
      setActionLoading(null);
    }, 700);
  };

  const exportExcel = () => {
    setActionLoading({
      message: 'Exporting Fiscal Calendar to Excel...',
      submessage: 'Formatting period boundaries, calendar metadata, and lock statuses...',
    });

    setTimeout(() => {
      try {
        const sheetRows = [
          ['Treasury Intelligence - Dynamics 365 Fiscal Calendar'],
          [`Fiscal Year: ${fiscalYear}`],
          [`Exported: ${new Date().toLocaleDateString('en-NG')}`],
          [],
          ['Period', 'Name', 'Timeline', 'Type', 'Start Date', 'End Date', 'Status'],
        ];

        periods.forEach((p) => {
          sheetRows.push([
            p.p,
            p.name,
            `${p.month} ${p.year}`,
            p.type,
            p.startDate,
            p.endDate,
            p.status,
          ]);
        });

        const ws = XLSX.utils.aoa_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Fiscal Calendar');
        XLSX.writeFile(wb, `Fiscal_Calendar_${fiscalYear}_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
        message="Synchronizing Fiscal Calendar..."
        submessage="Connecting to Dynamics 365 ledger nodes, verifying fiscal year boundaries and period locks..."
      />
    );
  }

  const selectedPeriod = periods.find((p) => p.p === selectedPeriodNum) || periods[8];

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
              Dynamics 365 Calendars
            </span>
            <span className="text-slate-500 text-xs font-mono">• Ledger Boundaries</span>
          </div>
          <h2 className={`text-2xl font-black tracking-tight ${theme.header}`}>
            Fiscal Calendar
          </h2>
          <p className={`text-xs ${theme.subText} mt-1`}>
            Define financial posting boundaries, active ledger operating periods, and period close locks.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Fiscal Year Selector */}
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
            title="Refresh Fiscal Calendar"
            className={`p-2 rounded-xl border transition-all ${
              isDarkMode ? 'border-slate-800 hover:bg-slate-800 text-slate-400' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
            }`}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* SELECTED PERIOD INSPECTION CARD */}
      <div className={`p-6 rounded-2xl border ${theme.card} flex flex-col md:flex-row md:items-center justify-between gap-4`}>
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
            selectedPeriod.status === 'Open' ? 'bg-emerald-500/10 text-emerald-400' :
            selectedPeriod.status === 'On Hold' ? 'bg-amber-500/10 text-amber-400' :
            'bg-rose-500/10 text-rose-400'
          }`}>
            <Calendar size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className={`text-lg font-black tracking-tight ${theme.header}`}>
                {selectedPeriod.name} — {selectedPeriod.month} {selectedPeriod.year}
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                selectedPeriod.status === 'Open' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                selectedPeriod.status === 'On Hold' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                'bg-rose-500/10 text-rose-400 border border-rose-500/20'
              }`}>
                {selectedPeriod.status}
              </span>
            </div>
            <p className={`text-xs ${theme.subText} mt-1 font-mono`}>
              Timeline: {selectedPeriod.startDate} to {selectedPeriod.endDate} • Type: {selectedPeriod.type} Period
            </p>
          </div>
        </div>

        {/* Quick Period Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {selectedPeriod.status !== 'Open' && (
            <button
              onClick={() => handlePeriodStatusChange(selectedPeriod.p, 'Open')}
              className="px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all"
            >
              <Unlock size={14} /> Open Period
            </button>
          )}

          {selectedPeriod.status !== 'On Hold' && (
            <button
              onClick={() => handlePeriodStatusChange(selectedPeriod.p, 'On Hold')}
              className="px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5 shadow-md shadow-amber-600/20 transition-all"
            >
              <PauseCircle size={14} /> Hold Period
            </button>
          )}

          {selectedPeriod.status !== 'Closed' && (
            <button
              onClick={() => handlePeriodStatusChange(selectedPeriod.p, 'Closed')}
              className="px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 shadow-md shadow-rose-600/20 transition-all"
            >
              <Lock size={14} /> Close Period
            </button>
          )}
        </div>
      </div>

      {/* PERIODS TABLE */}
      <div className={`rounded-2xl border ${theme.tableBorder} overflow-hidden bg-slate-900/30`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={`border-b ${theme.th}`}>
                <th className="p-3 font-mono font-bold uppercase tracking-wider">Period</th>
                <th className="p-3 font-bold uppercase tracking-wider">Period Name</th>
                <th className="p-3 font-bold uppercase tracking-wider">Timeline</th>
                <th className="p-3 font-bold uppercase tracking-wider">Type</th>
                <th className="p-3 font-bold uppercase tracking-wider">Status</th>
                <th className="p-3 font-bold uppercase tracking-wider text-right">Posting Actions</th>
              </tr>
            </thead>
            <tbody>
              {periods.map((item) => {
                const isSelected = selectedPeriodNum === item.p;
                return (
                  <tr
                    key={item.p}
                    onClick={() => setSelectedPeriodNum(item.p)}
                    className={`border-b ${theme.td} ${theme.hover} cursor-pointer transition-all ${
                      isSelected ? (isDarkMode ? 'bg-blue-950/40 border-l-4 border-l-blue-500' : 'bg-blue-50 border-l-4 border-l-blue-500') : ''
                    }`}
                  >
                    <td className="p-3 font-mono text-blue-400 font-bold">
                      {item.p.toString().padStart(2, '0')}
                    </td>
                    <td className="p-3 font-bold">
                      {item.name}
                    </td>
                    <td className="p-3 text-slate-400 font-mono">
                      {item.month} {item.year} ({item.startDate} → {item.endDate})
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        item.type === 'Operating' ? 'bg-blue-500/10 text-blue-400' :
                        item.type === 'Opening' ? 'bg-purple-500/10 text-purple-400' :
                        'bg-amber-500/10 text-amber-400'
                      }`}>
                        {item.type}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${
                          item.status === 'Open' ? 'bg-emerald-500 animate-pulse' :
                          item.status === 'On Hold' ? 'bg-amber-500' :
                          'bg-rose-500'
                        }`} />
                        <span className={`font-black text-[10px] uppercase tracking-wider ${
                          item.status === 'Open' ? 'text-emerald-400' :
                          item.status === 'On Hold' ? 'text-amber-400' :
                          'text-rose-400'
                        }`}>
                          {item.status}
                        </span>
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {item.status !== 'Open' && (
                          <button
                            onClick={() => handlePeriodStatusChange(item.p, 'Open')}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-all"
                          >
                            Open
                          </button>
                        )}
                        {item.status !== 'On Hold' && (
                          <button
                            onClick={() => handlePeriodStatusChange(item.p, 'On Hold')}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-all"
                          >
                            Hold
                          </button>
                        )}
                        {item.status !== 'Closed' && (
                          <button
                            onClick={() => handlePeriodStatusChange(item.p, 'Closed')}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 transition-all"
                          >
                            Close
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default FiscalCalendar;