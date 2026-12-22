import React, { useState, useEffect, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import Pagination from './Pagination';
import BankReconciliationPanel from './BankReconciliationPanel';
import VoucherDetailModal from './VoucherDetailModal';
import { 
  Landmark, ArrowRightLeft, Plus, Download, RefreshCw, 
  Search, Eye, EyeOff, CheckCircle2, AlertTriangle, 
  ChevronRight, ArrowUpRight, ArrowDownLeft, X, FileText,
  CreditCard, Wallet, Shield, PieChart, Layers, Receipt, Scale
} from 'lucide-react';

const CashBankManagement = ({ isDarkMode = true, user, setActiveTab, balancesHidden = false }) => {
  const formatNaira = (val, decimals = 2) => {
    if (balancesHidden) return '₦ ••••••';
    return `₦${Number(val || 0).toLocaleString('en-NG', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  };
  const [accounts, setAccounts] = useState([]);
  const [postedJournals, setPostedJournals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubTab, setSelectedSubTab] = useState('accounts'); // 'accounts' | 'transactions' | 'reconcile'
  const [sortMode, setSortMode] = useState('balance'); // 'balance' (Highest Balance First) | 'code'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Unified All Bank Transactions tab state
  const [txBankFilter, setTxBankFilter] = useState('ALL');
  const [txDirectionFilter, setTxDirectionFilter] = useState('ALL'); // 'ALL' | 'INFLOW' | 'OUTFLOW'
  const [txSearchTerm, setTxSearchTerm] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState(10);

  // Reconciliation & Voucher Detail modal state
  const [reconcileBankId, setReconcileBankId] = useState('');
  const [selectedVoucherId, setSelectedVoucherId] = useState(null);
  
  // Modals & Drawers
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [newBankModalOpen, setNewBankModalOpen] = useState(false);
  const [statementDrawerAccount, setStatementDrawerAccount] = useState(null);
  const [statementData, setStatementData] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);

  // Transfer Form State
  const [sourceAccountId, setSourceAccountId] = useState('');
  const [destAccountId, setDestAccountId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferFee, setTransferFee] = useState('');
  const [transferDesc, setTransferDesc] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferMessage, setTransferMessage] = useState(null);

  // New Bank Form State
  const [newBankName, setNewBankName] = useState('');
  const [newBankBalance, setNewBankBalance] = useState('');
  const [newBankLoading, setNewBankLoading] = useState(false);
  const [newBankMessage, setNewBankMessage] = useState(null);

  // Fetch all accounts + posted journal entries for unified All Bank Transactions view
  const fetchAccounts = async (isManual = false) => {
    setLoading(true);
    if (isManual) {
      setActionLoading({
        message: 'Synchronizing Cash & Bank Vaults...',
        submessage: 'Connecting to live ledger nodes and pulling real-time liquid balances...',
      });
    }
    try {
      const [accRes, jrRes] = await Promise.all([
        API.get('/reports/accounts'),
        API.get('/journal', { params: { status: 'Posted' } }),
      ]);
      setAccounts(accRes.data || []);
      setPostedJournals(jrRes.data || []);
    } catch (err) {
      console.error('Error fetching bank accounts:', err);
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  // Filter for bank accounts (Asset category starting with 14 or 10 or 11)
  const bankAccounts = useMemo(() => {
    return accounts.filter(
      (a) => a.category === 'Asset' && (a.accountCode?.startsWith('14') || a.accountCode?.startsWith('10') || a.accountCode?.startsWith('11'))
    );
  }, [accounts]);

  // Unified All Posted Bank Transactions across every bank account
  const allBankTransactions = useMemo(() => {
    if (!bankAccounts.length || !postedJournals.length) return [];
    const bankById = new Map(bankAccounts.map((b) => [String(b._id), b]));
    const bankByCode = new Map(bankAccounts.map((b) => [String(b.accountCode), b]));
    const rows = [];

    for (const entry of postedJournals) {
      if (entry.status !== 'Posted') continue;
      (entry.lines || []).forEach((line, idx) => {
        const primaryBank = bankById.get(String(line.account)) || bankByCode.get(String(line.accountCode));
        const offsetBank = bankById.get(String(line.offsetAccount)) || bankByCode.get(String(line.offsetAccountCode));

        if (primaryBank) {
          const debit = Number(line.debit) || 0;
          const credit = Number(line.credit) || 0;
          if (debit > 0 || credit > 0) {
            rows.push({
              id: `${entry._id}-${idx}-P`,
              entryId: entry._id,
              voucherNumber: entry.batchId || entry.voucherNumber,
              journalType: entry.journalType || 'GEN',
              date: line.date || entry.entryDate,
              bankId: String(primaryBank._id),
              bankCode: primaryBank.accountCode,
              bankName: primaryBank.accountName,
              counterparty: line.offsetAccountName || 'Multi-line Ledger',
              description: line.description || entry.description || 'Bank Transaction',
              debit,
              credit,
              direction: debit >= credit ? 'INFLOW' : 'OUTFLOW',
            });
          }
        }

        if (offsetBank) {
          const debit = Number(line.credit) || 0; // mirror opposite
          const credit = Number(line.debit) || 0;
          if (debit > 0 || credit > 0) {
            rows.push({
              id: `${entry._id}-${idx}-O`,
              entryId: entry._id,
              voucherNumber: entry.batchId || entry.voucherNumber,
              journalType: entry.journalType || 'GEN',
              date: line.date || entry.entryDate,
              bankId: String(offsetBank._id),
              bankCode: offsetBank.accountCode,
              bankName: offsetBank.accountName,
              counterparty: line.accountName || 'Ledger',
              description: line.description || entry.description || 'Bank Transaction',
              debit,
              credit,
              direction: debit >= credit ? 'INFLOW' : 'OUTFLOW',
            });
          }
        }
      });
    }

    return rows.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [bankAccounts, postedJournals]);

  const filteredBankTransactions = useMemo(() => {
    const q = txSearchTerm.trim().toLowerCase();
    return allBankTransactions.filter((tx) => {
      if (txBankFilter !== 'ALL' && tx.bankId !== txBankFilter) return false;
      if (txDirectionFilter !== 'ALL' && tx.direction !== txDirectionFilter) return false;
      if (q) {
        const hit =
          String(tx.voucherNumber || '').toLowerCase().includes(q) ||
          String(tx.description || '').toLowerCase().includes(q) ||
          String(tx.bankName || '').toLowerCase().includes(q) ||
          String(tx.counterparty || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [allBankTransactions, txBankFilter, txDirectionFilter, txSearchTerm]);

  useEffect(() => {
    setTxPage(1);
  }, [txBankFilter, txDirectionFilter, txSearchTerm, txPageSize]);

  const paginatedBankTransactions = useMemo(() => {
    const start = (txPage - 1) * txPageSize;
    return filteredBankTransactions.slice(start, start + txPageSize);
  }, [filteredBankTransactions, txPage, txPageSize]);

  const exportTransactionsExcel = () => {
    if (!filteredBankTransactions.length) return;
    const rows = filteredBankTransactions.map((tx) => ({
      Date: new Date(tx.date).toLocaleDateString('en-NG'),
      Voucher: tx.voucherNumber,
      Type: tx.journalType,
      Bank: tx.bankName,
      Counterparty: tx.counterparty,
      Description: tx.description,
      'Inflow (Dr NGN)': tx.debit,
      'Outflow (Cr NGN)': tx.credit,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bank Transactions');
    XLSX.writeFile(wb, `All_Bank_Transactions_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Total Liquid Cash
  const totalLiquid = useMemo(() => {
    return bankAccounts.reduce((sum, b) => sum + (Number(b.balance) || 0), 0);
  }, [bankAccounts]);

  // Top Liquidity Hub
  const topBank = useMemo(() => {
    if (bankAccounts.length === 0) return null;
    return [...bankAccounts].sort((a, b) => (b.balance || 0) - (a.balance || 0))[0];
  }, [bankAccounts]);

  // Fintech / Neobanks
  const fintechTotal = useMemo(() => {
    return bankAccounts
      .filter((b) => /opay|palmpay|kuda|piggyvest|moniepoint/i.test(b.accountName))
      .reduce((sum, b) => sum + (Number(b.balance) || 0), 0);
  }, [bankAccounts]);

  // Filtered & Sorted Banks for Grid
  const filteredBanks = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const matched = term
      ? bankAccounts.filter(
          (b) =>
            b.accountName?.toLowerCase().includes(term) ||
            b.accountCode?.toLowerCase().includes(term)
        )
      : [...bankAccounts];

    if (sortMode === 'balance') {
      matched.sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0));
    } else {
      matched.sort((a, b) => String(a.accountCode || '').localeCompare(String(b.accountCode || '')));
    }
    return matched;
  }, [bankAccounts, searchTerm, sortMode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortMode]);

  const paginatedBanks = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBanks.slice(start, start + pageSize);
  }, [filteredBanks, currentPage, pageSize]);

  // Helper to classify institution type
  const getInstitutionType = (name) => {
    const lower = name.toLowerCase();
    if (lower.includes('opay') || lower.includes('palmpay') || lower.includes('kuda') || lower.includes('moniepoint') || lower.includes('piggyvest')) {
      return { label: 'Fintech / Neobank', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20' };
    }
    if (lower.includes('victechnologies') || lower.includes('corporate')) {
      return { label: 'Corporate / Tech', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20' };
    }
    return { label: 'Commercial Bank', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20' };
  };

  // Open Transfer Modal with optional pre-filled source or dest
  const openTransferModal = (sourceId = '', destId = '') => {
    setSourceAccountId(sourceId || (bankAccounts[0]?._id || ''));
    setDestAccountId(destId || (bankAccounts[1]?._id || ''));
    setTransferAmount('');
    setTransferFee('');
    setTransferDesc('');
    setTransferMessage(null);
    setTransferModalOpen(true);
  };

  // Submit Bank Transfer
  const handleExecuteTransfer = async (e) => {
    e.preventDefault();
    if (!sourceAccountId || !destAccountId || !transferAmount) {
      setTransferMessage({ type: 'error', text: 'Please fill in all required fields.' });
      return;
    }
    if (sourceAccountId === destAccountId) {
      setTransferMessage({ type: 'error', text: 'Source and destination banks cannot be identical.' });
      return;
    }

    setTransferLoading(true);
    setTransferMessage(null);
    setActionLoading({
      message: 'Executing Inter-Bank Transfer...',
      submessage: 'Posting self-balancing BKR voucher, updating bank nodes, and securing audit trail in General Ledger...',
    });

    try {
      const res = await API.post('/journal/transfer', {
        sourceAccountId,
        destAccountId,
        amount: parseFloat(transferAmount),
        fee: parseFloat(transferFee) || 0,
        description: transferDesc,
        entryDate: transferDate,
      });

      setTransferMessage({ type: 'success', text: res.data.message || 'Transfer completed successfully!' });
      await fetchAccounts();
      setTimeout(() => {
        setTransferModalOpen(false);
      }, 1500);
    } catch (err) {
      console.error('Transfer execution error:', err);
      setTransferMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to complete bank transfer.',
      });
    } finally {
      setTransferLoading(false);
      setActionLoading(null);
    }
  };

  // Submit New Bank Account
  const handleCreateBank = async (e) => {
    e.preventDefault();
    if (!newBankName.trim()) {
      setNewBankMessage({ type: 'error', text: 'Bank name is required.' });
      return;
    }

    const parsedBal = parseFloat(newBankBalance);
    if (!parsedBal || parsedBal <= 0) {
      setNewBankMessage({
        type: 'error',
        text: 'A bank account must have an opening balance greater than ₦0.00.',
      });
      return;
    }

    setNewBankLoading(true);
    setNewBankMessage(null);
    setActionLoading({
      message: 'Registering New Bank Vault...',
      submessage: 'Assigning 140-series account code and synchronizing Chart of Accounts...',
    });

    try {
      const res = await API.post('/reports/accounts', {
        accountName: newBankName.trim(),
        initialBalance: parsedBal,
        category: 'Asset',
        isBank: true,
      });

      setNewBankMessage({ type: 'success', text: res.data.message });
      setNewBankName('');
      setNewBankBalance('');
      await fetchAccounts();
      setTimeout(() => {
        setNewBankModalOpen(false);
      }, 1200);
    } catch (err) {
      setNewBankMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to create bank account.',
      });
    } finally {
      setNewBankLoading(false);
      setActionLoading(null);
    }
  };

  // Fetch Statement for selected account
  const openStatementDrawer = async (account) => {
    setStatementDrawerAccount(account);
    setStatementLoading(true);
    try {
      const res = await API.get(`/reports/statement/${account._id}`);
      setStatementData(res.data);
    } catch (err) {
      console.error('Error fetching statement:', err);
    } finally {
      setStatementLoading(false);
    }
  };

  // Export Bank Accounts to Genuine Excel (.xlsx)
  const exportBanksToExcel = () => {
    if (bankAccounts.length === 0) return;

    const exportRows = bankAccounts.map((b) => {
      const share = totalLiquid > 0 ? ((b.balance || 0) / totalLiquid) * 100 : 0;
      return {
        'Account Code': b.accountCode,
        'Bank Name': b.accountName,
        'Institution Type': getInstitutionType(b.accountName).label,
        'Currency': 'NGN',
        'Current Balance (NGN)': Number(b.balance) || 0,
        'Share of Cash (%)': `${share.toFixed(2)}%`,
      };
    });

    // Summary row
    exportRows.push({
      'Account Code': 'TOTAL',
      'Bank Name': `All ${bankAccounts.length} Accounts`,
      'Institution Type': 'Treasury Liquidity',
      'Currency': 'NGN',
      'Current Balance (NGN)': totalLiquid,
      'Share of Cash (%)': '100.00%',
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Bank Accounts');

    const timestamp = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `Treasury_Intelligence_Cash_Position_${timestamp}.xlsx`);
  };

  // Source & Destination accounts for live preview in transfer modal
  const selectedSource = bankAccounts.find((b) => b._id === sourceAccountId);
  const selectedDest = bankAccounts.find((b) => b._id === destAccountId);
  const transferNum = parseFloat(transferAmount) || 0;
  const feeNum = parseFloat(transferFee) || 0;

  if (loading && bankAccounts.length === 0) {
    return (
      <LoadingScreen
        message="Synchronizing Cash & Bank Vaults..."
        submessage="Connecting to live ledger nodes and querying liquid balances across all registered bank accounts..."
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
      {/* BREADCRUMB & HEADER */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-slate-500">
          <span>Treasury Intelligence</span>
          <ChevronRight size={12} />
          <span>Cash and bank management</span>
          <ChevronRight size={12} />
          <span className="text-blue-500 font-bold">Bank accounts</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight flex items-center gap-3">
              <Landmark className="text-blue-500" size={26} />
              Cash and Bank Management
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Entity: <span className="font-bold text-blue-400">TI (Treasury Intelligence)</span> · Currency: <span className="font-bold text-emerald-400">NGN</span> · Real-time liquidity across all registered commercial &amp; neobank nodes.
            </p>
          </div>

          {/* ACTION PANE BUTTONS */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openTransferModal()}
              className="px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-2 transition-all"
            >
              <ArrowRightLeft size={14} />
              Bank Transfer
            </button>

            <button
              onClick={() => {
                setNewBankName('');
                setNewBankBalance('');
                setNewBankMessage(null);
                setNewBankModalOpen(true);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <Plus size={14} />
              New Bank
            </button>

            <button
              onClick={exportBanksToExcel}
              className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-emerald-400' : 'border-slate-200 hover:bg-slate-100 text-emerald-600'
              }`}
              title="Download Excel Position"
            >
              <Download size={14} />
              Export .xlsx
            </button>

            <button
              onClick={() => fetchAccounts(true)}
              disabled={loading}
              className={`p-2 rounded-xl border transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-slate-400' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
              }`}
              title="Refresh Position"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-blue-500' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* TREASURY KPI COCKPIT */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Liquid Treasury */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest">Total Liquid Cash</span>
            <Wallet size={16} className="text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono tracking-tight">
            {formatNaira(totalLiquid)}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Aggregated across {bankAccounts.length} active treasury vaults
          </p>
        </div>

        {/* Top Liquidity Vault */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest">Primary Cash Vault</span>
            <Landmark size={16} className="text-slate-400" />
          </div>
          <div className="text-xl font-bold tracking-tight truncate">
            {topBank ? topBank.accountName : '—'}
          </div>
          <p className="text-[11px] text-slate-400 font-mono font-semibold mt-1">
            {topBank ? `${formatNaira(topBank.balance, 0)} (${totalLiquid > 0 ? (((topBank.balance || 0) / totalLiquid) * 100).toFixed(1) : 0}%)` : '—'}
          </p>
        </div>

        {/* Fintech / Neobanks */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest">Fintech &amp; Wallets</span>
            <CreditCard size={16} className="text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono tracking-tight">
            {formatNaira(fintechTotal)}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Mobile &amp; neobank liquidity pool
          </p>
        </div>

        {/* Commercial Banks Reserve */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest">Commercial Reserves</span>
            <Layers size={16} className="text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono tracking-tight">
            {formatNaira(totalLiquid - fintechTotal)}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            {Math.max(0, bankAccounts.length - 2)} Tier-1 &amp; Tier-2 institutions
          </p>
        </div>
      </div>

      {/* VISUAL LIQUIDITY DISTRIBUTION BAR */}
      <div className={`p-5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/40 border-slate-800/80' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <PieChart size={14} className="text-slate-400" />
            <span className="text-[11px] font-bold uppercase tracking-widest">Liquidity Concentration &amp; Exposure</span>
          </div>
          <span className="text-[10px] font-mono text-slate-500">100% Normalized</span>
        </div>

        {/* Stacked Progress Bar (Restrained Blue-to-Slate Scale) */}
        <div className="h-2.5 w-full bg-slate-800/50 rounded-full overflow-hidden flex gap-0.5">
          {bankAccounts.map((b, i) => {
            const pct = totalLiquid > 0 ? ((b.balance || 0) / totalLiquid) * 100 : 0;
            if (pct <= 0) return null;
            const colors = ['bg-blue-600', 'bg-blue-500', 'bg-blue-400', 'bg-slate-400', 'bg-slate-500', 'bg-slate-600', 'bg-slate-700'];
            const colorClass = colors[i % colors.length];
            return (
              <div
                key={b._id}
                style={{ width: `${Math.max(pct, 1.5)}%` }}
                className={`h-full ${colorClass} hover:opacity-80 transition-all cursor-pointer`}
                title={`${b.accountName}: ${formatNaira(b.balance, 0)} (${pct.toFixed(1)}%)`}
              />
            );
          })}
        </div>

        {/* Top 5 Legend Badges */}
        <div className="flex flex-wrap items-center gap-4 mt-3 text-[10px] font-mono">
          {bankAccounts
            .filter((b) => (b.balance || 0) > 0)
            .sort((a, b) => (b.balance || 0) - (a.balance || 0))
            .slice(0, 5)
            .map((b, i) => {
              const pct = totalLiquid > 0 ? (((b.balance || 0) / totalLiquid) * 100).toFixed(1) : 0;
              const dots = ['bg-blue-600', 'bg-blue-500', 'bg-blue-400', 'bg-slate-400', 'bg-slate-500'];
              return (
                <div key={b._id} className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full ${dots[i % dots.length]}`} />
                  <span className="font-semibold">{b.accountName}:</span>
                  <span className="text-slate-400">{pct}%</span>
                </div>
              );
            })}
        </div>
      </div>

      {/* MODULE SUB-TAB BAR */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setSelectedSubTab('accounts')}
          className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all border ${
            selectedSubTab === 'accounts'
              ? 'bg-blue-600 border-blue-500 text-white'
              : isDarkMode
              ? 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          <Landmark size={14} />
          Bank Accounts ({bankAccounts.length})
        </button>

        <button
          type="button"
          onClick={() => setSelectedSubTab('transactions')}
          className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all border ${
            selectedSubTab === 'transactions'
              ? 'bg-blue-600 border-blue-500 text-white'
              : isDarkMode
              ? 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          <Receipt size={14} />
          All Transactions ({allBankTransactions.length})
        </button>

        <button
          type="button"
          onClick={() => setSelectedSubTab('reconcile')}
          className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all border ${
            selectedSubTab === 'reconcile'
              ? 'bg-blue-600 border-blue-500 text-white'
              : isDarkMode
              ? 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          <Scale size={14} />
          Bank Reconciliation
        </button>
      </div>

      {/* TAB 1: MASTER BANK ACCOUNTS GRID */}
      {selectedSubTab === 'accounts' && (
      <div className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        {/* Table Controls Header */}
        <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/50'}`}>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">
              Active Bank Accounts ({filteredBanks.length})
            </h2>
            <div className={`p-0.5 rounded-lg border flex items-center gap-0.5 text-[10px] font-bold ${isDarkMode ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'}`}>
              <button
                type="button"
                onClick={() => setSortMode('balance')}
                className={`px-2 py-1 rounded-md transition-all ${sortMode === 'balance' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                Highest Balance
              </button>
              <button
                type="button"
                onClick={() => setSortMode('code')}
                className={`px-2 py-1 rounded-md transition-all ${sortMode === 'code' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                Account Code
              </button>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by bank name or code..."
              className={`w-full py-1.5 pl-9 pr-4 rounded-xl text-xs font-bold outline-none transition-all border ${
                isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-white border-slate-200 text-slate-800 focus:border-blue-600'
              }`}
            />
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                <th className="py-3 px-5">Account Code</th>
                <th className="py-3 px-5">Bank Name</th>
                <th className="py-3 px-5">Institution Type</th>
                <th className="py-3 px-5 text-center">Cur</th>
                <th className="py-3 px-5 text-right">Current Balance</th>
                <th className="py-3 px-5 text-right">% of Cash</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {paginatedBanks.map((bank) => {
                const bal = Number(bank.balance) || 0;
                const share = totalLiquid > 0 ? (bal / totalLiquid) * 100 : 0;
                const inst = getInstitutionType(bank.accountName);

                return (
                  <tr
                    key={bank._id}
                    onClick={() => openStatementDrawer(bank)}
                    className={`transition-colors cursor-pointer group ${
                      isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-blue-50/40'
                    }`}
                    title="Click to inspect bank statement"
                  >
                    {/* Code */}
                    <td className="py-3.5 px-5 font-mono font-bold text-blue-400">
                      {bank.accountCode}
                    </td>

                    {/* Name */}
                    <td className="py-3.5 px-5 font-bold">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400 shrink-0">
                          <Landmark size={14} />
                        </div>
                        <span className="tracking-tight text-sm">{bank.accountName}</span>
                      </div>
                    </td>

                    {/* Type Badge */}
                    <td className="py-3.5 px-5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${inst.color}`}>
                        {inst.label}
                      </span>
                    </td>

                    {/* Currency */}
                    <td className="py-3.5 px-5 text-center font-mono text-[10px] text-slate-400">
                      NGN
                    </td>

                    {/* Balance */}
                    <td className="py-3.5 px-5 text-right font-mono font-semibold text-sm">
                      <span className={bal <= 0 ? 'text-rose-500' : (isDarkMode ? 'text-slate-100' : 'text-slate-900')}>
                        {formatNaira(bal)}
                      </span>
                    </td>

                    {/* Share */}
                    <td className="py-3.5 px-5 text-right font-mono text-xs text-slate-400">
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-12 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${Math.min(share, 100)}%` }}
                            className="h-full bg-blue-500"
                          />
                        </div>
                        <span>{share.toFixed(1)}%</span>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openTransferModal(bank._id, '');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                            isDarkMode ? 'border-slate-800 hover:border-blue-500 hover:text-blue-400 text-slate-300' : 'border-slate-200 hover:border-blue-600 hover:text-blue-600 text-slate-700'
                          }`}
                          title="Transfer Out from this Bank"
                        >
                          Transfer Out
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setReconcileBankId(bank._id);
                            setSelectedSubTab('reconcile');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                            isDarkMode ? 'border-slate-800 hover:border-slate-600 text-slate-300 hover:text-white' : 'border-slate-200 hover:border-slate-400 text-slate-700'
                          }`}
                          title="Reconcile this bank account against bank statement"
                        >
                          Reconcile
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openStatementDrawer(bank);
                          }}
                          className={`p-1.5 rounded-lg border transition-all ${
                            isDarkMode ? 'border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white' : 'border-slate-200 hover:border-slate-300 text-slate-600'
                          }`}
                          title="View Bank Statement & Ledger Vouchers"
                        >
                          <FileText size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalItems={filteredBanks.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="banks"
          isDarkMode={isDarkMode}
        />
      </div>
      )}

      {/* TAB 2: UNIFIED ALL BANK TRANSACTIONS */}
      {selectedSubTab === 'transactions' && (
        <div className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-3 ${isDarkMode ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/70'}`}>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={txBankFilter}
                onChange={(e) => setTxBankFilter(e.target.value)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold outline-none ${
                  isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="ALL">All Banks ({bankAccounts.length})</option>
                {bankAccounts.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.accountName}
                  </option>
                ))}
              </select>

              <select
                value={txDirectionFilter}
                onChange={(e) => setTxDirectionFilter(e.target.value)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold outline-none ${
                  isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="ALL">All Movements</option>
                <option value="INFLOW">Inflows Only (Dr)</option>
                <option value="OUTFLOW">Outflows Only (Cr)</option>
              </select>

              <button
                type="button"
                onClick={exportTransactionsExcel}
                disabled={filteredBankTransactions.length === 0}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-40 ${
                  isDarkMode ? 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300' : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                }`}
              >
                <Download size={13} />
                Export .xlsx
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                value={txSearchTerm}
                onChange={(e) => setTxSearchTerm(e.target.value)}
                placeholder="Search voucher, bank, description..."
                className={`w-full py-1.5 pl-9 pr-4 rounded-xl text-xs font-medium outline-none border transition-all ${
                  isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-white border-slate-200 text-slate-800 focus:border-blue-600'
                }`}
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-semibold uppercase tracking-wider ${isDarkMode ? 'border-slate-800 text-slate-500 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Voucher</th>
                  <th className="py-3 px-4">Bank Account</th>
                  <th className="py-3 px-4">Description / Counterparty</th>
                  <th className="py-3 px-4 text-right">Inflow (Dr)</th>
                  <th className="py-3 px-4 text-right">Outflow (Cr)</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800/50' : 'divide-slate-100'}`}>
                {paginatedBankTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-6 text-center text-slate-500 text-xs">
                      No posted bank transactions match the current filters.
                    </td>
                  </tr>
                ) : (
                  paginatedBankTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedVoucherId(tx.entryId)}
                      title="Click to inspect full double-entry voucher"
                      className={`cursor-pointer transition-colors group ${
                        isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {new Date(tx.date).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] whitespace-nowrap">
                        <span className="text-blue-500 font-semibold group-hover:underline">{tx.voucherNumber}</span>
                        <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-mono border ${isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                          {tx.journalType}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                        {tx.bankName}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium truncate max-w-xs">{tx.description}</p>
                        <p className="text-[10px] text-slate-500 truncate max-w-xs">{tx.counterparty}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-emerald-500 whitespace-nowrap">
                        {tx.debit > 0 ? formatNaira(tx.debit) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-rose-500 whitespace-nowrap">
                        {tx.credit > 0 ? formatNaira(tx.credit) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={txPage}
            totalItems={filteredBankTransactions.length}
            pageSize={txPageSize}
            onPageChange={setTxPage}
            onPageSizeChange={setTxPageSize}
            pageSizeOptions={[5, 10, 25]}
            itemLabel="transactions"
            isDarkMode={isDarkMode}
          />
        </div>
      )}

      {/* TAB 3: FORMAL BANK RECONCILIATION */}
      {selectedSubTab === 'reconcile' && (
        <BankReconciliationPanel
          bankAccounts={bankAccounts}
          allAccounts={accounts}
          initialBankId={reconcileBankId}
          isDarkMode={isDarkMode}
          balancesHidden={balancesHidden}
          onDataChanged={() => fetchAccounts(false)}
          onOpenVoucher={(id) => setSelectedVoucherId(id)}
        />
      )}

      {/* ============================================================ */}
      {/* 1. BANK TRANSFER MODAL (DYNAMICS 365 BKR VOUCHER ENGINE) */}
      {/* ============================================================ */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
            {/* Modal Header */}
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 text-blue-500 flex items-center justify-center">
                  <ArrowRightLeft size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Execute Bank Transfer</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Dynamics 365 Self-Balancing Journal (BKR)</p>
                </div>
              </div>
              <button
                onClick={() => setTransferModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-white transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleExecuteTransfer} className="p-6 space-y-5">
              {/* Status Message */}
              {transferMessage && (
                <div className={`p-4 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                  transferMessage.type === 'error'
                    ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                    : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {transferMessage.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                  <span>{transferMessage.text}</span>
                </div>
              )}

              {/* Source & Destination Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Source Bank */}
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    From Bank Account (Credit)
                  </label>
                  <select
                    value={sourceAccountId}
                    onChange={(e) => setSourceAccountId(e.target.value)}
                    className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  >
                    {bankAccounts.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.accountName} ({formatNaira(b.balance, 0)})
                      </option>
                    ))}
                  </select>
                  {selectedSource && (
                    <p className="text-[10px] text-slate-500 mt-1 font-mono">
                      Current: {formatNaira(selectedSource.balance, 0)}
                    </p>
                  )}
                </div>

                {/* Destination Bank */}
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    To Bank Account (Debit)
                  </label>
                  <select
                    value={destAccountId}
                    onChange={(e) => setDestAccountId(e.target.value)}
                    className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  >
                    {bankAccounts.map((b) => (
                      <option key={b._id} value={b._id} disabled={b._id === sourceAccountId}>
                        {b.accountName} ({formatNaira(b.balance, 0)})
                      </option>
                    ))}
                  </select>
                  {selectedDest && (
                    <p className="text-[10px] text-slate-500 mt-1 font-mono">
                      Current: {formatNaira(selectedDest.balance, 0)}
                    </p>
                  )}
                </div>
              </div>

              {/* Transfer Amount & Fee */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Transfer Amount (₦) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-emerald-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-emerald-600 focus:border-blue-600'
                    }`}
                  />
                  {/* Quick percentage chips */}
                  {selectedSource && selectedSource.balance > 0 && (
                    <div className="flex gap-1.5 mt-2">
                      {[0.25, 0.5, 0.75, 1].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setTransferAmount((selectedSource.balance * pct).toFixed(2))}
                          className="px-2 py-0.5 rounded text-[9px] font-mono font-bold border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
                        >
                          {pct === 1 ? '100%' : `${pct * 100}%`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    NIP / Transfer Fee (₦) <span className="opacity-50">(Optional)</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={transferFee}
                    onChange={(e) => setTransferFee(e.target.value)}
                    placeholder="0.00 (e.g. 10.00 or 26.88)"
                    className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  />
                  <div className="flex gap-1.5 mt-2">
                    {[10, 26.88, 53.75].map((fee) => (
                      <button
                        key={fee}
                        type="button"
                        onClick={() => setTransferFee(fee.toString())}
                        className="px-2 py-0.5 rounded text-[9px] font-mono font-bold border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
                      >
                        ₦{fee}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Description & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Transfer Memo / Description
                  </label>
                  <input
                    type="text"
                    value={transferDesc}
                    onChange={(e) => setTransferDesc(e.target.value)}
                    placeholder="e.g. Replenish Palmpay for gadgets"
                    className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Voucher Posting Date
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  />
                </div>
              </div>

              {/* LIVE SIMULATION BOX */}
              {selectedSource && selectedDest && transferNum > 0 && (
                <div className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-blue-950/20 border-blue-900/40 text-blue-200' : 'bg-blue-50 border-blue-200 text-blue-900'}`}>
                  <p className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-2">
                    Live Impact Simulation
                  </p>
                  <div className="flex items-center justify-between text-xs font-mono">
                    <div>
                      <span className="font-bold">{selectedSource.accountName}:</span>{' '}
                      {formatNaira(selectedSource.balance, 0)} →{' '}
                      <span className="text-rose-400 font-bold">
                        {formatNaira(Math.max((selectedSource.balance || 0) - (transferNum + feeNum), 0), 0)}
                      </span>
                    </div>
                    <div>
                      <span className="font-bold">{selectedDest.accountName}:</span>{' '}
                      {formatNaira(selectedDest.balance, 0)} →{' '}
                      <span className="text-emerald-400 font-bold">
                        {formatNaira((selectedDest.balance || 0) + transferNum, 0)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${
                    isDarkMode ? 'border-slate-800 text-slate-400 hover:bg-slate-900' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={transferLoading || transferNum <= 0}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 transition-all flex items-center gap-2"
                >
                  {transferLoading ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      Posting BKR Voucher...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} />
                      Post Transfer
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. NEW BANK ACCOUNT MODAL */}
      {/* ============================================================ */}
      {newBankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-800 text-slate-300 border border-slate-700 flex items-center justify-center">
                  <Plus size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Register New Bank</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Expands 140-series Treasury Vault</p>
                </div>
              </div>
              <button onClick={() => setNewBankModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateBank} className="p-6 space-y-4">
              {newBankMessage && (
                <div className={`p-3 rounded-xl text-xs font-bold border ${
                  newBankMessage.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {newBankMessage.text}
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Bank Name *
                </label>
                <input
                  type="text"
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  placeholder="e.g. Stanbic IBTC, Kuda Microfinance, Sterling"
                  required
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Opening Balance (₦) *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={newBankBalance}
                  onChange={(e) => setNewBankBalance(e.target.value)}
                  placeholder="Enter starting balance (> 0.00)"
                  className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-emerald-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-emerald-600 focus:border-blue-600'
                  }`}
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Every bank account must start with a balance greater than ₦0.00.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setNewBankModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={newBankLoading || !newBankName.trim() || !(parseFloat(newBankBalance) > 0)}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {newBankLoading ? 'Registering...' : 'Register Vault Node'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 3. BANK STATEMENT / LEDGER INQUIRY DRAWER */}
      {/* ============================================================ */}
      {statementDrawerAccount && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-2xl h-full shadow-2xl flex flex-col border-l ${
            isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            {/* Drawer Header */}
            <div className={`p-6 border-b flex items-center justify-between shrink-0 ${isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'}`}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-blue-400">
                    [{statementDrawerAccount.accountCode}]
                  </span>
                  <h3 className="text-base font-black uppercase tracking-tight">
                    {statementDrawerAccount.accountName}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Bank Statement &amp; General Ledger Inquiry
                </p>
              </div>

              <button
                onClick={() => setStatementDrawerAccount(null)}
                className="p-2 rounded-xl text-slate-500 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {/* Current Balance Ribbon */}
            <div className={`p-4 border-b flex items-center justify-between shrink-0 ${isDarkMode ? 'border-slate-800 bg-slate-900/30' : 'border-slate-100 bg-slate-50'}`}>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Ledger Balance</span>
                <div className="text-xl font-mono font-bold">
                  {formatNaira(statementDrawerAccount.balance)}
                </div>
              </div>
              <button
                onClick={() => {
                  setStatementDrawerAccount(null);
                  openTransferModal(statementDrawerAccount._id, '');
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 transition-all"
              >
                <ArrowRightLeft size={12} />
                Transfer From This Account
              </button>
            </div>

            {/* Statement Table Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {statementLoading ? (
                <LoadingScreen
                  message="Loading Bank Statement..."
                  submessage="Retrieving posted voucher audit trail and running balance from General Ledger..."
                  fullScreen={false}
                />
              ) : statementData && statementData.transactions?.length > 0 ? (
                <div className="space-y-4">
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Posted Vouchers ({statementData.transactions.length})
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b text-[10px] font-semibold uppercase tracking-wider ${isDarkMode ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-500'}`}>
                        <th className="py-2.5">Date</th>
                        <th className="py-2.5">Voucher</th>
                        <th className="py-2.5">Description</th>
                        <th className="py-2.5 text-right">Debit</th>
                        <th className="py-2.5 text-right">Credit</th>
                        <th className="py-2.5 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40 font-mono text-[11px]">
                      {statementData.transactions.map((tx, idx) => (
                        <tr
                          key={idx}
                          onClick={() => tx.entryId && setSelectedVoucherId(tx.entryId)}
                          title={tx.entryId ? 'Click to inspect full double-entry voucher' : ''}
                          className={`hover:bg-slate-800/30 ${tx.entryId ? 'cursor-pointer' : ''}`}
                        >
                          <td className="py-2.5 text-slate-400">
                            {new Date(tx.date).toLocaleDateString('en-NG', { day: '2-digit', month: 'short' })}
                          </td>
                          <td className="py-2.5 text-blue-500 font-semibold hover:underline">{tx.voucherNumber}</td>
                          <td className="py-2.5 font-sans text-xs max-w-[160px] truncate">
                            {tx.description}
                          </td>
                          <td className="py-2.5 text-right text-emerald-500 font-semibold">
                            {tx.debit > 0 ? formatNaira(tx.debit, 0) : '—'}
                          </td>
                          <td className="py-2.5 text-right text-rose-500 font-semibold">
                            {tx.credit > 0 ? formatNaira(tx.credit, 0) : '—'}
                          </td>
                          <td className="py-2.5 text-right font-semibold">
                            {formatNaira(tx.runningBalance, 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-64 text-slate-500 text-center">
                  <Landmark className="opacity-20 mb-3" size={40} />
                  <p className="text-xs uppercase font-bold tracking-widest text-slate-400">
                    No Transaction Vouchers Posted Yet
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                    This account is currently resting at its opening balance. Any bank transfers or journal vouchers will appear here with full audit trail.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VOUCHER DETAIL MODAL */}
      <VoucherDetailModal
        voucherId={selectedVoucherId}
        isDarkMode={isDarkMode}
        balancesHidden={balancesHidden}
        onClose={() => setSelectedVoucherId(null)}
        onOpenJournal={() => setActiveTab?.('Journal')}
      />
    </div>
  );
};

export default CashBankManagement;
