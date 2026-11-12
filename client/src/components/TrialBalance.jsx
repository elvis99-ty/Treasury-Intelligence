import React, { useState, useEffect } from 'react';
import API from '../api/axios';
import { ShieldCheck, AlertCircle, Download, RefreshCw, CheckCircle2 } from 'lucide-react';

const TrialBalance = ({ isDarkMode = true }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchTrialBalance = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await API.get('/reports/trial-balance');
      setData(res.data);
    } catch (err) {
      console.error('Failed to load Trial Balance:', err);
      setError('Failed to fetch Trial Balance from General Ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrialBalance();
  }, []);

  const exportCSV = () => {
    if (!data) return;

    let csv = 'data:text/csv;charset=utf-8,';
    csv += 'Treasury Intelligence - Dynamics 365 Trial Balance Report\r\n';
    csv += `Exported: ${new Date().toLocaleDateString()}\r\n\r\n`;
    csv += 'Account Code,Account Name,Category,Period Debit,Period Credit,Debit Balance,Credit Balance\r\n';

    data.rows.forEach((r) => {
      csv += `${r.accountCode},"${r.accountName}",${r.category},${r.periodDebit},${r.periodCredit},${r.debitBalance},${r.creditBalance}\r\n`;
    });

    csv += `\r\nTOTALS,,,,${data.totals.totalDebit},${data.totals.totalCredit}\r\n`;

    const encoded = encodeURI(csv);
    const link = document.createElement('a');
    link.setAttribute('href', encoded);
    link.setAttribute('download', `Trial_Balance_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
            onClick={fetchTrialBalance}
            title="Refresh"
            className={`p-2 rounded-xl border ${
              isDarkMode ? 'border-slate-800 hover:bg-slate-800 text-slate-400' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
            }`}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={exportCSV}
            disabled={!data}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-black tracking-wider uppercase transition-all shadow-md shadow-blue-600/20 disabled:opacity-50"
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-64 flex flex-col items-center justify-center">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="text-xs font-mono tracking-widest uppercase text-slate-500">Compiling Trial Balance Ledger...</p>
        </div>
      ) : error ? (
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
