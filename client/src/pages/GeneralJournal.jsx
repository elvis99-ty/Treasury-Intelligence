import React, { useState, useEffect } from "react";
import API from "../api/axios";
import {
  Plus,
  Save,
  CheckCircle2,
  Play,
  Trash2,
  ChevronLeft,
  AlertCircle,
  Lock,
  RefreshCw,
  ArrowLeft,
  Info,
} from "lucide-react";

const journalRegistry = {
  BKR: "Bank Reconciliation Journal",
  MACJ: "Management Account Correction Journal",
  ACRJ: "Accrual Journal",
  CPV: "Cheque Payment Voucher",
  PCV: "Payment Cheque Voucher",
  FAJ: "Fixed Asset Journal",
  TXJ: "Tax & VAT Adjustment",
  GEN: "General Ledger Journal",
};

// Normal balance hint per category
const normalSide = (category) => {
  if (category === "Asset" || category === "Expense") {
    return { label: "Dr increases balance", color: "text-blue-400", badge: "DR" };
  }
  return { label: "Cr increases balance", color: "text-amber-400", badge: "CR" };
};

// Group accounts by category for the dropdown
const groupedAccounts = (accounts) => {
  const groups = { Asset: [], Liability: [], Equity: [], Revenue: [], Expense: [] };
  for (const acc of accounts) {
    if (groups[acc.category]) groups[acc.category].push(acc);
  }
  return groups;
};

const GeneralJournal = ({ setActiveTab, isDarkMode = true }) => {
  // VIEW: 'list' | 'detail'
  const [view, setView] = useState("list");
  const [batches, setBatches] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [postingLoading, setPostingLoading] = useState(false);
  const [savingLoading, setSavingLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState({ type: "", text: "" });

  // Inline new voucher form state in list view
  const [showNewForm, setShowNewForm] = useState(false);
  const [newVoucherForm, setNewVoucherForm] = useState({ journalType: "GEN", description: "" });

  // Add-line form state in detail view
  const [newLine, setNewLine] = useState({ accountId: "", debit: "", credit: "", memo: "" });

  // Detail view header state
  const [editHeader, setEditHeader] = useState({ description: "", journalType: "GEN", entryDate: "" });

  const theme = {
    bg: isDarkMode ? "bg-slate-950 text-slate-200" : "bg-white text-slate-900",
    toolbar: isDarkMode ? "bg-slate-900/90 border-slate-800 text-white backdrop-blur" : "bg-white border-gray-200 text-slate-800",
    tableHeader: isDarkMode ? "bg-slate-900 text-slate-400 border-slate-800" : "bg-gray-50 text-gray-600 border-gray-200",
    tableRow: isDarkMode ? "border-slate-800/60 hover:bg-white/5" : "border-gray-100 hover:bg-blue-50/40",
    card: isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-gray-200 shadow-sm",
    input: isDarkMode ? "bg-slate-950 border-slate-700 text-white placeholder:text-slate-600" : "bg-white border-gray-300 text-slate-900 placeholder:text-gray-400",
  };

  // ── DATA FETCHING ───────────────────────────────────────────────────────────
  const fetchData = async () => {
    setLoading(true);
    try {
      const [journalRes, accountsRes] = await Promise.all([
        API.get("/journal"),
        API.get("/reports/accounts"),
      ]);
      setBatches(journalRes.data);
      setAccounts(accountsRes.data);
    } catch (err) {
      console.error("Failed to load journal data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ── COMPUTED BALANCE ────────────────────────────────────────────────────────
  const totalDebit = selectedVoucher
    ? selectedVoucher.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
    : 0;
  const totalCredit = selectedVoucher
    ? selectedVoucher.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0)
    : 0;
  const difference = Math.abs(totalDebit - totalCredit);
  const isBalanced = difference < 0.01 && totalDebit > 0;

  // ── ACTIONS ─────────────────────────────────────────────────────────────────
  const showMsg = (type, text) => {
    setActionMessage({ type, text });
    setTimeout(() => setActionMessage({ type: "", text: "" }), 6000);
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    try {
      const { data } = await API.post("/journal", {
        journalType: newVoucherForm.journalType,
        description: newVoucherForm.description || journalRegistry[newVoucherForm.journalType],
        lines: [],
      });
      setBatches([data, ...batches]);
      setNewVoucherForm({ journalType: "GEN", description: "" });
      setShowNewForm(false);
      openDetail(data);
    } catch (err) {
      showMsg("error", err.response?.data?.message || "Failed to create voucher.");
    }
  };

  const openDetail = (voucher) => {
    setSelectedVoucher(voucher);
    setEditHeader({
      description: voucher.description || "",
      journalType: voucher.journalType || "GEN",
      entryDate: voucher.entryDate ? voucher.entryDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
    });
    setNewLine({ accountId: "", debit: "", credit: "", memo: "" });
    setActionMessage({ type: "", text: "" });
    setView("detail");
  };

  const handleSaveDraft = async () => {
    if (!selectedVoucher) return;
    setSavingLoading(true);
    try {
      const { data } = await API.put(`/journal/${selectedVoucher._id}`, {
        description: editHeader.description,
        journalType: editHeader.journalType,
        entryDate: editHeader.entryDate,
        lines: selectedVoucher.lines,
      });
      setSelectedVoucher(data);
      setBatches(batches.map(b => b._id === data._id ? data : b));
      showMsg("success", "Draft voucher saved successfully.");
    } catch (err) {
      showMsg("error", err.response?.data?.message || "Save failed.");
    } finally {
      setSavingLoading(false);
    }
  };

  const handleAddLine = async () => {
    if (!selectedVoucher || !newLine.accountId) return;
    const acc = accounts.find(a => a._id === newLine.accountId);
    if (!acc) return;
    const debit = parseFloat(newLine.debit) || 0;
    const credit = parseFloat(newLine.credit) || 0;
    if (debit <= 0 && credit <= 0) {
      showMsg("error", "Enter either a Debit or Credit amount.");
      return;
    }
    const updatedLines = [
      ...selectedVoucher.lines,
      {
        accountId: acc._id,
        accountCode: acc.accountCode,
        accountName: acc.accountName,
        category: acc.category,
        description: newLine.memo || selectedVoucher.description,
        debit,
        credit,
      },
    ];
    try {
      const { data } = await API.put(`/journal/${selectedVoucher._id}`, { lines: updatedLines });
      setSelectedVoucher(data);
      setBatches(batches.map(b => b._id === data._id ? data : b));
      setNewLine({ accountId: "", debit: "", credit: "", memo: "" });
    } catch (err) {
      showMsg("error", err.response?.data?.message || "Failed to add line.");
    }
  };

  const handleRemoveLine = async (index) => {
    if (!selectedVoucher || selectedVoucher.status === "Posted") return;
    const updatedLines = selectedVoucher.lines.filter((_, i) => i !== index);
    try {
      const { data } = await API.put(`/journal/${selectedVoucher._id}`, { lines: updatedLines });
      setSelectedVoucher(data);
      setBatches(batches.map(b => b._id === data._id ? data : b));
    } catch (err) {
      showMsg("error", err.response?.data?.message || "Failed to remove line.");
    }
  };

  const handlePostVoucher = async () => {
    if (!selectedVoucher || !isBalanced) return;
    setPostingLoading(true);
    try {
      const { data } = await API.post(`/journal/${selectedVoucher._id}/post`);
      setSelectedVoucher(data.entry);
      setBatches(batches.map(b => b._id === data.entry._id ? data.entry : b));
      showMsg("success", "✅ Voucher successfully posted to General Ledger! All balances updated.");
    } catch (err) {
      showMsg("error", `❌ ${err.response?.data?.message || "Posting failed."}`);
    } finally {
      setPostingLoading(false);
    }
  };

  const handleDeleteVoucher = async (voucherId) => {
    if (!confirm("Are you sure you want to delete this draft voucher?")) return;
    try {
      await API.delete(`/journal/${voucherId}`);
      setBatches(batches.filter(b => b._id !== voucherId));
      if (view === "detail") setView("list");
    } catch (err) {
      showMsg("error", err.response?.data?.message || "Could not delete voucher.");
    }
  };

  const selectedAccount = accounts.find(a => a._id === newLine.accountId);
  const accountGroups = groupedAccounts(accounts);

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 1: REGISTER LIST (Full Window)
  // ═══════════════════════════════════════════════════════════════════════════
  if (view === "list") {
    return (
      <div className={`flex flex-col min-h-full ${theme.bg} animate-in fade-in duration-300`}>
        {/* COMMAND BAR */}
        <div className={`flex items-center justify-between px-4 py-2.5 border-b ${theme.toolbar} sticky top-0 z-20`}>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("Overview")}
              className="p-1.5 hover:bg-blue-500/10 rounded-lg text-slate-400 hover:text-blue-500 transition-colors"
              title="Back to Overview"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="font-bold text-xs uppercase tracking-wider text-blue-500 mr-4">General Journal</span>
            <button
              onClick={() => setShowNewForm(!showNewForm)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-all shadow-sm"
            >
              <Plus size={14} /> New Voucher
            </button>
            <button
              onClick={fetchData}
              className={`flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${isDarkMode ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-gray-200 hover:bg-gray-100 text-gray-600'}`}
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
          <div className="text-[11px] font-mono opacity-50">
            {batches.length} VOUCHER{batches.length !== 1 ? "S" : ""} REGISTERED
          </div>
        </div>

        <div className="p-6 flex-1 overflow-y-auto">
          {/* HEADER INTRO */}
          <div className="mb-5">
            <h2 className="text-lg font-black tracking-tight">Journal Register (Dynamics 365 Standard)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Double-entry vouchers for cash flow, bank transactions, expenses, and revenue recognition. Click any voucher row to open full-page ledger lines.
            </p>
          </div>

          {/* INLINE NEW VOUCHER INITIALIZER */}
          {showNewForm && (
            <form
              onSubmit={handleCreateVoucher}
              className={`mb-6 p-5 rounded-2xl border-2 border-dashed space-y-4 animate-in fade-in duration-200 ${isDarkMode ? 'border-blue-600/40 bg-blue-500/5' : 'border-blue-300 bg-blue-50'}`}
            >
              <div className="flex justify-between items-center">
                <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">Initialize New Journal Voucher</p>
                <span className="text-[10px] text-slate-400">Opens full-screen lines editor immediately</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider opacity-60 block mb-1">Journal Type</label>
                  <select
                    value={newVoucherForm.journalType}
                    onChange={e => setNewVoucherForm({ ...newVoucherForm, journalType: e.target.value })}
                    className={`w-full p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                  >
                    {Object.entries(journalRegistry).map(([code, name]) => (
                      <option key={code} value={code}>{code} — {name}</option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="text-[10px] font-black uppercase tracking-wider opacity-60 block mb-1">Voucher Description</label>
                  <input
                    type="text"
                    placeholder="e.g. Inflow of tech revenue, Monthly rent payment, Equipment purchase..."
                    value={newVoucherForm.description}
                    onChange={e => setNewVoucherForm({ ...newVoucherForm, description: e.target.value })}
                    className={`w-full p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewForm(false)} className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/20">
                  Create Voucher &amp; Enter Lines →
                </button>
              </div>
            </form>
          )}

          {/* VOUCHER TABLE */}
          <div className={`border rounded-2xl overflow-hidden ${theme.card}`}>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className={`border-b ${theme.tableHeader}`}>
                  <th className="px-4 py-3 text-left font-mono font-bold uppercase">Voucher Number</th>
                  <th className="px-4 py-3 text-left font-bold uppercase">Type</th>
                  <th className="px-4 py-3 text-left font-bold uppercase">Description</th>
                  <th className="px-4 py-3 text-center font-bold uppercase">Status</th>
                  <th className="px-4 py-3 text-right font-bold uppercase">Total Dr (₦)</th>
                  <th className="px-4 py-3 text-left font-bold uppercase">Posting Date</th>
                  <th className="px-4 py-3 text-center font-bold uppercase">Lines</th>
                  <th className="px-4 py-3 text-center"></th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} className="p-8 text-center text-slate-500">Loading vouchers...</td></tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-slate-500">
                      No journal vouchers found. Click &quot;+ New Voucher&quot; above to create your first balanced transaction.
                    </td>
                  </tr>
                ) : (
                  batches.map(batch => (
                    <tr
                      key={batch._id}
                      onClick={() => openDetail(batch)}
                      className={`border-b cursor-pointer transition-colors ${theme.tableRow}`}
                    >
                      <td className="px-4 py-3 font-mono text-blue-500 font-bold hover:underline">
                        {batch.voucherNumber}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-400">
                          {batch.journalType}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium max-w-xs truncate">{batch.description}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          batch.status === "Posted"
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                            : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                        }`}>
                          {batch.status === "Posted" ? "● Posted" : "○ Draft"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold">
                        ₦{(batch.totalDebit || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-slate-400">
                        {new Date(batch.entryDate || batch.createdAt).toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" })}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-500">
                        {batch.lines?.length || 0} lines
                      </td>
                      <td className="px-4 py-3 text-center" onClick={e => e.stopPropagation()}>
                        {batch.status !== "Posted" ? (
                          <button
                            onClick={() => handleDeleteVoucher(batch._id)}
                            className="p-1 hover:text-red-400 text-slate-500 transition-colors"
                            title="Delete draft"
                          >
                            <Trash2 size={14} />
                          </button>
                        ) : (
                          <Lock size={12} className="inline text-slate-600" title="Posted — sealed & immutable" />
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 2: FULL-PAGE DETAIL VIEW (D365 Style, No Popup/Modal)
  // ═══════════════════════════════════════════════════════════════════════════
  const isPosted = selectedVoucher?.status === "Posted";

  return (
    <div className={`flex flex-col min-h-full ${theme.bg} animate-in fade-in duration-300`}>

      {/* ── D365 COMMAND BAR / RIBBON ── */}
      <div className={`flex items-center justify-between px-6 py-3 border-b ${theme.toolbar} sticky top-0 z-20 flex-wrap gap-3`}>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Back to register */}
          <button
            onClick={() => setView("list")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-all ${isDarkMode ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-gray-200 hover:bg-gray-100 text-gray-600'}`}
          >
            <ArrowLeft size={14} /> Journal Register
          </button>

          <div className={`w-px h-5 ${isDarkMode ? 'bg-slate-700' : 'bg-gray-200'} mx-1`} />

          {/* Save Draft */}
          {!isPosted && (
            <button
              onClick={handleSaveDraft}
              disabled={savingLoading}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-all ${isDarkMode ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-gray-200 hover:bg-gray-100 text-gray-600'} disabled:opacity-50`}
            >
              <Save size={14} /> {savingLoading ? "Saving..." : "Save Draft"}
            </button>
          )}

          {/* Validate */}
          {!isPosted && (
            <button
              onClick={() => {
                if (isBalanced) {
                  showMsg("success", "✅ Validation passed — Total Debit equals Total Credit. Balanced and ready to post.");
                } else if (totalDebit === 0 && totalCredit === 0) {
                  showMsg("error", "❌ Validation failed — Voucher has no lines entered.");
                } else {
                  showMsg("error", `❌ Out of balance — Debit: ₦${totalDebit.toLocaleString()} | Credit: ₦${totalCredit.toLocaleString()} | Difference: ₦${difference.toLocaleString()}`);
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-all ${isDarkMode ? 'border-slate-700 hover:bg-slate-800 text-blue-400' : 'border-blue-200 hover:bg-blue-50 text-blue-600'}`}
            >
              <CheckCircle2 size={14} /> Validate
            </button>
          )}

          {/* Post to Ledger */}
          {!isPosted && (
            <button
              onClick={handlePostVoucher}
              disabled={!isBalanced || postingLoading}
              className="flex items-center gap-2 px-5 py-2 text-xs font-black rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed uppercase tracking-wider"
            >
              <Play size={14} /> {postingLoading ? "Posting..." : "Post to Ledger"}
            </button>
          )}

          {/* Delete Draft */}
          {!isPosted && (
            <button
              onClick={() => handleDeleteVoucher(selectedVoucher._id)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-rose-400 transition-all"
            >
              <Trash2 size={14} /> Delete Draft
            </button>
          )}
        </div>

        {/* Status indicator */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-mono text-slate-400">
            BATCH: {selectedVoucher?.batchId || "GL-BATCH"}
          </span>
          <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
            isPosted
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
          }`}>
            {isPosted ? "● Posted" : "○ Draft"}
          </span>
        </div>
      </div>

      {/* ── ACTION MESSAGE BANNER ── */}
      {actionMessage.text && (
        <div className={`px-6 py-3 text-xs font-semibold border-b ${
          actionMessage.type === "success"
            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
            : "bg-rose-500/10 border-rose-500/20 text-rose-400"
        }`}>
          {actionMessage.text}
        </div>
      )}

      <div className="p-6 space-y-6 flex-1 overflow-y-auto">

        {/* ── VOUCHER HEADER CARD ── */}
        <div className={`rounded-2xl border p-6 ${theme.card}`}>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            {/* Voucher Number (read-only) */}
            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">Voucher Number</label>
              <p className="font-mono text-lg font-black text-blue-500">{selectedVoucher?.voucherNumber}</p>
            </div>

            {/* Journal Type */}
            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">Journal Type</label>
              {isPosted ? (
                <p className="text-sm font-bold">{selectedVoucher?.journalType} — {journalRegistry[selectedVoucher?.journalType]}</p>
              ) : (
                <select
                  value={editHeader.journalType}
                  onChange={e => setEditHeader({ ...editHeader, journalType: e.target.value })}
                  className={`w-full p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                >
                  {Object.entries(journalRegistry).map(([code, name]) => (
                    <option key={code} value={code}>{code} — {name}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Entry Date */}
            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">Posting Date</label>
              {isPosted ? (
                <p className="text-sm font-bold">
                  {new Date(selectedVoucher?.entryDate).toLocaleDateString("en-NG", { day: "2-digit", month: "long", year: "numeric" })}
                </p>
              ) : (
                <input
                  type="date"
                  value={editHeader.entryDate}
                  onChange={e => setEditHeader({ ...editHeader, entryDate: e.target.value })}
                  className={`w-full p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                />
              )}
            </div>

            {/* Description */}
            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">Voucher Description</label>
              {isPosted ? (
                <p className="text-sm font-bold">{selectedVoucher?.description}</p>
              ) : (
                <input
                  type="text"
                  value={editHeader.description}
                  onChange={e => setEditHeader({ ...editHeader, description: e.target.value })}
                  placeholder="e.g. Inflow from tech consulting client..."
                  className={`w-full p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                />
              )}
            </div>
          </div>
        </div>

        {/* ── D365 DOUBLE-ENTRY ACCOUNTING RULE GUIDANCE ── */}
        {!isPosted && (
          <div className={`flex items-start gap-3 p-4 rounded-xl border ${isDarkMode ? 'border-blue-500/20 bg-blue-500/5' : 'border-blue-200 bg-blue-50'}`}>
            <Info size={18} className="text-blue-500 shrink-0 mt-0.5" />
            <div className="text-xs text-blue-400 leading-relaxed">
              <strong className="text-blue-300">Double-Entry Accounting Rule:</strong>
              <span className="block mt-0.5 opacity-90">
                • <strong>Inflow of Revenue (e.g. ₦500,000 from tech):</strong> <strong>DR Bank Account</strong> (Asset increases via Debit) and <strong>CR Tech Revenue</strong> (Revenue increases via Credit).
              </span>
              <span className="block mt-0.5 opacity-90">
                • <strong>Paying an Expense (e.g. ₦100,000 fuel):</strong> <strong>DR Fuel Expense</strong> (Expense increases via Debit) and <strong>CR Bank Account</strong> (Asset decreases via Credit).
              </span>
              <span className="block mt-0.5 text-blue-300 font-semibold">
                Total Debit must equal Total Credit before posting to the ledger.
              </span>
            </div>
          </div>
        )}

        {/* ── JOURNAL LINES GRID ── */}
        <div className={`rounded-2xl border overflow-hidden ${theme.card}`}>
          <div className={`px-6 py-3.5 border-b flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-gray-200'}`}>
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-blue-500">Voucher Journal Lines</h3>
              <p className="text-[11px] text-slate-500">Each entry debits one account and credits another.</p>
            </div>
            <div className="text-[11px] font-mono opacity-60">
              {selectedVoucher?.lines?.length || 0} ROW{selectedVoucher?.lines?.length !== 1 ? "S" : ""}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className={`border-b ${theme.tableHeader}`}>
                  <th className="px-4 py-3 text-left font-mono uppercase w-10">#</th>
                  <th className="px-4 py-3 text-left font-mono uppercase">Account Code</th>
                  <th className="px-4 py-3 text-left uppercase">Account Name</th>
                  <th className="px-4 py-3 text-left uppercase">Category</th>
                  <th className="px-4 py-3 text-left uppercase">Normal Balance Side</th>
                  <th className="px-4 py-3 text-right font-mono uppercase">Debit (₦)</th>
                  <th className="px-4 py-3 text-right font-mono uppercase">Credit (₦)</th>
                  <th className="px-4 py-3 text-left uppercase">Line Memo</th>
                  {!isPosted && <th className="px-4 py-3 text-center w-12">Action</th>}
                </tr>
              </thead>
              <tbody>
                {selectedVoucher?.lines?.length === 0 ? (
                  <tr>
                    <td colSpan={isPosted ? 8 : 9} className="p-8 text-center text-slate-500 italic">
                      No lines entered yet. Use the entry row below to add balanced debit and credit entries.
                    </td>
                  </tr>
                ) : (
                  selectedVoucher?.lines?.map((line, idx) => {
                    const ns = normalSide(line.category);
                    return (
                      <tr key={idx} className={`border-b transition-colors ${theme.tableRow}`}>
                        <td className="px-4 py-3 text-slate-500 font-mono">{idx + 1}</td>
                        <td className="px-4 py-3 font-mono text-blue-400 font-bold">{line.accountCode}</td>
                        <td className="px-4 py-3 font-medium">{line.accountName}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            line.category === 'Asset' ? 'bg-blue-500/10 text-blue-400' :
                            line.category === 'Revenue' ? 'bg-emerald-500/10 text-emerald-400' :
                            line.category === 'Expense' ? 'bg-rose-500/10 text-rose-400' :
                            'bg-slate-800 text-slate-300'
                          }`}>
                            {line.category}
                          </span>
                        </td>
                        <td className={`px-4 py-3 text-[10px] font-bold ${ns.color}`}>
                          <span className="font-mono mr-1.5 px-1 py-0.5 rounded bg-slate-800 text-slate-300 text-[9px]">
                            {ns.badge}
                          </span>
                          {ns.label}
                        </td>
                        <td className="px-4 py-3 font-mono text-right text-emerald-400 font-bold">
                          {line.debit > 0 ? `₦${Number(line.debit).toLocaleString()}` : "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-right text-amber-400 font-bold">
                          {line.credit > 0 ? `₦${Number(line.credit).toLocaleString()}` : "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-400 max-w-[200px] truncate">{line.description}</td>
                        {!isPosted && (
                          <td className="px-4 py-3 text-center">
                            <button
                              onClick={() => handleRemoveLine(idx)}
                              className="text-slate-500 hover:text-red-400 transition-colors p-1"
                              title="Remove row"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ── ADD LINE INLINE FORM (Draft only) ── */}
          {!isPosted && (
            <div className={`p-5 border-t ${isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-gray-100 bg-gray-50/80'}`}>
              <div className="flex justify-between items-center mb-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">
                  + Add Journal Line Row
                </p>
                {selectedAccount && (
                  <p className={`text-[11px] font-bold ${normalSide(selectedAccount.category).color}`}>
                    Selected: {selectedAccount.accountName} ({selectedAccount.category}) → {normalSide(selectedAccount.category).label}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
                {/* Account selector grouped */}
                <div className="md:col-span-2">
                  <label className="text-[10px] opacity-60 font-bold uppercase tracking-wider block mb-1">
                    Select Account
                  </label>
                  <select
                    value={newLine.accountId}
                    onChange={e => setNewLine({ ...newLine, accountId: e.target.value })}
                    className={`w-full p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                  >
                    <option value="">Select Account...</option>
                    {Object.entries(accountGroups).map(([cat, accs]) =>
                      accs.length > 0 ? (
                        <optgroup key={cat} label={`── ${cat.toUpperCase()} ──`}>
                          {accs.map(acc => (
                            <option key={acc._id} value={acc._id}>
                              {acc.accountCode} · {acc.accountName}
                            </option>
                          ))}
                        </optgroup>
                      ) : null
                    )}
                  </select>
                </div>

                {/* Debit */}
                <div>
                  <label className="text-[10px] opacity-60 font-bold uppercase tracking-wider block mb-1">
                    Debit (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={newLine.debit}
                    onChange={e => setNewLine({ ...newLine, debit: e.target.value, credit: "" })}
                    className={`w-full p-2.5 rounded-xl text-xs font-mono font-bold border outline-none ${theme.input}`}
                  />
                </div>

                {/* Credit */}
                <div>
                  <label className="text-[10px] opacity-60 font-bold uppercase tracking-wider block mb-1">
                    Credit (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={newLine.credit}
                    onChange={e => setNewLine({ ...newLine, credit: e.target.value, debit: "" })}
                    className={`w-full p-2.5 rounded-xl text-xs font-mono font-bold border outline-none ${theme.input}`}
                  />
                </div>

                {/* Memo */}
                <div>
                  <label className="text-[10px] opacity-60 font-bold uppercase tracking-wider block mb-1">
                    Line Memo (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Line description..."
                    value={newLine.memo}
                    onChange={e => setNewLine({ ...newLine, memo: e.target.value })}
                    className={`w-full p-2.5 rounded-xl text-xs border outline-none ${theme.input}`}
                  />
                </div>

                {/* Add button */}
                <div>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    disabled={!newLine.accountId}
                    className="w-full px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-md shadow-blue-600/20"
                  >
                    + Add Row
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── BALANCE FOOTER / SEAL ── */}
          <div className={`px-6 py-4 border-t flex items-center justify-between flex-wrap gap-4 ${isDarkMode ? 'border-slate-800 bg-slate-900/80' : 'border-gray-200 bg-gray-50'}`}>
            <div className="flex items-center gap-6 text-xs font-mono font-bold flex-wrap">
              <span>
                Total Debit: <span className="text-emerald-400">₦{totalDebit.toLocaleString()}</span>
              </span>
              <span>
                Total Credit: <span className="text-amber-400">₦{totalCredit.toLocaleString()}</span>
              </span>
              <span className={difference > 0 ? "text-rose-400" : "text-slate-500"}>
                Difference: ₦{difference.toLocaleString()}
              </span>
            </div>
            <div>
              {isBalanced ? (
                <span className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-black tracking-wider uppercase">
                  <CheckCircle2 size={16} /> BALANCED (Difference: ₦0.00)
                </span>
              ) : totalDebit === 0 && totalCredit === 0 ? (
                <span className="px-4 py-2 rounded-xl bg-slate-500/10 border border-slate-500/20 text-slate-400 text-xs font-bold uppercase tracking-wider">
                  NO LINES ENTERED
                </span>
              ) : (
                <span className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-black tracking-wider uppercase">
                  <AlertCircle size={16} /> OUT OF BALANCE (Diff: ₦{difference.toLocaleString()})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── POSTED SEAL BANNER ── */}
        {isPosted && (
          <div className="flex items-center gap-3 p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
            <Lock size={18} />
            <div>
              <p className="font-black uppercase tracking-wider text-emerald-300">Immutable Ledger Voucher (D365 Compliant)</p>
              <p className="font-normal text-emerald-400/80 mt-0.5">
                This voucher is sealed and posted to the General Ledger. Balances for all related accounts have been updated. Under double-entry accounting standards, posted records cannot be deleted or altered directly. To reverse or adjust this entry, create an offsetting journal voucher.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default GeneralJournal;
