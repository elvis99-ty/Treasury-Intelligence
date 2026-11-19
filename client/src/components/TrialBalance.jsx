import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import { ShieldCheck, AlertCircle, FileSpreadsheet, RefreshCw, CheckCircle2 } from 'lucide-react';

const TrialBalance = ({ isDarkMode = true }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState('');

  const fetchTrialBalance = async (isManual = false) => {
    setLoading(true);
    if (isManual) {
      setActionLoading({
        message: 'Compiling Real-Time Trial Balance...',
        submessage: 'Summing debit and credit movements, verifying mathematical equilibrium across all ledger accounts...',
      });
    }
    setError('');
    try {
      const res = await API.get('/reports/trial-balance');
      setData(res.data);
    } catch (err) {
      console.error('Failed to load Trial Balance:', err);
      setError('Failed to fetch Trial Balance from General Ledger.');
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchTrialBalance();
  }, []);

  const exportExcel = () => {
    if (!data) return;

    setActionLoading({
      message: 'Exporting Trial Balance to Excel...',
      submessage: 'Formatting account classifications, debit/credit registers, and variance checks...',
    });

    setTimeout(() => {
      try {
        const sheetRows = [
          ['Treasury Intelligence - Dynamics 365 Trial Balance Report'],
          [`Exported: ${new Date().toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}`],
          [],
          ['Account Code', 'Account Name', 'Category', 'Period Debit (NGN)', 'Period Credit (NGN)', 'Debit Balance (NGN)', 'Credit Balance (NGN)'],
        ];

        data.rows.forEach((r) => {
          sheetRows.push([
            r.accountCode,
            r.accountName,
            r.category,
            r.periodDebit || 0,
            r.periodCredit || 0,
            r.debitBalance || 0,
            r.creditBalance || 0,
          ]);
        });

        sheetRows.push([]);
        sheetRows.push([
          'TOTALS',
          '',
          '',
          '',
          '',
          data.totals.totalDebit || 0,
          data.totals.totalCredit || 0,
        ]);

        const ws = XLSX.utils.aoa_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Trial Balance');
        XLSX.writeFile(wb, `Trial_Balance_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } catch (err) {
        console.error('Export error:', err);
      } finally {
        setActionLoading(null);
      }
    }, 500);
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

  if (loading && !data) {
    return (
      <LoadingScreen
        message="Compiling Real-Time Trial Balance..."
        submessage="Summing debit and credit movements, verifying mathematical equilibrium across all ledger accounts..."
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen
          message={actionLoading.message}
          submessage={actionLoading.submessage}
        />
      )}

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/40">
        <div>
          <h2 className={`text-2xl font-black tracking-tight ${theme.header}`}>
            General Ledger Trial Balance
          </h2>
          <p className={`text-xs ${theme.subText} mt-1`}>
            Dynamics 365 mathematical integrity verification across all Asset, Liability, Equity, Revenue, and Expense nodes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchTrialBalance(true)}
            title="Refresh"
            className={`p-2 rounded-xl border ${
              isDarkMode ? 'border-slate-800 hover:bg-slate-800 text-slate-400' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
            }`}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={exportExcel}
            disabled={!data}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-xl text-xs font-black tracking-wider uppercase transition-all shadow-md shadow-emerald-600/20 disabled:opacity-50"
          >
            <FileSpreadsheet size={14} /> Export to Excel
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-8 text-center text-red-400 border border-red-500/20 bg-red-500/5 rounded-2xl">
          {error}
        </div>
      ) : data ? (
        <>
          {/* Integrity Seal */}
          <div className={`p-4 rounded-xl border flex items-center justify-between ${
            data.totals.isBalanced 
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
          }`}>
            <div className="flex items-center gap-3">
              {data.totals.isBalanced ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
              <div>
                <p className="text-xs font-black uppercase tracking-wider">
                  {data.totals.isBalanced ? "General Ledger Mathematically Balanced" : "Out of Balance Detected"}
                </p>
                <p className="text-[11px] opacity-80">
                  {data.totals.isBalanced 
                    ? "Total Debits equal Total Credits. Audit trail integrity verified."
                    : `Discrepancy of ₦${data.totals.difference.toFixed(2)} between Debit and Credit registers.`}
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-bold px-3 py-1 rounded bg-black/40">
              Dr ₦{data.totals.totalDebit.toLocaleString()} = Cr ₦{data.totals.totalCredit.toLocaleString()}
            </span>
          </div>

          {/* Table */}
          <div className={`rounded-2xl border ${theme.tableBorder} overflow-hidden bg-slate-900/30`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${theme.th}`}>
                    <th className="p-3 font-mono font-bold uppercase tracking-wider">Code</th>
                    <th className="p-3 font-bold uppercase tracking-wider">Account Description</th>
                    <th className="p-3 font-bold uppercase tracking-wider">Type</th>
                    <th className="p-3 font-mono font-bold uppercase tracking-wider text-right">Debit Balance (₦)</th>
                    <th className="p-3 font-mono font-bold uppercase tracking-wider text-right">Credit Balance (₦)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id} className={`border-b ${theme.td} ${theme.hover} transition-all`}>
                      <td className="p-3 font-mono text-blue-400 font-bold">{row.accountCode}</td>
                      <td className="p-3 font-medium">{row.accountName}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          row.category === 'Asset' ? 'bg-blue-500/10 text-blue-400' :
                          row.category === 'Liability' ? 'bg-amber-500/10 text-amber-400' :
                          row.category === 'Revenue' ? 'bg-emerald-500/10 text-emerald-400' :
                          row.category === 'Expense' ? 'bg-rose-500/10 text-rose-400' :
                          'bg-purple-500/10 text-purple-400'
                        }`}>
                          {row.category}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-right font-medium">
                        {row.debitBalance > 0 ? `₦${row.debitBalance.toLocaleString()}` : '-'}
                      </td>
                      <td className="p-3 font-mono text-right font-medium">
                        {row.creditBalance > 0 ? `₦${row.creditBalance.toLocaleString()}` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className={`border-t-2 ${isDarkMode ? 'border-blue-500/40 bg-slate-950 font-black' : 'border-blue-500 bg-slate-100 font-black'}`}>
                    <td colSpan={3} className="p-4 text-xs uppercase tracking-widest text-blue-400">
                      Total Ledger Balance (₦)
                    </td>
                    <td className="p-4 font-mono text-right text-sm text-emerald-400 font-black">
                      ₦{data.totals.totalDebit.toLocaleString()}
                    </td>
                    <td className="p-4 font-mono text-right text-sm text-emerald-400 font-black">
                      ₦{data.totals.totalCredit.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default TrialBalance;
