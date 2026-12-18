import React, { useState, useEffect, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import Pagination from './Pagination';
import {
  Users,
  UserPlus,
  ArrowDownLeft,
  Download,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  X,
  FileText,
  Receipt,
  Plus,
  Lock,
  TrendingUp,
} from 'lucide-react';

const formatNaira = (val, hidden = false) =>
  hidden
    ? '••••••'
    : `₦${(Number(val) || 0).toLocaleString('en-NG', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

const CustomersManagement = ({ isDarkMode = true, user, setActiveTab, balancesHidden = false }) => {
  const [accounts, setAccounts] = useState([]);
  const [journals, setJournals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewTab, setViewTab] = useState('customers'); // 'customers' | 'transactions'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Modals & Drawers
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [chargeModalOpen, setChargeModalOpen] = useState(false);
  const [newCustomerModalOpen, setNewCustomerModalOpen] = useState(false);
  const [statementAccount, setStatementAccount] = useState(null);
  const [statementData, setStatementData] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState(null);

  // Receive Cash Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedBankId, setSelectedBankId] = useState('');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [receiptDesc, setReceiptDesc] = useState('');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().split('T')[0]);
  const [receiveLoading, setReceiveLoading] = useState(false);
  const [receiveMessage, setReceiveMessage] = useState(null);

  // Record Invoice / Cash Advance Form State
  const [chargeMode, setChargeMode] = useState('invoice'); // 'invoice' (Credit Revenue) | 'advance' (Cash Loan Given)
  const [chargeCustomerId, setChargeCustomerId] = useState('');
  const [chargeCounterId, setChargeCounterId] = useState('');
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeDesc, setChargeDesc] = useState('');
  const [chargeDate, setChargeDate] = useState(new Date().toISOString().split('T')[0]);
  const [chargeLoading, setChargeLoading] = useState(false);
  const [chargeMessage, setChargeMessage] = useState(null);

  // New Customer Form State
  const [newCustName, setNewCustName] = useState('');
  const [newCustBalance, setNewCustBalance] = useState('');
  const [newCustLoading, setNewCustLoading] = useState(false);
  const [newCustMessage, setNewCustMessage] = useState(null);

  const fetchData = async (isManual = false) => {
    if (isManual) {
      setActionLoading({
        message: 'Synchronizing Accounts Receivable...',
        submessage: 'Pulling live customer balances and posted receivable vouchers...',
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
      console.error('Error fetching customers & transactions:', err);
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Customers (170-series / 150-series Asset receivables)
  const customers = useMemo(
    () =>
      accounts.filter(
        (a) => a.category === 'Asset' && (a.accountCode?.startsWith('17') || a.accountCode?.startsWith('15'))
      ),
    [accounts]
  );

  // Banks (140-series)
  const banks = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.category === 'Asset' &&
          (a.accountCode?.startsWith('14') || a.accountCode?.startsWith('10') || a.accountCode?.startsWith('11'))
      ),
    [accounts]
  );

  // Revenue Streams (400-series)
  const revenueAccounts = useMemo(
    () => accounts.filter((a) => a.category === 'Revenue' || a.accountCode?.startsWith('4')),
    [accounts]
  );

  const customerByCode = useMemo(() => {
    const map = {};
    for (const c of customers) map[c.accountCode] = c;
    return map;
  }, [customers]);

  // All posted customer / receivable transactions in one unified list
  const allCustomerTransactions = useMemo(() => {
    const list = [];
    for (const entry of journals) {
      if (entry.status !== 'Posted') continue;
      for (const line of entry.lines || []) {
        const primaryIsCust =
          Boolean(customerByCode[line.accountCode]) ||
          line.accountCode?.startsWith('17') ||
          line.accountCode?.startsWith('15');
        const offsetIsCust =
          Boolean(customerByCode[line.offsetAccountCode]) ||
          line.offsetAccountCode?.startsWith('17') ||
          line.offsetAccountCode?.startsWith('15');

        if (primaryIsCust) {
          list.push({
            id: `${entry._id}-${line._id || Math.random()}-p`,
            entryId: entry._id,
            entry,
            date: line.date || entry.entryDate || entry.postedAt,
            batchId: entry.batchId || entry.voucherNumber,
            journalType: entry.journalType || 'CUST',
            customerCode: line.accountCode,
            customerName: line.accountName || customerByCode[line.accountCode]?.accountName || line.accountCode,
            counterparty: line.offsetAccountName
              ? `${line.offsetAccountCode} — ${line.offsetAccountName}`
              : 'Multi-line Journal',
            description: line.description || entry.description || '',
            debit: Number(line.debit) || 0,
            credit: Number(line.credit) || 0,
          });
        }
        if (offsetIsCust) {
          list.push({
            id: `${entry._id}-${line._id || Math.random()}-o`,
            entryId: entry._id,
            entry,
            date: line.date || entry.entryDate || entry.postedAt,
            batchId: entry.batchId || entry.voucherNumber,
            journalType: entry.journalType || 'CUST',
            customerCode: line.offsetAccountCode,
            customerName:
              line.offsetAccountName ||
              customerByCode[line.offsetAccountCode]?.accountName ||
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
  }, [journals, customerByCode]);

  const txCountByCustomerCode = useMemo(() => {
    const counts = {};
    for (const tx of allCustomerTransactions) {
      counts[tx.customerCode] = (counts[tx.customerCode] || 0) + 1;
    }
    return counts;
  }, [allCustomerTransactions]);

  // Totals & Top Debtor
  const totalReceivables = useMemo(
    () => customers.reduce((sum, c) => sum + (Number(c.balance) || 0), 0),
    [customers]
  );

  const topCustomer = useMemo(() => {
    if (customers.length === 0) return null;
    return [...customers].sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0))[0];
  }, [customers]);

  // Search filters
  const filteredCustomers = useMemo(() => {
    if (!searchTerm.trim()) return customers;
    const term = searchTerm.toLowerCase();
    return customers.filter(
      (c) =>
        c.accountName?.toLowerCase().includes(term) ||
        c.accountCode?.toLowerCase().includes(term)
    );
  }, [customers, searchTerm]);

  const filteredTransactions = useMemo(() => {
    if (!searchTerm.trim()) return allCustomerTransactions;
    const term = searchTerm.toLowerCase();
    return allCustomerTransactions.filter(
      (tx) =>
        tx.customerName?.toLowerCase().includes(term) ||
        tx.customerCode?.toLowerCase().includes(term) ||
        tx.batchId?.toLowerCase().includes(term) ||
        tx.description?.toLowerCase().includes(term) ||
        tx.counterparty?.toLowerCase().includes(term)
    );
  }, [allCustomerTransactions, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [viewTab, searchTerm]);

  const paginatedCustomers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredCustomers.slice(start, start + pageSize);
  }, [filteredCustomers, currentPage, pageSize]);

  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, currentPage, pageSize]);

  // ── MODAL OPENERS & HANDLERS ───────────────────────────────────────────────
  const openReceiveModal = (customerId = '') => {
    const chosenId = customerId || customers[0]?._id || '';
    setSelectedCustomerId(chosenId);
    setSelectedBankId(banks[0]?._id || '');
    const foundCust = customers.find((c) => c._id === chosenId);
    setReceiptAmount(foundCust ? (foundCust.balance || '').toString() : '');
    setReceiptDesc('');
    setReceiptDate(new Date().toISOString().split('T')[0]);
    setReceiveMessage(null);
    setReceiveModalOpen(true);
  };

  const handleExecuteReceipt = async (e) => {
    e.preventDefault();
    if (!selectedCustomerId || !selectedBankId || !(parseFloat(receiptAmount) > 0)) {
      setReceiveMessage({ type: 'error', text: 'Please fill in all required fields.' });
      return;
    }

    setReceiveLoading(true);
    setReceiveMessage(null);
    setActionLoading({
      message: 'Recording Customer Receipt...',
      submessage: 'Debiting bank cash, crediting customer receivable, and sealing voucher...',
    });

    try {
      const res = await API.post('/journal/customer-payment', {
        customerAccountId: selectedCustomerId,
        bankAccountId: selectedBankId,
        amount: parseFloat(receiptAmount),
        description: receiptDesc,
        entryDate: receiptDate,
      });

      setReceiveMessage({ type: 'success', text: res.data.message });
      await fetchData();
      setTimeout(() => {
        setReceiveModalOpen(false);
      }, 1100);
    } catch (err) {
      setReceiveMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to record customer payment.',
      });
    } finally {
      setReceiveLoading(false);
      setActionLoading(null);
    }
  };

  const openChargeModal = (customerId = '', defaultMode = 'invoice') => {
    const chosenId = customerId || customers[0]?._id || '';
    const effectiveMode = defaultMode === 'invoice' && revenueAccounts.length === 0 ? 'advance' : defaultMode;
    setChargeMode(effectiveMode);
    setChargeCustomerId(chosenId);
    setChargeCounterId(
      effectiveMode === 'invoice' ? revenueAccounts[0]?._id || '' : banks[0]?._id || ''
    );
    setChargeAmount('');
    setChargeDesc('');
    setChargeDate(new Date().toISOString().split('T')[0]);
    setChargeMessage(null);
    setChargeModalOpen(true);
  };

  const handleExecuteCharge = async (e) => {
    e.preventDefault();
    if (!chargeCustomerId || !chargeCounterId || !(parseFloat(chargeAmount) > 0)) {
      setChargeMessage({ type: 'error', text: 'Please select customer, offsetting account, and enter a valid amount.' });
      return;
    }

    setChargeLoading(true);
    setChargeMessage(null);
    setActionLoading({
      message: chargeMode === 'advance' ? 'Recording Loan / Cash Advance...' : 'Posting Customer Invoice...',
      submessage:
        chargeMode === 'advance'
          ? 'Debiting customer receivable, crediting bank cash, and sealing voucher...'
          : 'Debiting customer receivable, crediting Revenue (P&L), and sealing voucher...',
    });

    try {
      const res = await API.post('/journal/customer-charge', {
        customerAccountId: chargeCustomerId,
        counterAccountId: chargeCounterId,
        mode: chargeMode,
        amount: parseFloat(chargeAmount),
        description: chargeDesc,
        entryDate: chargeDate,
      });

      setChargeMessage({ type: 'success', text: res.data.message });
      await fetchData();
      setTimeout(() => {
        setChargeModalOpen(false);
      }, 1100);
    } catch (err) {
      setChargeMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to post customer invoice or advance.',
      });
    } finally {
      setChargeLoading(false);
      setActionLoading(null);
    }
  };

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName.trim()) {
      setNewCustMessage({ type: 'error', text: 'Customer name is required.' });
      return;
    }

    setNewCustLoading(true);
    setNewCustMessage(null);
    setActionLoading({
      message: 'Registering Customer Receivable...',
      submessage: 'Assigning 170-series account code and updating Accounts Receivable...',
    });

    try {
      const res = await API.post('/reports/accounts', {
        accountName: newCustName.trim(),
        initialBalance: parseFloat(newCustBalance) || 0,
        category: 'Asset',
        accountPrefix: '17',
      });

      setNewCustMessage({ type: 'success', text: res.data.message });
      setNewCustName('');
      setNewCustBalance('');
      await fetchData();
      setTimeout(() => {
        setNewCustomerModalOpen(false);
      }, 1000);
    } catch (err) {
      setNewCustMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to register customer.',
      });
    } finally {
      setNewCustLoading(false);
      setActionLoading(null);
    }
  };

  const openStatementDrawer = async (account) => {
    setStatementAccount(account);
    setStatementData(null);
    setStatementLoading(true);
    try {
      const res = await API.get(`/reports/statement/${account._id}`);
      setStatementData(res.data);
    } catch (err) {
      console.error('Error fetching customer statement:', err);
    } finally {
      setStatementLoading(false);
    }
  };

  const openVoucherDetail = (tx) => {
    const found =
      tx.entry ||
      journals.find(
        (j) =>
          (tx.entryId && String(j._id) === String(tx.entryId)) ||
          (tx.batchId && j.batchId === tx.batchId) ||
          (tx.voucherNumber && j.voucherNumber === tx.voucherNumber)
      );
    if (found) setSelectedVoucher(found);
  };

  const exportToExcel = () => {
    if (viewTab === 'transactions') {
      if (filteredTransactions.length === 0) return;
      const rows = filteredTransactions.map((tx) => ({
        Date: new Date(tx.date).toLocaleDateString('en-NG'),
        'Batch #': tx.batchId,
        'Customer Code': tx.customerCode,
        'Customer Name': tx.customerName,
        'Offset Account': tx.counterparty,
        Description: tx.description,
        'Billed / Lent (Debit)': tx.debit,
        'Received (Credit)': tx.credit,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Customer Transactions');
      XLSX.writeFile(wb, `Treasury_Customer_Transactions_${new Date().toISOString().split('T')[0]}.xlsx`);
      return;
    }

    if (customers.length === 0) return;
    const rows = customers.map((c) => ({
      'Customer Code': c.accountCode,
      'Customer Name': c.accountName,
      Currency: 'NGN',
      'Transactions Count': txCountByCustomerCode[c.accountCode] || 0,
      'Outstanding Receivable (NGN)': Number(c.balance) || 0,
    }));
    rows.push({
      'Customer Code': 'TOTAL',
      'Customer Name': `All ${customers.length} Customers`,
      Currency: 'NGN',
      'Transactions Count': allCustomerTransactions.length,
      'Outstanding Receivable (NGN)': totalReceivables,
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customers');
    XLSX.writeFile(wb, `Treasury_Customers_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const selectedCustomer = customers.find((c) => c._id === selectedCustomerId);
  const selectedChargeBank = banks.find((b) => b._id === chargeCounterId);

  if (loading && accounts.length === 0) {
    return (
      <LoadingScreen
        message="Loading Accounts Receivable..."
        submessage="Retrieving customer balances and posted receivable vouchers..."
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {actionLoading && (
        <LoadingScreen message={actionLoading.message} submessage={actionLoading.submessage} />
      )}

      {/* BREADCRUMB & HEADER */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-slate-500">
          <span>Treasury Intelligence</span>
          <ChevronRight size={12} />
          <span>Accounts Receivable</span>
          <ChevronRight size={12} />
          <span className="text-blue-500 font-bold">All Customers</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight flex items-center gap-3">
              <Users className="text-emerald-500" size={26} />
              All Customers (Receivables)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Click any customer row to inspect their ledger statement, or switch to{' '}
              <strong className="text-blue-400">All Transactions</strong> to view every posted receivable entry.
            </p>
          </div>

          {/* ACTION PANE */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openChargeModal()}
              disabled={customers.length === 0}
              className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 shadow-lg shadow-blue-600/20 disabled:opacity-50 transition-all"
            >
              <Plus size={14} />
              Record Invoice / Loan
            </button>

            <button
              onClick={() => openReceiveModal()}
              disabled={customers.length === 0}
              className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 disabled:opacity-50 transition-all"
            >
              <ArrowDownLeft size={14} />
              Receive Cash
            </button>

            <button
              onClick={() => {
                setNewCustName('');
                setNewCustBalance('');
                setNewCustMessage(null);
                setNewCustomerModalOpen(true);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <UserPlus size={14} />
              New Customer
            </button>

            <button
              onClick={exportToExcel}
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
              title="Refresh customers & transactions"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-blue-500' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* KPI TILES */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`p-5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Total Receivables</span>
            <TrendingUp size={16} className="text-emerald-400" />
          </div>
          <div className="text-2xl font-black tracking-tight text-emerald-400 font-mono">
            {formatNaira(totalReceivables, balancesHidden)}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Owed to you across {customers.length} customer(s)
          </p>
        </div>

        <div className={`p-5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Posted AR Activity</span>
            <Receipt size={16} className="text-blue-400" />
          </div>
          <div className="text-2xl font-black tracking-tight font-mono">
            {allCustomerTransactions.length}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Invoices, advances &amp; cash receipts
          </p>
        </div>

        <div
          onClick={() => topCustomer && openStatementDrawer(topCustomer)}
          className={`p-5 rounded-2xl border transition-all cursor-pointer ${
            isDarkMode ? 'bg-slate-900/60 border-slate-800 hover:border-emerald-500/40' : 'bg-white border-slate-200 shadow-sm hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Largest Receivable</span>
            <Users size={16} className="text-cyan-400" />
          </div>
          <div className="text-xl font-black tracking-tight truncate">
            {topCustomer ? topCustomer.accountName : 'None'}
          </div>
          <p className="text-[10px] text-emerald-400 font-mono font-bold mt-1">
            {topCustomer ? formatNaira(topCustomer.balance, balancesHidden) : '—'}
          </p>
        </div>
      </div>

      {/* FILTER TABS & TABLE */}
      <div className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/50'}`}>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setViewTab('customers')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                viewTab === 'customers'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All Customers ({customers.length})
            </button>
            <button
              onClick={() => setViewTab('transactions')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                viewTab === 'transactions'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Receipt size={13} />
              All Transactions ({allCustomerTransactions.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                viewTab === 'transactions'
                  ? 'Search customer, batch #, description...'
                  : 'Search customers by name or code...'
              }
              className={`w-full py-1.5 pl-9 pr-4 rounded-xl text-xs font-bold outline-none transition-all border ${
                isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-white border-slate-200 text-slate-800 focus:border-blue-600'
              }`}
            />
          </div>
        </div>

        {/* VIEW A: UNIFIED ALL CUSTOMER TRANSACTIONS */}
        {viewTab === 'transactions' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Batch #</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Offset Account</th>
                  <th className="py-3 px-4 text-right">Billed / Lent (Dr)</th>
                  <th className="py-3 px-4 text-right">Received (Cr)</th>
                  <th className="py-3 px-3 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {paginatedTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="py-14 text-center text-slate-500">
                      <Receipt className="mx-auto mb-2 opacity-30" size={32} />
                      <p className="font-bold text-xs uppercase tracking-widest">
                        No posted customer transactions yet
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
                        <span className="font-mono text-[10px] text-slate-500 mr-1.5">{tx.customerCode}</span>
                        <span>{tx.customerName}</span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs truncate">{tx.description}</td>
                      <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">{tx.counterparty}</td>
                      <td className="py-3.5 px-4 font-mono text-right font-bold text-blue-400 whitespace-nowrap">
                        {tx.debit > 0 ? formatNaira(tx.debit, balancesHidden) : '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-right font-bold text-emerald-400 whitespace-nowrap">
                        {tx.credit > 0 ? formatNaira(tx.credit, balancesHidden) : '—'}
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
          /* VIEW B: CUSTOMERS MASTER TABLE (CLICKABLE ROWS) */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                  <th className="py-3 px-5">Customer Code</th>
                  <th className="py-3 px-5">Customer Name</th>
                  <th className="py-3 px-5 text-center">Transactions</th>
                  <th className="py-3 px-5 text-right">Outstanding Receivable</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {paginatedCustomers.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-12 text-center text-slate-500">
                      <Users className="mx-auto mb-2 opacity-30" size={32} />
                      <p className="font-bold text-xs uppercase tracking-widest">No customers found</p>
                    </td>
                  </tr>
                ) : (
                  paginatedCustomers.map((cust) => {
                    const bal = Number(cust.balance) || 0;
                    const txCount = txCountByCustomerCode[cust.accountCode] || 0;

                    return (
                      <tr
                        key={cust._id}
                        onClick={() => openStatementDrawer(cust)}
                        className={`cursor-pointer transition-colors group ${
                          isDarkMode ? 'hover:bg-slate-800/50' : 'hover:bg-blue-50/40'
                        }`}
                        title="Click to view all transactions for this customer"
                      >
                        <td className="py-3.5 px-5 font-mono font-bold text-blue-400">
                          {cust.accountCode}
                        </td>
                        <td className="py-3.5 px-5 font-bold">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400 shrink-0">
                              <Users size={14} />
                            </div>
                            <span className="tracking-tight text-sm group-hover:text-blue-400 transition-colors">
                              {cust.accountName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openStatementDrawer(cust);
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
                          <span className={bal > 0 ? 'text-emerald-400' : 'text-slate-500'}>
                            {formatNaira(bal, balancesHidden)}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openChargeModal(cust._id);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                                isDarkMode
                                  ? 'border-blue-800 hover:border-blue-500 text-blue-400'
                                  : 'border-blue-300 hover:border-blue-600 text-blue-700'
                              }`}
                            >
                              Invoice / Lend
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openReceiveModal(cust._id);
                              }}
                              disabled={bal <= 0}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                                bal > 0
                                  ? isDarkMode
                                    ? 'border-emerald-800 hover:border-emerald-500 text-emerald-400'
                                    : 'border-emerald-300 hover:border-emerald-600 text-emerald-700'
                                  : 'opacity-40 cursor-not-allowed border-slate-800 text-slate-600'
                              }`}
                            >
                              Receive Cash
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openStatementDrawer(cust);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border flex items-center gap-1 transition-all ${
                                isDarkMode
                                  ? 'border-slate-700 hover:border-blue-500 text-slate-300 hover:text-blue-400'
                                  : 'border-slate-200 hover:border-blue-500 text-slate-600 hover:text-blue-600'
                              }`}
                              title="View Customer Statement"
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
          totalItems={viewTab === 'transactions' ? filteredTransactions.length : filteredCustomers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel={viewTab === 'transactions' ? 'transactions' : 'customers'}
          isDarkMode={isDarkMode}
        />
      </div>

      {/* ============================================================ */}
      {/* RECORD INVOICE / LOAN ADVANCE MODAL (ACCRUAL AR) */}
      {/* ============================================================ */}
      {chargeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setChargeModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}
          >
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 text-blue-500 flex items-center justify-center">
                  <Receipt size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Record Invoice or Loan Given</h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {chargeMode === 'invoice'
                      ? 'Accrual Revenue: DR Customer ↔ CR Revenue (P&L)'
                      : 'Cash Advance: DR Customer ↔ CR Bank Cash'}
                  </p>
                </div>
              </div>
              <button onClick={() => setChargeModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleExecuteCharge} className="p-6 space-y-4">
              {chargeMessage && (
                <div className={`p-3 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                  chargeMessage.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {chargeMessage.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                  <span>{chargeMessage.text}</span>
                </div>
              )}

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setChargeMode('invoice');
                    setChargeCounterId(revenueAccounts[0]?._id || '');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                    chargeMode === 'invoice'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Unpaid Invoice (Revenue)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChargeMode('advance');
                    setChargeCounterId(banks[0]?._id || '');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                    chargeMode === 'advance'
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Loan / Cash Advance Given
                </button>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Customer (Debit — Increases Receivable)
                </label>
                <select
                  value={chargeCustomerId}
                  onChange={(e) => setChargeCustomerId(e.target.value)}
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                >
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.accountCode} — {c.accountName} (Current Bal: ₦{(c.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  {chargeMode === 'invoice'
                    ? 'Revenue Stream (Credit — Hits P&L Revenue Immediately)'
                    : 'Disburse From Bank Account (Credit — Reduces Cash)'}
                </label>
                <select
                  value={chargeCounterId}
                  onChange={(e) => setChargeCounterId(e.target.value)}
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                >
                  {(chargeMode === 'invoice' ? revenueAccounts : banks).map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.accountCode} — {acc.accountName} (Bal: ₦{(acc.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
                {chargeMode === 'advance' && selectedChargeBank && (
                  <p className="text-[10px] text-slate-500 mt-1 font-mono">
                    Available Cash: {formatNaira(selectedChargeBank.balance, balancesHidden)}
                  </p>
                )}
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
                    value={chargeAmount}
                    onChange={(e) => setChargeAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-blue-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-blue-600 focus:border-blue-600'
                    }`}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Posting Date
                  </label>
                  <input
                    type="date"
                    value={chargeDate}
                    onChange={(e) => setChargeDate(e.target.value)}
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
                  value={chargeDesc}
                  onChange={(e) => setChargeDesc(e.target.value)}
                  placeholder={
                    chargeMode === 'invoice'
                      ? 'e.g. Web app milestone invoice (Net 14)'
                      : 'e.g. Short-term cash loan sent via Opay'
                  }
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setChargeModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={chargeLoading || !(parseFloat(chargeAmount) > 0)}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20 disabled:opacity-50 transition-all"
                >
                  {chargeLoading ? 'Posting...' : chargeMode === 'invoice' ? 'Post Invoice' : 'Post Advance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* RECEIVE PAYMENT MODAL */}
      {/* ============================================================ */}
      {receiveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setReceiveModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}
          >
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600/20 text-emerald-500 flex items-center justify-center">
                  <ArrowDownLeft size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Record Customer Receipt</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Double-Entry: DR Bank ↔ CR Customer</p>
                </div>
              </div>
              <button onClick={() => setReceiveModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleExecuteReceipt} className="p-6 space-y-4">
              {receiveMessage && (
                <div className={`p-3 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                  receiveMessage.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {receiveMessage.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                  <span>{receiveMessage.text}</span>
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Customer / Payer (Credit — Reduces Receivable)
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => {
                    setSelectedCustomerId(e.target.value);
                    const c = customers.find((cust) => cust._id === e.target.value);
                    if (c) setReceiptAmount(c.balance.toString());
                  }}
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                >
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.accountName} (Owed: ₦{(c.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Deposit Into Bank Account (Debit — Increases Cash)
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
                      {b.accountName} (Bal: ₦{(b.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Amount Received (₦) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={receiptAmount}
                    onChange={(e) => setReceiptAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-emerald-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-emerald-600 focus:border-blue-600'
                    }`}
                  />
                  {selectedCustomer && (
                    <button
                      type="button"
                      onClick={() => setReceiptAmount(selectedCustomer.balance.toString())}
                      className="text-[9px] font-mono text-blue-400 hover:underline mt-1"
                    >
                      Fill full balance (₦{(selectedCustomer.balance || 0).toLocaleString()})
                    </button>
                  )}
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Receipt Date
                  </label>
                  <input
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                      isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Reference / Memo
                </label>
                <input
                  type="text"
                  value={receiptDesc}
                  onChange={(e) => setReceiptDesc(e.target.value)}
                  placeholder="e.g. Repayment received into Opay"
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setReceiveModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={receiveLoading || !(parseFloat(receiptAmount) > 0)}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 disabled:opacity-50 transition-all"
                >
                  {receiveLoading ? 'Posting...' : 'Confirm Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* NEW CUSTOMER MODAL */}
      {/* ============================================================ */}
      {newCustomerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setNewCustomerModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}
          >
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600/20 text-emerald-500 flex items-center justify-center">
                  <UserPlus size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Register New Customer</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Creates 170-Series Receivable Account</p>
                </div>
              </div>
              <button onClick={() => setNewCustomerModalOpen(false)} className="p-2 text-slate-500 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="p-6 space-y-4">
              {newCustMessage && (
                <div className={`p-3 rounded-xl text-xs font-bold border ${
                  newCustMessage.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}>
                  {newCustMessage.text}
                </div>
              )}

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Customer / Client Name *
                </label>
                <input
                  type="text"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="e.g. Vera Gee, Acme Client"
                  required
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Opening Balance Owed to You (₦)
                </label>
                <input
                  type="number"
                  step="any"
                  value={newCustBalance}
                  onChange={(e) => setNewCustBalance(e.target.value)}
                  placeholder="0.00"
                  className={`w-full mt-1.5 p-3 rounded-xl text-sm font-mono font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-emerald-400 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-emerald-600 focus:border-blue-600'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setNewCustomerModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={newCustLoading || !newCustName.trim()}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 disabled:opacity-50 transition-all"
                >
                  {newCustLoading ? 'Registering...' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* CUSTOMER STATEMENT DRAWER (CLICKABLE TRANSACTIONS) */}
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
                  Customer Ledger Statement — click any transaction row to inspect its voucher
                </p>
              </div>
              <button onClick={() => setStatementAccount(null)} className="p-2 text-slate-500 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className={`p-4 border-b flex items-center justify-between flex-wrap gap-3 shrink-0 ${isDarkMode ? 'border-slate-800 bg-slate-900/30' : 'border-slate-100 bg-emerald-50/40'}`}>
              <div className="flex items-center gap-6">
                {statementData?.account?.openingBalance !== undefined && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Opening Balance</span>
                    <div className="text-sm font-mono font-bold text-slate-300">
                      {formatNaira(statementData.account.openingBalance, balancesHidden)}
                    </div>
                  </div>
                )}
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Current Receivable</span>
                  <div className="text-xl font-mono font-black text-emerald-400">
                    {formatNaira(statementAccount.balance, balancesHidden)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setStatementAccount(null);
                    openChargeModal(statementAccount._id);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white transition-all"
                >
                  + Invoice / Lend
                </button>
                {(statementAccount.balance || 0) > 0 && (
                  <button
                    onClick={() => {
                      setStatementAccount(null);
                      openReceiveModal(statementAccount._id);
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white transition-all"
                  >
                    Receive Cash
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {statementLoading ? (
                <LoadingScreen
                  message="Loading Customer Statement..."
                  submessage="Querying invoices, advances, and payment receipts..."
                  fullScreen={false}
                />
              ) : statementData && statementData.transactions?.length > 0 ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                      <th className="py-2.5">Date</th>
                      <th className="py-2.5">Batch</th>
                      <th className="py-2.5">Description</th>
                      <th className="py-2.5 text-right">Billed (Dr)</th>
                      <th className="py-2.5 text-right">Paid (Cr)</th>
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
                        <td className="py-3 text-right text-blue-400 font-bold whitespace-nowrap">
                          {tx.debit > 0 ? formatNaira(tx.debit, balancesHidden) : '—'}
                        </td>
                        <td className="py-3 text-right text-emerald-400 font-bold whitespace-nowrap">
                          {tx.credit > 0 ? formatNaira(tx.credit, balancesHidden) : '—'}
                        </td>
                        <td className="py-3 text-right font-bold text-slate-200 whitespace-nowrap">
                          {formatNaira(tx.runningBalance, balancesHidden)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="flex flex-col items-center justify-center h-64 text-slate-500 text-center">
                  <Users className="opacity-20 mb-3" size={40} />
                  <p className="text-xs uppercase font-bold tracking-widest text-slate-400">
                    No Transaction Vouchers Recorded Yet
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                    This customer account is resting at its initial opening balance. Invoices, loans, and receipts will appear here once posted.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* FULL VOUCHER DETAIL MODAL */}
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
                    {selectedVoucher.journalType || 'CUST'}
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
                          {Number(l.debit) > 0 ? formatNaira(l.debit, balancesHidden) : '—'}
                        </td>
                        <td className="p-3 font-mono text-right font-bold text-amber-400 whitespace-nowrap">
                          {Number(l.credit) > 0 ? formatNaira(l.credit, balancesHidden) : '—'}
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

export default CustomersManagement;
