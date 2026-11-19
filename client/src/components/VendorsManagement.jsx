import React, { useState, useEffect, useMemo } from 'react';
import API from '../api/axios';
import * as XLSX from 'xlsx';
import LoadingScreen from './LoadingScreen';
import { 
  Truck, Plus, ArrowUpRight, Download, RefreshCw, 
  Search, CheckCircle2, AlertTriangle, ChevronRight, X, 
  FileText, Wallet, Landmark, DollarSign, Layers, ShieldAlert
} from 'lucide-react';

const VendorsManagement = ({ isDarkMode = true, user, setActiveTab }) => {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState('trade'); // 'trade' (210xxx) | 'all' (210xxx + 230xxx)

  // Modals & Drawers
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [newVendorModalOpen, setNewVendorModalOpen] = useState(false);
  const [statementAccount, setStatementAccount] = useState(null);
  const [statementData, setStatementData] = useState(null);
  const [statementLoading, setStatementLoading] = useState(false);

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
  const [newVendorCategory, setNewVendorCategory] = useState('21'); // '21' for trade vendor, '23' for general liability
  const [newVendorLoading, setNewVendorLoading] = useState(false);
  const [newVendorMessage, setNewVendorMessage] = useState(null);

  const fetchAccounts = async (isManual = false) => {
    setLoading(true);
    if (isManual) {
      setActionLoading({
        message: 'Synchronizing Accounts Payable...',
        submessage: 'Connecting to live ledger nodes and pulling vendor obligations...',
      });
    }
    try {
      const res = await API.get('/reports/accounts');
      setAccounts(res.data || []);
    } catch (err) {
      console.error('Error fetching vendors:', err);
    } finally {
      setLoading(false);
      setActionLoading(null);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  // Filter for Vendors & Payables
  const tradeVendors = useMemo(() => {
    return accounts.filter((a) => a.category === 'Liability' && a.accountCode?.startsWith('21'));
  }, [accounts]);

  const allPayables = useMemo(() => {
    return accounts.filter((a) => a.category === 'Liability' && (a.accountCode?.startsWith('21') || a.accountCode?.startsWith('23')));
  }, [accounts]);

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

  // Banks for paying out
  const banks = useMemo(() => {
    return accounts.filter(
      (a) => a.category === 'Asset' && (a.accountCode?.startsWith('14') || a.accountCode?.startsWith('10') || a.accountCode?.startsWith('11'))
    );
  }, [accounts]);

  // Total Owed
  const totalTradeOwed = useMemo(() => {
    return tradeVendors.reduce((sum, v) => sum + (Number(v.balance) || 0), 0);
  }, [tradeVendors]);

  const totalAllOwed = useMemo(() => {
    return allPayables.reduce((sum, v) => sum + (Number(v.balance) || 0), 0);
  }, [allPayables]);

  // Classify Vendor Category Badge
  const getVendorBadge = (code, name) => {
    const lower = name.toLowerCase();
    if (code.startsWith('21')) {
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

  // Open Pay Vendor Modal
  const openPayModal = (vendorId = '') => {
    const targetList = filterMode === 'trade' ? tradeVendors : allPayables;
    const chosenId = vendorId || (targetList[0]?._id || '');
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
      await fetchAccounts();
      setTimeout(() => {
        setPayModalOpen(false);
      }, 1500);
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
      submessage: 'Generating 210-series account code and updating Accounts Payable master...',
    });

    try {
      const res = await API.post('/reports/accounts', {
        accountName: newVendorName.trim(),
        initialBalance: parseFloat(newVendorBalance) || 0,
        category: 'Liability',
        accountCode: '', // auto-assigns 210xxx or 230xxx
      });

      setNewVendorMessage({ type: 'success', text: res.data.message });
      setNewVendorName('');
      setNewVendorBalance('');
      await fetchAccounts();
      setTimeout(() => {
        setNewVendorModalOpen(false);
      }, 1200);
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
  const exportVendorsToExcel = () => {
    const list = filterMode === 'trade' ? tradeVendors : allPayables;
    if (list.length === 0) return;

    const exportRows = list.map((v) => ({
      'Vendor Code': v.accountCode,
      'Vendor Name': v.accountName,
      'Category': getVendorBadge(v.accountCode, v.accountName).label,
      'Currency': 'NGN',
      'Outstanding Balance (NGN)': Number(v.balance) || 0,
    }));

    exportRows.push({
      'Vendor Code': 'TOTAL',
      'Vendor Name': `All ${list.length} Vendors/Payables`,
      'Category': 'Total Payables',
      'Currency': 'NGN',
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

  if (loading && displayedVendors.length === 0) {
    return (
      <LoadingScreen
        message="Loading Accounts Payable..."
        submessage="Connecting to live ledger nodes and retrieving vendor schedules and debt obligations..."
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
          <span>Accounts payable</span>
          <ChevronRight size={12} />
          <span className="text-blue-500 font-bold">All vendors</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight flex items-center gap-3">
              <Truck className="text-blue-500" size={26} />
              All Vendors (Accounts Payable)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Entity: <span className="font-bold text-blue-400">TI</span> · Master list of designers, trade suppliers, and financial obligations owed (210/230-Series).
            </p>
          </div>

          {/* ACTION PANE */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => openPayModal()}
              disabled={displayedVendors.length === 0}
              className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-2 shadow-lg shadow-rose-600/20 disabled:opacity-50 transition-all"
            >
              <ArrowUpRight size={14} />
              Settle / Pay Vendor
            </button>

            <button
              onClick={() => {
                setNewVendorName('');
                setNewVendorBalance('');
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
        {/* Total Trade Payables */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Trade Vendors Owed</span>
            <Truck size={16} className="text-pink-400" />
          </div>
          <div className="text-2xl font-black tracking-tight text-rose-400">
            ₦{totalTradeOwed.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Fashion designers &amp; clothiers ({tradeVendors.length} active)
          </p>
        </div>

        {/* Total All Obligations */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Total Liabilities &amp; Debt</span>
            <Layers size={16} className="text-amber-400" />
          </div>
          <div className="text-2xl font-black tracking-tight text-amber-400">
            ₦{totalAllOwed.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Includes 5 personal loans &amp; take-offs ({allPayables.length} total)
          </p>
        </div>

        {/* Largest Payable */}
        <div className={`p-5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest">Top Payable Counterparty</span>
            <ShieldAlert size={16} className="text-rose-500" />
          </div>
          <div className="text-xl font-black tracking-tight truncate">
            {allPayables[0] ? allPayables[0].accountName : 'None'}
          </div>
          <p className="text-[10px] text-rose-400 font-mono font-bold mt-1">
            {allPayables[0] ? `₦${(allPayables[0].balance || 0).toLocaleString()}` : '—'}
          </p>
        </div>
      </div>

      {/* FILTER TABS & SEARCH */}
      <div className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/50'}`}>
          {/* Tab Filter Chips */}
          <div className="flex items-center gap-2">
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
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                filterMode === 'all'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All Payables &amp; Loans ({allPayables.length})
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search vendors by name or code..."
              className={`w-full py-1.5 pl-9 pr-4 rounded-xl text-xs font-bold outline-none transition-all border ${
                isDarkMode ? 'bg-slate-950/60 border-slate-800 text-slate-200 focus:border-blue-500' : 'bg-white border-slate-200 text-slate-800 focus:border-blue-600'
              }`}
            />
          </div>
        </div>

        {/* Master Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={`border-b text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'border-slate-800 text-slate-400 bg-slate-950/40' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                <th className="py-3 px-5">Vendor Code</th>
                <th className="py-3 px-5">Vendor Name</th>
                <th className="py-3 px-5">Category / Channel</th>
                <th className="py-3 px-5 text-center">Cur</th>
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
                displayedVendors.map((vendor) => {
                  const bal = Number(vendor.balance) || 0;
                  const badge = getVendorBadge(vendor.accountCode, vendor.accountName);

                  return (
                    <tr
                      key={vendor._id}
                      className={`transition-colors ${
                        isDarkMode ? 'hover:bg-slate-800/40' : 'hover:bg-rose-50/30'
                      }`}
                    >
                      <td className="py-3.5 px-5 font-mono font-bold text-blue-400">
                        {vendor.accountCode}
                      </td>
                      <td className="py-3.5 px-5 font-bold">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-rose-500/10 flex items-center justify-center text-rose-400 shrink-0">
                            <Truck size={14} />
                          </div>
                          <span className="tracking-tight text-sm">{vendor.accountName}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${badge.color}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-center font-mono text-[10px] text-slate-400">
                        NGN
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold text-sm">
                        <span className={bal > 0 ? 'text-rose-400' : 'text-slate-500'}>
                          ₦{bal.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openPayModal(vendor._id)}
                            disabled={bal <= 0}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                              bal > 0
                                ? (isDarkMode ? 'border-rose-800 hover:border-rose-500 text-rose-400' : 'border-rose-300 hover:border-rose-600 text-rose-700')
                                : 'opacity-40 cursor-not-allowed border-slate-800 text-slate-600'
                            }`}
                          >
                            Pay Vendor
                          </button>
                          <button
                            onClick={() => openStatementDrawer(vendor)}
                            className={`p-1.5 rounded-lg border transition-all ${
                              isDarkMode ? 'border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white' : 'border-slate-200 hover:border-slate-300 text-slate-600'
                            }`}
                            title="View Vendor Statement"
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
      </div>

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
                  <p className="text-[11px] text-slate-500 font-mono">D365 Settlement: DR Vendor ↔ CR Bank</p>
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
                  placeholder="e.g. Settle balance for 2 tailored native wears"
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
                  <p className="text-[11px] text-slate-500 font-mono">Creates 210-Series Trade Payable</p>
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
                  Vendor Name *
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
      {/* VENDOR STATEMENT DRAWER */}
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
                  Vendor Ledger Statement
                </p>
              </div>
              <button onClick={() => setStatementAccount(null)} className="p-2 text-slate-500 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className={`p-4 border-b flex items-center justify-between shrink-0 ${isDarkMode ? 'border-slate-800 bg-slate-900/30' : 'border-slate-100 bg-rose-50/50'}`}>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Amount Owed</span>
                <div className="text-xl font-mono font-black text-rose-400">
                  ₦{(statementAccount.balance || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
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
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {statementLoading ? (
                <LoadingScreen
                  message="Loading Vendor Ledger..."
                  submessage="Querying payable invoices, payment vouchers, and liabilities from General Ledger..."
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
    </div>
  );
};

export default VendorsManagement;
