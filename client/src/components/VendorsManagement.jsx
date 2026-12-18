import React, { useState, useEffect, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import Pagination from './Pagination';
import {
  Truck,
  Plus,
  ArrowUpRight,
  Download,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  X,
  FileText,
  Layers,
  ShieldAlert,
  Receipt,
  Lock,
} from 'lucide-react';

const formatNaira = (val, hidden = false) =>
  hidden
    ? '••••••'
    : `₦${(Number(val) || 0).toLocaleString('en-NG', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

const VendorsManagement = ({ isDarkMode = true, user, setActiveTab, balancesHidden = false }) => {
  const [accounts, setAccounts] = useState([]);
  const [journals, setJournals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'trade' | 'all' | 'transactions'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Modals & Drawers
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [newVendorModalOpen, setNewVendorModalOpen] = useState(false);
  const [statementAccount, setStatementAccount] = useState(null);
  const [statementData, setStatementData] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState(null);

  // Record Vendor Bill / Borrowing Form State
  const [billMode, setBillMode] = useState('expense'); // 'expense' (Credit Purchase) | 'borrowing' (Cash Loan Received)
  const [billVendorId, setBillVendorId] = useState('');
  const [billCounterId, setBillCounterId] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDesc, setBillDesc] = useState('');
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [billLoading, setBillLoading] = useState(false);
  const [billMessage, setBillMessage] = useState(null);

  // Settlement Form State
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [selectedBankId, setSelectedBankId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDesc, setPaymentDesc] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [payLoading, setPayLoading] = useState(false);
  const [payMessage, setPayMessage] = useState(null);

  // New Vendor Form State
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorBalance, setNewVendorBalance] = useState('');
  const [newVendorCategory, setNewVendorCategory] = useState('21'); // '21' trade vendor | '23' personal loan/payable
  const [newVendorLoading, setNewVendorLoading] = useState(false);
  const [newVendorMessage, setNewVendorMessage] = useState(null);

  const fetchData = async (isManual = false) => {
    if (isManual) {
      setActionLoading({
        message: 'Synchronizing Accounts Payable...',
        submessage: 'Pulling live vendor balances and posted settlement vouchers...',
      });
    } else {
      setLoading(true);
    }
    try {
      const [accRes, journalRes] = await Promise.all([
        API.get('/reports/accounts'),
        API.get('/journal'),
      ]);
      setAccounts(accRes.data || []);
      setJournals(journalRes.data || []);
    } catch (err) {
      console.error('Error fetching vendors & transactions:', err);
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filter for Vendors & Payables
  const tradeVendors = useMemo(
    () => accounts.filter((a) => a.category === 'Liability' && a.accountCode?.startsWith('21')),
    [accounts]
  );

  const allPayables = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.category === 'Liability' &&
          (a.accountCode?.startsWith('21') || a.accountCode?.startsWith('23'))
      ),
    [accounts]
  );

  // Map payable account codes & IDs for instant lookup
  const payableByCode = useMemo(() => {
    const map = {};
    for (const p of allPayables) {
      map[p.accountCode] = p;
    }
    return map;
  }, [allPayables]);

  // All posted vendor/payable transactions in one unified list
  const allVendorTransactions = useMemo(() => {
    const list = [];
    for (const entry of journals) {
      if (entry.status !== 'Posted') continue;
      for (const line of entry.lines || []) {
        const primaryIsPayable =
          Boolean(payableByCode[line.accountCode]) ||
          line.accountCode?.startsWith('21') ||
          line.accountCode?.startsWith('23');
        const offsetIsPayable =
          Boolean(payableByCode[line.offsetAccountCode]) ||
          line.offsetAccountCode?.startsWith('21') ||
          line.offsetAccountCode?.startsWith('23');

        if (primaryIsPayable) {
          list.push({
            id: `${entry._id}-${line._id || Math.random()}-p`,
            entryId: entry._id,
            entry,
            date: line.date || entry.entryDate || entry.postedAt,
            batchId: entry.batchId || entry.voucherNumber,
            journalType: entry.journalType || 'GEN',
            vendorCode: line.accountCode,
            vendorName: line.accountName || payableByCode[line.accountCode]?.accountName || line.accountCode,
            counterparty: line.offsetAccountName
              ? `${line.offsetAccountCode} — ${line.offsetAccountName}`
              : 'Multi-line Journal',
            description: line.description || entry.description || '',
            debit: Number(line.debit) || 0,
            credit: Number(line.credit) || 0,
          });
        }
        if (offsetIsPayable) {
          list.push({
            id: `${entry._id}-${line._id || Math.random()}-o`,
            entryId: entry._id,
            entry,
            date: line.date || entry.entryDate || entry.postedAt,
            batchId: entry.batchId || entry.voucherNumber,
            journalType: entry.journalType || 'GEN',
            vendorCode: line.offsetAccountCode,
            vendorName:
              line.offsetAccountName ||
              payableByCode[line.offsetAccountCode]?.accountName ||
              line.offsetAccountCode,
            counterparty: line.accountName
              ? `${line.accountCode} — ${line.accountName}`
              : 'General Ledger',
            description: line.description || entry.description || '',
            debit: Number(line.credit) || 0,
            credit: Number(line.debit) || 0,
          });
        }
      }
    }
    return list.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [journals, payableByCode]);

  // Count of posted transactions per vendor code
  const txCountByVendorCode = useMemo(() => {
    const counts = {};
    for (const tx of allVendorTransactions) {
      counts[tx.vendorCode] = (counts[tx.vendorCode] || 0) + 1;
    }
    return counts;
  }, [allVendorTransactions]);

  const displayedVendors = useMemo(() => {
    const list = filterMode === 'trade' ? tradeVendors : allPayables;
    if (!searchTerm.trim()) return list;
    const term = searchTerm.toLowerCase();
    return list.filter(
      (v) =>
        v.accountName?.toLowerCase().includes(term) ||
        v.accountCode?.toLowerCase().includes(term)
    );
  }, [filterMode, tradeVendors, allPayables, searchTerm]);

  const displayedTransactions = useMemo(() => {
    if (!searchTerm.trim()) return allVendorTransactions;
    const term = searchTerm.toLowerCase();
    return allVendorTransactions.filter(
      (tx) =>
        tx.vendorName?.toLowerCase().includes(term) ||
        tx.vendorCode?.toLowerCase().includes(term) ||
        tx.batchId?.toLowerCase().includes(term) ||
        tx.description?.toLowerCase().includes(term) ||
        tx.counterparty?.toLowerCase().includes(term)
    );
  }, [allVendorTransactions, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterMode, searchTerm]);

  const paginatedVendors = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return displayedVendors.slice(start, start + pageSize);
  }, [displayedVendors, currentPage, pageSize]);

  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return displayedTransactions.slice(start, start + pageSize);
  }, [displayedTransactions, currentPage, pageSize]);

  // Banks for paying out & borrowing into
  const banks = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.category === 'Asset' &&
          (a.accountCode?.startsWith('14') || a.accountCode?.startsWith('10') || a.accountCode?.startsWith('11'))
      ),
    [accounts]
  );

  // Expense categories for Credit Purchases / Vendor Bills
  const expenseAccounts = useMemo(
    () => accounts.filter((a) => a.category === 'Expense' || a.accountCode?.startsWith('5')),
    [accounts]
  );

  // Totals & Top Payable
  const totalTradeOwed = useMemo(
    () => tradeVendors.reduce((sum, v) => sum + (Number(v.balance) || 0), 0),
    [tradeVendors]
  );

  const totalAllOwed = useMemo(
    () => allPayables.reduce((sum, v) => sum + (Number(v.balance) || 0), 0),
    [allPayables]
  );

  const topPayable = useMemo(() => {
    if (allPayables.length === 0) return null;
    return [...allPayables].sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0))[0];
  }, [allPayables]);

  // Classify Vendor Category Badge
  const getVendorBadge = (code, name) => {
    const lower = (name || '').toLowerCase();
    if (code?.startsWith('21')) {
      if (lower.includes('fashion') || lower.includes('wear') || lower.includes('design') || lower.includes('tailor')) {
        return { label: 'Fashion & Wears', color: 'text-pink-400 bg-pink-500/10 border-pink-500/20' };
      }
      return { label: 'Trade Vendor', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' };
    }
    if (lower.includes('take') || lower.includes('loan') || lower.includes('credit')) {
      return { label: 'Credit / Loan Facility', color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' };
    }
    return { label: 'Personal Obligation', color: 'text-purple-400 bg-purple-500/10 border-purple-500/20' };
  };

  // Open Record Bill / Borrowing Modal
  const openBillModal = (vendorId = '', defaultMode = 'expense') => {
    const targetList = filterMode === 'trade' ? tradeVendors : allPayables;
    const chosenId = vendorId || targetList[0]?._id || allPayables[0]?._id || '';
    const found = allPayables.find((v) => v._id === chosenId);
    const inferredMode = found?.accountCode?.startsWith('23') ? 'borrowing' : defaultMode;

    setBillMode(inferredMode);
    setBillVendorId(chosenId);
    setBillCounterId(
      inferredMode === 'borrowing' ? banks[0]?._id || '' : expenseAccounts[0]?._id || ''
    );
    setBillAmount('');
    setBillDesc('');
    setBillDate(new Date().toISOString().split('T')[0]);
    setBillMessage(null);
    setBillModalOpen(true);
  };

  // Submit Vendor Bill / Borrowing
  const handleExecuteBill = async (e) => {
    e.preventDefault();
    if (!billVendorId || !billCounterId || !(parseFloat(billAmount) > 0)) {
      setBillMessage({ type: 'error', text: 'Please select vendor, offsetting account, and enter a valid amount.' });
      return;
    }

    setBillLoading(true);
    setBillMessage(null);
    setActionLoading({
      message: billMode === 'borrowing' ? 'Recording Loan / Borrowing...' : 'Posting Vendor Bill...',
      submessage:
        billMode === 'borrowing'
          ? 'Debiting bank cash, crediting lender liability, and posting voucher...'
          : 'Debiting expense account (P&L), crediting vendor payable, and sealing voucher...',
    });

    try {
      const res = await API.post('/journal/vendor-bill', {
        vendorAccountId: billVendorId,
        counterAccountId: billCounterId,
        mode: billMode,
        amount: parseFloat(billAmount),
        description: billDesc,
        entryDate: billDate,
      });

      setBillMessage({ type: 'success', text: res.data.message });
      await fetchData();
      setTimeout(() => {
        setBillModalOpen(false);
      }, 1100);
    } catch (err) {
      setBillMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to post vendor bill.',
      });
    } finally {
      setBillLoading(false);
      setActionLoading(null);
    }
  };

  // Open Pay Vendor Modal
  const openPayModal = (vendorId = '') => {
    const targetList = filterMode === 'trade' ? tradeVendors : allPayables;
    const chosenId = vendorId || targetList[0]?._id || allPayables[0]?._id || '';
    setSelectedVendorId(chosenId);
    setSelectedBankId(banks[0]?._id || '');
    const foundVendor = allPayables.find((v) => v._id === chosenId);
    setPaymentAmount(foundVendor ? (foundVendor.balance || '').toString() : '');
    setPaymentDesc('');
    setPayMessage(null);
    setPayModalOpen(true);
  };

  // Submit Vendor Payment
  const handleExecutePayment = async (e) => {
    e.preventDefault();
    if (!selectedVendorId || !selectedBankId || !paymentAmount) {
      setPayMessage({ type: 'error', text: 'Please fill in all required fields.' });
      return;
    }

    setPayLoading(true);
    setPayMessage(null);
    setActionLoading({
      message: 'Settling Vendor Payable...',
      submessage: 'Debiting vendor liability, crediting bank cash, and sealing General Ledger voucher...',
    });

    try {
      const res = await API.post('/journal/vendor-payment', {
        vendorAccountId: selectedVendorId,
        bankAccountId: selectedBankId,
        amount: parseFloat(paymentAmount),
        description: paymentDesc,
        entryDate: paymentDate,
      });

      setPayMessage({ type: 'success', text: res.data.message });
      await fetchData();
      setTimeout(() => {
        setPayModalOpen(false);
      }, 1200);
    } catch (err) {
      setPayMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to record vendor payment.',
      });
    } finally {
      setPayLoading(false);
      setActionLoading(null);
    }
  };

  // Submit New Vendor
  const handleCreateVendor = async (e) => {
    e.preventDefault();
    if (!newVendorName.trim()) {
      setNewVendorMessage({ type: 'error', text: 'Vendor name is required.' });
      return;
    }

    setNewVendorLoading(true);
    setNewVendorMessage(null);
    setActionLoading({
      message: 'Registering Vendor Node...',
      submessage: `Generating ${newVendorCategory}0-series account code and updating Accounts Payable master...`,
    });

    try {
      const res = await API.post('/reports/accounts', {
        accountName: newVendorName.trim(),
        initialBalance: parseFloat(newVendorBalance) || 0,
        category: 'Liability',
        accountPrefix: newVendorCategory,
      });

      setNewVendorMessage({ type: 'success', text: res.data.message });
      setNewVendorName('');
      setNewVendorBalance('');
      await fetchData();
      setTimeout(() => {
        setNewVendorModalOpen(false);
      }, 1000);
    } catch (err) {
      setNewVendorMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to create vendor.',
      });
    } finally {
      setNewVendorLoading(false);
      setActionLoading(null);
    }
  };

  // Open Vendor Statement Drawer
  const openStatementDrawer = async (account) => {
    setStatementAccount(account);
    setStatementData(null);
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

  // Open full Voucher Detail Modal when clicking any transaction
  const openVoucherDetail = (tx) => {
    const found =
      tx.entry ||
      journals.find(
        (j) =>
          (tx.entryId && String(j._id) === String(tx.entryId)) ||
          (tx.batchId && j.batchId === tx.batchId) ||
          (tx.voucherNumber && j.voucherNumber === tx.voucherNumber)
      );
    if (found) {
      setSelectedVoucher(found);
    }
  };

  // Export to Excel (.xlsx)
  const exportVendorsToExcel = () => {
    if (filterMode === 'transactions') {
      if (displayedTransactions.length === 0) return;
      const rows = displayedTransactions.map((tx) => ({
        Date: new Date(tx.date).toLocaleDateString('en-NG'),
        'Batch #': tx.batchId,
        'Vendor Code': tx.vendorCode,
        'Vendor Name': tx.vendorName,
        'Offset / Bank': tx.counterparty,
        Description: tx.description,
        'Debit / Paid (NGN)': tx.debit,
        'Credit / Billed (NGN)': tx.credit,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Vendor Transactions');
      XLSX.writeFile(wb, `Treasury_Vendor_Transactions_${new Date().toISOString().split('T')[0]}.xlsx`);
      return;
    }

    const list = filterMode === 'trade' ? tradeVendors : allPayables;
    if (list.length === 0) return;

    const exportRows = list.map((v) => ({
      'Vendor Code': v.accountCode,
      'Vendor Name': v.accountName,
      Category: getVendorBadge(v.accountCode, v.accountName).label,
      Currency: 'NGN',
      'Transactions Count': txCountByVendorCode[v.accountCode] || 0,
      'Outstanding Balance (NGN)': Number(v.balance) || 0,
    }));

    exportRows.push({
      'Vendor Code': 'TOTAL',
      'Vendor Name': `All ${list.length} Vendors/Payables`,
      Category: 'Total Payables',
      Currency: 'NGN',
      'Transactions Count': allVendorTransactions.length,
      'Outstanding Balance (NGN)': filterMode === 'trade' ? totalTradeOwed : totalAllOwed,
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Vendors');

    const timestamp = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `Treasury_Intelligence_Vendors_${timestamp}.xlsx`);
  };

  const selectedVendor = allPayables.find((v) => v._id === selectedVendorId);
  const selectedBank = banks.find((b) => b._id === selectedBankId);

  if (loading && accounts.length === 0) {
    return (
      <LoadingScreen
        message="Loading Accounts Payable..."
        submessage="Retrieving vendor balances and posted settlement transactions..."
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
          <span>Accounts Payable</span>
          <ChevronRight size={12} />
          <span className="text-blue-500 font-bold">All Vendors</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight flex items-center gap-3">
              <Truck className="text-blue-500" size={26} />
              All Vendors &amp; Payables
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Click any vendor row to view its statement, or switch to{' '}
              <strong className="text-blue-400">All Transactions</strong> to inspect every posted vendor entry in one place.
            </p>
          </div>

          {/* ACTION PANE */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openBillModal()}
              disabled={allPayables.length === 0}
              className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5 shadow-lg shadow-amber-600/20 disabled:opacity-50 transition-all"
            >
              <Plus size={14} />
              Record Bill / Loan
            </button>

            <button
              onClick={() => openPayModal()}
              disabled={allPayables.length === 0}
              className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-2 shadow-lg shadow-rose-600/20 disabled:opacity-50 transition-all"
            >
              <ArrowUpRight size={14} />
              Settle / Pay Vendor
            </button>

            <button
              onClick={() => {
                setNewVendorName('');
                setNewVendorBalance('');
                setNewVendorCategory('21');
                setNewVendorMessage(null);
                setNewVendorModalOpen(true);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <Plus size={14} />
              New Vendor
            </button>

            <button
              onClick={exportVendorsToExcel}
              className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-emerald-400' : 'border-slate-200 hover:bg-slate-100 text-emerald-600'
              }`}
            >
              <Download size={14} />
              Export .xlsx
            </button>

            <button
              onClick={() => fetchData(true)}
              disabled={loading}
              className={`p-2 rounded-xl border transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-slate-400' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
              }`}
              title="Refresh vendors & transactions"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-blue-500' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* KPI TILES */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Trade Vendors Owed</span>
            <Truck size={16} className="text-pink-400" />
          </div>
          <div className="text-2xl font-black tracking-tight text-rose-400 font-mono">
            {formatNaira(totalTradeOwed)}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            210-series suppliers ({tradeVendors.length} registered)
          </p>
        </div>

        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Total Payables &amp; Loans</span>
            <Layers size={16} className="text-amber-400" />
          </div>
          <div className="text-2xl font-black tracking-tight text-amber-400 font-mono">
            {formatNaira(totalAllOwed)}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            {allPayables.length} accounts · {allVendorTransactions.length} posted transactions
          </p>
        </div>

        <div
          onClick={() => topPayable && openStatementDrawer(topPayable)}
          className={`p-5 rounded-2xl border transition-all cursor-pointer ${
            isDarkMode ? 'bg-slate-900/60 border-slate-800 hover:border-rose-500/40' : 'bg-white border-slate-200 shadow-sm hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Largest Payable</span>
            <ShieldAlert size={16} className="text-rose-500" />
          </div>
          <div className="text-xl font-black tracking-tight truncate">
            {topPayable ? topPayable.accountName : 'None'}
          </div>
          <p className="text-[10px] text-rose-400 font-mono font-bold mt-1">
            {topPayable ? formatNaira(topPayable.balance) : '—'}
          </p>
        </div>
      </div>

      {/* FILTER TABS & TABLE */}
      <div className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/50'}`}>
          {/* Tab Filter Chips */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                filterMode === 'all'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All Payables &amp; Loans ({allPayables.length})
            </button>
            <button
              onClick={() => setFilterMode('trade')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                filterMode === 'trade'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Trade Vendors ({tradeVendors.length})
            </button>
            <button
              onClick={() => setFilterMode('transactions')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                filterMode === 'transactions'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Receipt size={13} />
              All Transactions ({allVendorTransactions.length})
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                filterMode === 'transactions'
                  ? 'Search vendor, voucher #, description...'
                  : 'Search vendors by name or code...'
              }
              className={`w-full py-1.5 pl-9 pr-4 rounded-xl text-xs font-bold outline-none transition-all border ${
                isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-white border-slate-200 text-slate-800 focus:border-blue-600'
              }`}
            />
          </div>
        </div>

        {/* VIEW A: UNIFIED ALL VENDOR TRANSACTIONS TABLE */}
        {filterMode === 'transactions' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Batch #</th>
                  <th className="py-3 px-4">Vendor / Payable</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Offset / Bank</th>
                  <th className="py-3 px-4 text-right">Paid (Debit)</th>
                  <th className="py-3 px-4 text-right">Billed (Credit)</th>
                  <th className="py-3 px-3 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {displayedTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="py-14 text-center text-slate-500">
                      <Receipt className="mx-auto mb-2 opacity-30" size={32} />
                      <p className="font-bold text-xs uppercase tracking-widest">
                        No posted vendor transactions found
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => openVoucherDetail(tx)}
                      className={`cursor-pointer transition-colors group ${
                        isDarkMode ? 'hover:bg-slate-800/50' : 'hover:bg-blue-50/40'
                      }`}
                      title="Click to inspect full voucher details"
                    >
                      <td className="py-3.5 px-4 font-mono text-slate-400 whitespace-nowrap">
                        {new Date(tx.date).toLocaleDateString('en-NG', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-blue-400 whitespace-nowrap">
                        {tx.batchId}
                      </td>
                      <td className="py-3.5 px-4 font-bold whitespace-nowrap">
                        <span className="font-mono text-[10px] text-slate-500 mr-1.5">{tx.vendorCode}</span>
                        <span>{tx.vendorName}</span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs truncate">{tx.description}</td>
                      <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">{tx.counterparty}</td>
                      <td className="py-3.5 px-4 font-mono text-right font-bold text-emerald-400 whitespace-nowrap">
                        {tx.debit > 0 ? formatNaira(tx.debit) : '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-right font-bold text-rose-400 whitespace-nowrap">
                        {tx.credit > 0 ? formatNaira(tx.credit) : '—'}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <ChevronRight
                          size={14}
                          className="text-blue-400 opacity-40 group-hover:opacity-100 mx-auto transition-opacity"
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* VIEW B: VENDORS MASTER TABLE (CLICKABLE ROWS) */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                  <th className="py-3 px-5">Vendor Code</th>
                  <th className="py-3 px-5">Vendor Name</th>
                  <th className="py-3 px-5">Category / Channel</th>
                  <th className="py-3 px-5 text-center">Transactions</th>
                  <th className="py-3 px-5 text-right">Outstanding Owed</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {displayedVendors.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="py-12 text-center text-slate-500">
                      <Truck className="mx-auto mb-2 opacity-30" size={32} />
                      <p className="font-bold text-xs uppercase tracking-widest">No vendors found in this view</p>
                    </td>
                  </tr>
                ) : (
                  paginatedVendors.map((vendor) => {
                    const bal = Number(vendor.balance) || 0;
                    const badge = getVendorBadge(vendor.accountCode, vendor.accountName);
                    const txCount = txCountByVendorCode[vendor.accountCode] || 0;

                    return (
                      <tr
                        key={vendor._id}
                        onClick={() => openStatementDrawer(vendor)}
                        className={`cursor-pointer transition-colors group ${
                          isDarkMode ? 'hover:bg-slate-800/50' : 'hover:bg-rose-50/40'
                        }`}
                        title="Click to view all transactions for this vendor"
                      >
                        <td className="py-3.5 px-5 font-mono font-bold text-blue-400">
                          {vendor.accountCode}
                        </td>
                        <td className="py-3.5 px-5 font-bold">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-rose-500/10 flex items-center justify-center text-rose-400 shrink-0">
                              <Truck size={14} />
                            </div>
                            <span className="tracking-tight text-sm group-hover:text-blue-400 transition-colors">
                              {vendor.accountName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${badge.color}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openStatementDrawer(vendor);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition-all ${
                              txCount > 0
                                ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-600 hover:text-white'
                                : 'bg-slate-500/10 text-slate-500 border border-slate-700/40 hover:text-slate-300'
                            }`}
                          >
                            <Receipt size={11} />
                            <span>
                              {txCount} {txCount === 1 ? 'txn' : 'txns'}
                            </span>
                          </button>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-bold text-sm">
                          <span className={bal > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                            {formatNaira(bal)}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openPayModal(vendor._id);
                              }}
                              disabled={bal <= 0}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                                bal > 0
                                  ? isDarkMode
                                    ? 'border-rose-800 hover:border-rose-500 text-rose-400'
                                    : 'border-rose-300 hover:border-rose-600 text-rose-700'
                                  : 'opacity-40 cursor-not-allowed border-slate-800 text-slate-600'
                              }`}
                            >
                              Pay Vendor
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openStatementDrawer(vendor);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border flex items-center gap-1 transition-all ${
                                isDarkMode
                                  ? 'border-slate-700 hover:border-blue-500 text-slate-300 hover:text-blue-400'
                                  : 'border-slate-200 hover:border-blue-500 text-slate-600 hover:text-blue-600'
                              }`}
                              title="View Vendor Transactions"
                            >
                              <FileText size={12} />
                              <span>History</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={currentPage}
          totalItems={filterMode === 'transactions' ? displayedTransactions.length : displayedVendors.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel={filterMode === 'transactions' ? 'transactions' : 'vendors'}
          isDarkMode={isDarkMode}
        />
      </div>

      {/* ============================================================ */}
      {/* RECORD VENDOR BILL / BORROWING MODAL (ACCRUAL ACCOUNTING) */}
      {/* ============================================================ */}
      {billModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setBillModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}
          >
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-600/20 text-amber-500 flex items-center justify-center">
                  <Receipt size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Record Vendor Bill / Borrowing</h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {billMode === 'expense'
                      ? 'Accrual Purchase: DR Expense (P&L) ↔ CR Vendor Payable'
                      : 'Cash Borrowed: DR Bank Cash ↔ CR Lender Liability'}
                  </p>
                </div>
              </div>
              <button onClick={() => setBillModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleExecuteBill} className="p-6 space-y-4">
              {billMessage && (
                <div className={`p-3 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                  billMessage.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {billMessage.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                  <span>{billMessage.text}</span>
                </div>
              )}

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBillMode('expense');
                    setBillCounterId(expenseAccounts[0]?._id || '');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                    billMode === 'expense'
                      ? 'bg-amber-600 border-amber-500 text-white'
                      : isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Credit Purchase (Bill)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBillMode('borrowing');
                    setBillCounterId(banks[0]?._id || '');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                    billMode === 'borrowing'
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Loan / Cash Borrowed
                </button>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  {billMode === 'expense' ? 'Vendor (Credit — Increases Payable)' : 'Lender (Credit — Increases Loan)'}
                </label>
                <select
                  value={billVendorId}
                  onChange={(e) => setBillVendorId(e.target.value)}
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                >
                  {allPayables.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.accountCode} — {v.accountName} (Current Owed: ₦{(v.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  {billMode === 'expense'
                    ? 'Expense Category (Debit — Hits P&L Immediately)'
                    : 'Deposit Into Bank Account (Debit — Increases Cash)'}
                </label>
                <select
                  value={billCounterId}
                  onChange={(e) => setBillCounterId(e.target.value)}
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                >
                  {(billMode === 'expense' ? expenseAccounts : banks).map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.accountCode} — {acc.accountName} (Bal: ₦{(acc.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Amount (₦) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-amber-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-amber-600 focus:border-blue-600'
                    }`}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Posting Date
                  </label>
                  <input
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Description / Memo
                </label>
                <input
                  type="text"
                  value={billDesc}
                  onChange={(e) => setBillDesc(e.target.value)}
                  placeholder={
                    billMode === 'expense'
                      ? 'e.g. Tailored native wear purchased on credit'
                      : 'e.g. Short-term loan received into Opay'
                  }
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setBillModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={billLoading || !(parseFloat(billAmount) > 0)}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/20 disabled:opacity-50 transition-all"
                >
                  {billLoading ? 'Posting...' : billMode === 'expense' ? 'Post Vendor Bill' : 'Record Borrowing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* PAY VENDOR MODAL */}
      {/* ============================================================ */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-600/20 text-rose-500 flex items-center justify-center">
                  <ArrowUpRight size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Settle Vendor Payable</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Double-Entry: DR Vendor ↔ CR Bank</p>
                </div>
              </div>
              <button onClick={() => setPayModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleExecutePayment} className="p-6 space-y-4">
              {payMessage && (
                <div className={`p-3 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                  payMessage.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {payMessage.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                  <span>{payMessage.text}</span>
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Vendor / Creditor to Settle (Debit - Reduces Liability)
                </label>
                <select
                  value={selectedVendorId}
                  onChange={(e) => {
                    setSelectedVendorId(e.target.value);
                    const v = allPayables.find((item) => item._id === e.target.value);
                    if (v) setPaymentAmount(v.balance.toString());
                  }}
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                >
                  {allPayables.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.accountName} (Owed: ₦{(v.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Pay From Bank Account (Credit - Reduces Cash)
                </label>
                <select
                  value={selectedBankId}
                  onChange={(e) => setSelectedBankId(e.target.value)}
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                >
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.accountName} (Available: ₦{(b.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
                {selectedBank && (
                  <p className="text-[10px] text-slate-500 mt-1 font-mono">
                    Bank Cash Available: ₦{(selectedBank.balance || 0).toLocaleString()}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Payment Amount (₦) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-rose-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-rose-600 focus:border-blue-600'
                    }`}
                  />
                  {selectedVendor && (
                    <button
                      type="button"
                      onClick={() => setPaymentAmount(selectedVendor.balance.toString())}
                      className="text-[9px] font-mono text-blue-400 hover:underline mt-1"
                    >
                      Fill full balance (₦{(selectedVendor.balance || 0).toLocaleString()})
                    </button>
                  )}
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Payment Reference / Memo
                </label>
                <input
                  type="text"
                  value={paymentDesc}
                  onChange={(e) => setPaymentDesc(e.target.value)}
                  placeholder="e.g. Settle balance for tailored wears"
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={payLoading || !paymentAmount}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/20 disabled:opacity-50 transition-all flex items-center gap-2"
                >
                  {payLoading ? 'Posting Payment...' : 'Confirm Settlement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* NEW VENDOR MODAL */}
      {/* ============================================================ */}
      {newVendorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-600/20 text-rose-500 flex items-center justify-center">
                  <Plus size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Register New Vendor</h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Creates {newVendorCategory}0-Series Payable Account
                  </p>
                </div>
              </div>
              <button onClick={() => setNewVendorModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateVendor} className="p-6 space-y-4">
              {newVendorMessage && (
                <div className={`p-3 rounded-xl text-xs font-bold border ${
                  newVendorMessage.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {newVendorMessage.text}
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Payable Type
                </label>
                <div className="grid grid-cols-2 gap-2 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setNewVendorCategory('21')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      newVendorCategory === '21'
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    Trade Vendor (210)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewVendorCategory('23')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      newVendorCategory === '23'
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    Loan / Lender (230)
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Vendor / Lender Name *
                </label>
                <input
                  type="text"
                  value={newVendorName}
                  onChange={(e) => setNewVendorName(e.target.value)}
                  placeholder="e.g. Master Tailor, Tech Supplier"
                  required
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Opening Balance Owed (₦)
                </label>
                <input
                  type="number"
                  step="any"
                  value={newVendorBalance}
                  onChange={(e) => setNewVendorBalance(e.target.value)}
                  placeholder="0.00"
                  className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-rose-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-rose-600 focus:border-blue-600'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setNewVendorModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={newVendorLoading || !newVendorName.trim()}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/20 disabled:opacity-50 transition-all"
                >
                  {newVendorLoading ? 'Registering...' : 'Add Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* VENDOR STATEMENT DRAWER (CLICKABLE TRANSACTIONS) */}
      {/* ============================================================ */}
      {statementAccount && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setStatementAccount(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl h-full shadow-2xl flex flex-col border-l ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`p-6 border-b flex items-center justify-between shrink-0 ${isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'}`}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-blue-400">
                    [{statementAccount.accountCode}]
                  </span>
                  <h3 className="text-base font-black uppercase tracking-tight">
                    {statementAccount.accountName}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Vendor Ledger Statement — click any transaction row to inspect its voucher
                </p>
              </div>
              <button onClick={() => setStatementAccount(null)} className="p-2 text-slate-500 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className={`p-4 border-b flex items-center justify-between flex-wrap gap-3 shrink-0 ${isDarkMode ? 'border-slate-800 bg-slate-900/30' : 'border-slate-100 bg-rose-50/50'}`}>
              <div className="flex items-center gap-6">
                {statementData?.account?.openingBalance !== undefined && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Opening Balance</span>
                    <div className="text-sm font-mono font-bold text-slate-300">
                      {formatNaira(statementData.account.openingBalance)}
                    </div>
                  </div>
                )}
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Current Owed</span>
                  <div className={`text-xl font-mono font-black ${(statementAccount.balance || 0) > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {formatNaira(statementAccount.balance)}
                  </div>
                </div>
              </div>

              {(statementAccount.balance || 0) > 0 && (
                <button
                  onClick={() => {
                    setStatementAccount(null);
                    openPayModal(statementAccount._id);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 transition-all shadow-md shadow-rose-600/20"
                >
                  <ArrowUpRight size={12} />
                  Settle Balance
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {statementLoading ? (
                <LoadingScreen
                  message="Loading Vendor Ledger..."
                  submessage="Querying payable invoices, payment vouchers, and liabilities..."
                  fullScreen={false}
                />
              ) : statementData && statementData.transactions?.length > 0 ? (
                <div className="space-y-4">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                        <th className="py-2.5">Date</th>
                        <th className="py-2.5">Batch</th>
                        <th className="py-2.5">Description</th>
                        <th className="py-2.5 text-right">Paid (Dr)</th>
                        <th className="py-2.5 text-right">Billed (Cr)</th>
                        <th className="py-2.5 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/40 font-mono text-[11px]">
                      {statementData.transactions.map((tx, idx) => (
                        <tr
                          key={idx}
                          onClick={() => openVoucherDetail(tx)}
                          className="hover:bg-blue-500/10 cursor-pointer transition-colors"
                          title="Click to inspect full voucher"
                        >
                          <td className="py-3 text-slate-400 whitespace-nowrap">
                            {new Date(tx.date).toLocaleDateString('en-NG', { day: '2-digit', month: 'short' })}
                          </td>
                          <td className="py-3 text-blue-400 font-bold whitespace-nowrap">
                            {tx.batchId || tx.voucherNumber}
                          </td>
                          <td className="py-3 text-slate-300 font-sans text-xs max-w-[180px] truncate">
                            <div>{tx.description}</div>
                            {tx.counterparty && (
                              <div className="text-[10px] text-slate-500 truncate">{tx.counterparty}</div>
                            )}
                          </td>
                          <td className="py-3 text-right text-emerald-400 font-bold whitespace-nowrap">
                            {tx.debit > 0 ? formatNaira(tx.debit) : '—'}
                          </td>
                          <td className="py-3 text-right text-rose-400 font-bold whitespace-nowrap">
                            {tx.credit > 0 ? formatNaira(tx.credit) : '—'}
                          </td>
                          <td className="py-3 text-right font-bold text-slate-200 whitespace-nowrap">
                            {formatNaira(tx.runningBalance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-64 text-slate-500 text-center">
                  <Truck className="opacity-20 mb-3" size={40} />
                  <p className="text-xs uppercase font-bold tracking-widest text-slate-400">
                    No Transaction Vouchers Recorded Yet
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                    This vendor account is resting at its initial opening balance. When invoice or payment vouchers are posted, they will appear here.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* FULL VOUCHER DETAIL MODAL (OPENED BY CLICKING ANY TRANSACTION) */}
      {/* ============================================================ */}
      {selectedVoucher && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setSelectedVoucher(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`p-6 border-b flex items-start justify-between gap-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'}`}>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-sm font-black text-blue-400">
                    {selectedVoucher.batchId || selectedVoucher.voucherNumber}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
                    {selectedVoucher.journalType || 'GEN'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    <Lock size={10} />
                    {selectedVoucher.status}
                  </span>
                </div>
                <h3 className="text-base font-black mt-1.5">{selectedVoucher.description || 'Journal Voucher'}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Date:{' '}
                  {new Date(selectedVoucher.postedAt || selectedVoucher.entryDate || selectedVoucher.createdAt).toLocaleString('en-NG')}
                  {' · '}By: {selectedVoucher.modifiedBy || 'Admin'}
                </p>
              </div>
              <button onClick={() => setSelectedVoucher(null)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-6">
              <div className={`rounded-xl border overflow-hidden ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${isDarkMode ? 'bg-slate-900 text-slate-400 border-slate-800' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                      <th className="p-3">Account</th>
                      <th className="p-3">Description</th>
                      <th className="p-3 text-right">Debit</th>
                      <th className="p-3 text-right">Credit</th>
                      <th className="p-3">Offset Account</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40">
                    {(selectedVoucher.lines || []).map((l, idx) => (
                      <tr key={idx}>
                        <td className="p-3">
                          <span className="font-mono font-bold text-blue-400 block">{l.accountCode}</span>
                          <span className="text-[11px] text-slate-400">{l.accountName}</span>
                        </td>
                        <td className="p-3 text-xs">{l.description}</td>
                        <td className="p-3 font-mono text-right font-bold text-emerald-400 whitespace-nowrap">
                          {Number(l.debit) > 0 ? formatNaira(l.debit) : '—'}
                        </td>
                        <td className="p-3 font-mono text-right font-bold text-amber-400 whitespace-nowrap">
                          {Number(l.credit) > 0 ? formatNaira(l.credit) : '—'}
                        </td>
                        <td className="p-3">
                          {l.offsetAccountCode ? (
                            <>
                              <span className="font-mono font-bold text-amber-400 block">{l.offsetAccountCode}</span>
                              <span className="text-[11px] text-slate-400">{l.offsetAccountName}</span>
                            </>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 mt-5">
                <button
                  onClick={() => {
                    setSelectedVoucher(null);
                    setStatementAccount(null);
                    setActiveTab?.('Journal');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-700 hover:bg-slate-800 transition-all"
                >
                  Open General Journal
                </button>
                <button
                  onClick={() => setSelectedVoucher(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-all"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VendorsManagement;
