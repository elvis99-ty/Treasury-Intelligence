import React, { useState, useEffect, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import Pagination from './Pagination';
import { 
  Users, UserPlus, ArrowDownLeft, Download, RefreshCw, 
  Search, CheckCircle2, AlertTriangle, ChevronRight, X, 
  FileText, Wallet, Landmark, DollarSign, Clock
} from 'lucide-react';

const CustomersManagement = ({ isDarkMode = true, user, setActiveTab }) => {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Modals & Drawers
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [newCustomerModalOpen, setNewCustomerModalOpen] = useState(false);
  const [statementAccount, setStatementAccount] = useState(null);
  const [statementData, setStatementData] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);

  // Settlement Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedBankId, setSelectedBankId] = useState('');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [receiptDesc, setReceiptDesc] = useState('');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().split('T')[0]);
  const [receiveLoading, setReceiveLoading] = useState(false);
  const [receiveMessage, setReceiveMessage] = useState(null);

  // New Customer Form State
  const [newCustName, setNewCustName] = useState('');
  const [newCustBalance, setNewCustBalance] = useState('');
  const [newCustLoading, setNewCustLoading] = useState(false);
  const [newCustMessage, setNewCustMessage] = useState(null);

  const fetchAccounts = async (isManual = false) => {
    setLoading(true);
    if (isManual) {
      setActionLoading({
        message: 'Synchronizing Accounts Receivable...',
        submessage: 'Connecting to live ledger nodes and pulling customer balances...',
      });
    }
    try {
      const res = await API.get('/reports/accounts');
      setAccounts(res.data || []);
    } catch (err) {
      console.error('Error fetching customers:', err);
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  // Filter for Customers (170-series or receivable accounts)
  const customers = useMemo(() => {
    return accounts.filter(
      (a) => a.category === 'Asset' && (a.accountCode?.startsWith('17') || a.accountCode?.startsWith('15'))
    );
  }, [accounts]);

  // Filter for Banks (to deposit into)
  const banks = useMemo(() => {
    return accounts.filter(
      (a) => a.category === 'Asset' && (a.accountCode?.startsWith('14') || a.accountCode?.startsWith('10') || a.accountCode?.startsWith('11'))
    );
  }, [accounts]);

  // Total Outstanding Receivables
  const totalReceivables = useMemo(() => {
    return customers.reduce((sum, c) => sum + (Number(c.balance) || 0), 0);
  }, [customers]);

  // Filtered by Search
  const filteredCustomers = useMemo(() => {
    if (!searchTerm.trim()) return customers;
    const term = searchTerm.toLowerCase();
    return customers.filter(
      (c) =>
        c.accountName?.toLowerCase().includes(term) ||
        c.accountCode?.toLowerCase().includes(term)
    );
  }, [customers, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const paginatedCustomers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredCustomers.slice(start, start + pageSize);
  }, [filteredCustomers, currentPage, pageSize]);

  // Open Receive Payment Modal
  const openReceiveModal = (customerId = '') => {
    setSelectedCustomerId(customerId || (customers[0]?._id || ''));
    setSelectedBankId(banks[0]?._id || '');
    const foundCust = customers.find((c) => c._id === customerId);
    setReceiptAmount(foundCust ? (foundCust.balance || '').toString() : '');
    setReceiptDesc('');
    setReceiveMessage(null);
    setReceiveModalOpen(true);
  };

  // Submit Receipt
  const handleExecuteReceipt = async (e) => {
    e.preventDefault();
    if (!selectedCustomerId || !selectedBankId || !receiptAmount) {
      setReceiveMessage({ type: 'error', text: 'Please fill in all required fields.' });
      return;
    }

    setReceiveLoading(true);
    setReceiveMessage(null);
    setActionLoading({
      message: 'Recording Customer Receipt...',
      submessage: 'Debiting bank cash, clearing customer receivable counterparty, and sealing General Ledger...',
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
      await fetchAccounts();
      setTimeout(() => {
        setReceiveModalOpen(false);
      }, 1500);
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

  // Submit New Customer
  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName.trim()) {
      setNewCustMessage({ type: 'error', text: 'Customer name is required.' });
      return;
    }

    setNewCustLoading(true);
    setNewCustMessage(null);
    setActionLoading({
      message: 'Registering Customer Counterparty...',
      submessage: 'Generating 170-series account code and updating Accounts Receivable master...',
    });

    try {
      const res = await API.post('/reports/accounts', {
        accountName: newCustName.trim(),
        initialBalance: parseFloat(newCustBalance) || 0,
        category: 'Asset',
        accountCode: '', // auto-assign 170xxx
      });

      setNewCustMessage({ type: 'success', text: res.data.message });
      setNewCustName('');
      setNewCustBalance('');
      await fetchAccounts();
      setTimeout(() => {
        setNewCustomerModalOpen(false);
      }, 1200);
    } catch (err) {
      setNewCustMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to create customer.',
      });
    } finally {
      setNewCustLoading(false);
      setActionLoading(null);
    }
  };

  // Open Statement Drawer
  const openStatementDrawer = async (account) => {
    setStatementAccount(account);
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

  // Export to Excel (.xlsx)
  const exportCustomersToExcel = () => {
    if (customers.length === 0) return;

    const exportRows = customers.map((c) => ({
      'Customer Account': c.accountCode,
      'Customer Name': c.accountName,
      'Account Type': 'Receivable / Customer',
      'Currency': 'NGN',
      'Outstanding Balance (NGN)': Number(c.balance) || 0,
    }));

    exportRows.push({
      'Customer Account': 'TOTAL',
      'Customer Name': `All ${customers.length} Customers`,
      'Account Type': 'Total Receivables',
      'Currency': 'NGN',
      'Outstanding Balance (NGN)': totalReceivables,
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Customers');

    const timestamp = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `Treasury_Intelligence_Customers_${timestamp}.xlsx`);
  };

  const selectedCustomer = customers.find((c) => c._id === selectedCustomerId);
  const selectedBank = banks.find((b) => b._id === selectedBankId);

  if (loading && customers.length === 0) {
    return (
      <LoadingScreen
        message="Loading Accounts Receivable..."
        submessage="Connecting to live ledger nodes and retrieving customer accounts and open receivables..."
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
          <span>Accounts receivable</span>
          <ChevronRight size={12} />
          <span className="text-blue-500 font-bold">All customers</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight flex items-center gap-3">
              <Users className="text-blue-500" size={26} />
              All Customers (Accounts Receivable)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Entity: <span className="font-bold text-blue-400">TI</span> · Master list of counterparties, clients, and partners who owe you funds (170-Series).
            </p>
          </div>

          {/* ACTION PANE */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openReceiveModal()}
              disabled={customers.length === 0}
              className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 shadow-lg shadow-emerald-600/20 disabled:opacity-50 transition-all"
            >
              <ArrowDownLeft size={14} />
              Receive Payment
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
              onClick={exportCustomersToExcel}
              className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all ${
                isDarkMode ? 'border-slate-800 hover:bg-slate-900 text-emerald-400' : 'border-slate-200 hover:bg-slate-100 text-emerald-600'
              }`}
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
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-blue-500' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* KPI TILES */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Receivables */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Total Outstanding Receivables</span>
            <DollarSign size={16} className="text-emerald-400" />
          </div>
          <div className="text-2xl font-black tracking-tight text-emerald-400">
            ₦{totalReceivables.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Total funds owed to you across {customers.length} customer record{customers.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* Active Customers */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Registered Debtors</span>
            <Users size={16} className="text-blue-500" />
          </div>
          <div className="text-2xl font-black tracking-tight text-blue-400">
            {customers.length} Counterpart{customers.length === 1 ? 'y' : 'ies'}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Accounts mapped to 170-Series Ledger
          </p>
        </div>

        {/* Highest Receivable */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Largest Exposure</span>
            <Clock size={16} className="text-amber-400" />
          </div>
          <div className="text-xl font-black tracking-tight truncate">
            {customers[0] ? customers[0].accountName : 'None'}
          </div>
          <p className="text-[10px] text-amber-400 font-mono font-bold mt-1">
            {customers[0] ? `₦${(customers[0].balance || 0).toLocaleString()}` : '—'}
          </p>
        </div>
      </div>

      {/* MASTER CUSTOMERS TABLE */}
      <div className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/50'}`}>
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">
              Customer Directory ({filteredCustomers.length})
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 font-bold">
              170-Series
            </span>
          </div>

          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search customers by name or code..."
              className={`w-full py-1.5 pl-9 pr-4 rounded-xl text-xs font-bold outline-none transition-all border ${
                isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-white border-slate-200 text-slate-800 focus:border-blue-600'
              }`}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                <th className="py-3 px-5">Customer Code</th>
                <th className="py-3 px-5">Customer Name</th>
                <th className="py-3 px-5">Account Type</th>
                <th className="py-3 px-5 text-center">Cur</th>
                <th className="py-3 px-5 text-right">Outstanding Balance</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-12 text-center text-slate-500">
                    <Users className="mx-auto mb-2 opacity-30" size={32} />
                    <p className="font-bold text-xs uppercase tracking-widest">No customers found</p>
                  </td>
                </tr>
              ) : (
                paginatedCustomers.map((cust) => {
                  const bal = Number(cust.balance) || 0;
                  return (
                    <tr
                      key={cust._id}
                      className={`transition-colors ${
                        isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-blue-50/40'
                      }`}
                    >
                      <td className="py-3.5 px-5 font-mono font-bold text-blue-400">
                        {cust.accountCode}
                      </td>
                      <td className="py-3.5 px-5 font-bold">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400 shrink-0">
                            <Users size={14} />
                          </div>
                          <span className="tracking-tight text-sm">{cust.accountName}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          Receivable Node
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-center font-mono text-[10px] text-slate-400">
                        NGN
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold text-sm">
                        <span className={bal > 0 ? 'text-emerald-400' : 'text-slate-500'}>
                          ₦{bal.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openReceiveModal(cust._id)}
                            disabled={bal <= 0}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                              bal > 0
                                ? (isDarkMode ? 'border-emerald-800 hover:border-emerald-500 text-emerald-400' : 'border-emerald-300 hover:border-emerald-600 text-emerald-700')
                                : 'opacity-40 cursor-not-allowed border-slate-800 text-slate-600'
                            }`}
                          >
                            Receive Cash
                          </button>
                          <button
                            onClick={() => openStatementDrawer(cust)}
                            className={`p-1.5 rounded-lg border transition-all ${
                              isDarkMode ? 'border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white' : 'border-slate-200 hover:border-slate-300 text-slate-600'
                            }`}
                            title="View Customer Statement"
                          >
                            <FileText size={14} />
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

        <Pagination
          currentPage={currentPage}
          totalItems={filteredCustomers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="customers"
          isDarkMode={isDarkMode}
        />
      </div>

      {/* ============================================================ */}
      {/* RECEIVE PAYMENT MODAL */}
      {/* ============================================================ */}
      {receiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600/20 text-emerald-500 flex items-center justify-center">
                  <ArrowDownLeft size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Record Customer Receipt</h3>
                  <p className="text-[11px] text-slate-500 font-mono">D365 Settlement: DR Bank ↔ CR Customer</p>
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
                  Customer / Payer (Credit - Reduces Receivable)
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
                  Deposit Into Bank Account (Debit - Increases Cash)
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
                      {b.accountName} (Current: ₦{(b.balance || 0).toLocaleString()})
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
                  Payment Reference / Memo
                </label>
                <input
                  type="text"
                  value={receiptDesc}
                  onChange={(e) => setReceiptDesc(e.target.value)}
                  placeholder="e.g. Loan settlement / gig invoice payment"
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
                  disabled={receiveLoading || !receiptAmount}
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 disabled:opacity-50 transition-all flex items-center gap-2"
                >
                  {receiveLoading ? 'Posting Settlement...' : 'Confirm Receipt'}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
            <div className={`p-6 border-b flex items-center justify-between ${isDarkMode ? 'border-slate-800 bg-slate-900/50' : 'border-slate-100 bg-slate-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 text-blue-500 flex items-center justify-center">
                  <UserPlus size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-tight">Register Customer</h3>
                  <p className="text-[11px] text-slate-500 font-mono">Creates 170-Series Receivable</p>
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
                  Customer / Debtor Name *
                </label>
                <input
                  type="text"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="e.g. John Doe, Freelance Client"
                  required
                  className={`w-full mt-1.5 p-3 rounded-xl text-xs font-bold outline-none border transition-all ${
                    isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600'
                  }`}
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Opening Receivable Balance (₦)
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
                  className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20 disabled:opacity-50 transition-all"
                >
                  {newCustLoading ? 'Registering...' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* CUSTOMER STATEMENT DRAWER */}
      {/* ============================================================ */}
      {statementAccount && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`w-full max-w-2xl h-full shadow-2xl flex flex-col border-l ${
            isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-900'
          }`}>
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
                  Customer Ledger Statement
                </p>
              </div>
              <button onClick={() => setStatementAccount(null)} className="p-2 text-slate-500 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className={`p-4 border-b flex items-center justify-between shrink-0 ${isDarkMode ? 'border-slate-800 bg-slate-900/30' : 'border-slate-100 bg-emerald-50/50'}`}>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Receivable Balance</span>
                <div className="text-xl font-mono font-black text-emerald-400">
                  ₦{(statementAccount.balance || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              <button
                onClick={() => {
                  setStatementAccount(null);
                  openReceiveModal(statementAccount._id);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-all shadow-md shadow-emerald-600/20"
              >
                <ArrowDownLeft size={12} />
                Receive Settlement
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {statementLoading ? (
                <LoadingScreen
                  message="Loading Customer Ledger..."
                  submessage="Querying open invoices and payment vouchers from General Ledger..."
                  fullScreen={false}
                />
              ) : statementData && statementData.transactions?.length > 0 ? (
                <div className="space-y-4">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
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
                        <tr key={idx} className="hover:bg-slate-800/30">
                          <td className="py-2.5 text-slate-400">
                            {new Date(tx.date).toLocaleDateString('en-NG', { day: '2-digit', month: 'short' })}
                          </td>
                          <td className="py-2.5 text-blue-400 font-bold">{tx.voucherNumber}</td>
                          <td className="py-2.5 text-slate-300 font-sans text-xs max-w-[160px] truncate">{tx.description}</td>
                          <td className="py-2.5 text-right text-emerald-400 font-bold">
                            {tx.debit > 0 ? `₦${tx.debit.toLocaleString()}` : '—'}
                          </td>
                          <td className="py-2.5 text-right text-rose-400 font-bold">
                            {tx.credit > 0 ? `₦${tx.credit.toLocaleString()}` : '—'}
                          </td>
                          <td className="py-2.5 text-right font-bold text-slate-200">
                            ₦{(tx.runningBalance || 0).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-64 text-slate-500 text-center">
                  <Users className="opacity-20 mb-3" size={40} />
                  <p className="text-xs uppercase font-bold tracking-widest text-slate-400">
                    No Transaction Vouchers Recorded Yet
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                    This customer account is resting at its initial opening balance. When receipts or invoice vouchers are posted, they will appear here.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomersManagement;
