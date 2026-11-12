import React, { useState, useEffect } from "react";
import API from "../api/axios";
import {
  Plus,
  Save,
  CheckCircle2,
  Play,
  Trash2,
  ChevronLeft,
  X,
  AlertCircle,
  FileText,
  Lock,
  Layers,
  RefreshCw,
} from "lucide-react";

const GeneralJournal = ({ setActiveTab, isDarkMode = true }) => {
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

  const [batches, setBatches] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isNewVoucherModalOpen, setIsNewVoucherModalOpen] = useState(false);
  const [postingLoading, setPostingLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  // New voucher form state
  const [newVoucherForm, setNewVoucherForm] = useState({
    journalType: "GEN",
    description: "",
  });

  // New line input state
  const [newLine, setNewLine] = useState({
    accountId: "",
    description: "",
    debit: "",
    credit: "",
  });

  const fetchBatches = async () => {
    setLoading(true);
    try {
      const [journalRes, accountsRes] = await Promise.all([
        API.get("/journal"),
        API.get("/reports/accounts"),
      ]);
      setBatches(journalRes.data);
      setAccounts(accountsRes.data);
    } catch (err) {
      console.error("Failed to load journal vouchers:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    try {
      const { data } = await API.post("/journal", {
        journalType: newVoucherForm.journalType,
        description: newVoucherForm.description || journalRegistry[newVoucherForm.journalType],
        lines: [],
      });
      setBatches([data, ...batches]);
      setIsNewVoucherModalOpen(false);
      setNewVoucherForm({ journalType: "GEN", description: "" });
      openVoucherLines(data);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to create voucher.");
    }
  };

  const openVoucherLines = (voucher) => {
    setSelectedVoucher(voucher);
    setIsModalOpen(true);
    setActionMessage("");
  };

  const handleAddLine = async () => {
    if (!selectedVoucher || !newLine.accountId) return;

    const acc = accounts.find((a) => a._id === newLine.accountId);
    if (!acc) return;

    const debit = parseFloat(newLine.debit) || 0;
    const credit = parseFloat(newLine.credit) || 0;

    if (debit <= 0 && credit <= 0) {
      alert("Please enter either a Debit or Credit amount.");
      return;
    }

    const updatedLines = [
      ...selectedVoucher.lines,
      {
        accountId: acc._id,
        accountCode: acc.accountCode,
        accountName: acc.accountName,
        category: acc.category,
        description: newLine.description || selectedVoucher.description,
        debit,
        credit,
      },
    ];

    try {
      const { data } = await API.put(`/journal/${selectedVoucher._id}`, {
        lines: updatedLines,
      });
      setSelectedVoucher(data);
      setBatches(batches.map((b) => (b._id === data._id ? data : b)));
      setNewLine({ accountId: "", description: "", debit: "", credit: "" });
    } catch (err) {
      alert(err.response?.data?.message || "Failed to add line.");
    }
  };

  const handleRemoveLine = async (index) => {
    if (!selectedVoucher || selectedVoucher.status === "Posted") return;
    const updatedLines = selectedVoucher.lines.filter((_, i) => i !== index);

    try {
      const { data } = await API.put(`/journal/${selectedVoucher._id}`, {
        lines: updatedLines,
      });
      setSelectedVoucher(data);
      setBatches(batches.map((b) => (b._id === data._id ? data : b)));
    } catch (err) {
      alert(err.response?.data?.message || "Failed to remove line.");
    }
  };

  const handlePostVoucher = async () => {
    if (!selectedVoucher) return;
    setPostingLoading(true);
    setActionMessage("");
    try {
      const { data } = await API.post(`/journal/${selectedVoucher._id}/post`);
      setSelectedVoucher(data.entry);
      setBatches(batches.map((b) => (b._id === data.entry._id ? data.entry : b)));
      setActionMessage("✅ Voucher successfully posted to General Ledger!");
    } catch (err) {
      setActionMessage(`❌ ${err.response?.data?.message || "Posting failed."}`);
    } finally {
      setPostingLoading(false);
    }
  };

  const handleDeleteVoucher = async (voucherId) => {
    if (!confirm("Are you sure you want to delete this draft voucher?")) return;
    try {
      await API.delete(`/journal/${voucherId}`);
      setBatches(batches.filter((b) => b._id !== voucherId));
      if (selectedVoucher?._id === voucherId) {
        setIsModalOpen(false);
        setSelectedVoucher(null);
      }
    } catch (err) {
      alert(err.response?.data?.message || "Could not delete voucher.");
    }
  };

  const totalDebit = selectedVoucher
    ? selectedVoucher.lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0)
    : 0;
  const totalCredit = selectedVoucher
    ? selectedVoucher.lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0)
    : 0;
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  const theme = {
    bg: isDarkMode ? "bg-slate-950 text-slate-200" : "bg-white text-slate-900",
    toolbar: isDarkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-gray-200 text-slate-800",
    tableHeader: isDarkMode ? "bg-slate-900 text-slate-400 border-slate-800" : "bg-gray-100 text-gray-600 border-gray-300",
    tableRow: isDarkMode ? "border-slate-800/80 hover:bg-slate-900/60" : "border-gray-200 hover:bg-blue-50/60",
    card: isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-gray-200",
    input: isDarkMode ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-gray-300 text-slate-900",
  };

  return (
    <div className={`flex flex-col h-full ${theme.bg}`}>
      {/* COMMAND BAR */}
      <div className={`flex items-center justify-between px-4 py-2 border-b ${theme.toolbar} sticky top-0 z-20`}>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("Overview")}
            className="p-1.5 hover:bg-blue-500/10 rounded-lg text-slate-400 hover:text-blue-500 transition-colors"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="font-bold text-xs uppercase tracking-wider text-blue-500 mr-4">General Journal</span>

          <button
            onClick={() => setIsNewVoucherModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-all shadow-sm"
          >
            <Plus size={14} /> New Voucher
          </button>

          <button
            onClick={fetchBatches}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-700/60 hover:bg-slate-800 text-slate-300"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>

        <div className="text-[11px] font-mono opacity-60">
          REGISTER COUNT: {batches.length} BATCHES
        </div>
      </div>

      {/* PAGE CONTENT */}
      <div className="p-6">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-lg font-black tracking-tight">Journal Register (Dynamics 365 Standard)</h2>
            <p className="text-xs text-slate-500">
              Double-entry vouchers for cash adjustments, bank movements, expense postings, and revenue recognition.
            </p>
          </div>
        </div>

        {/* BATCH GRID */}
        <div className={`border rounded-2xl overflow-hidden ${theme.card}`}>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className={`border-b ${theme.tableHeader}`}>
                <th className="px-3 py-2 text-left font-mono font-bold uppercase">Voucher Number</th>
                <th className="px-3 py-2 text-left font-bold uppercase">Type</th>
                <th className="px-3 py-2 text-left font-bold uppercase">Description</th>
                <th className="px-3 py-2 text-center font-bold uppercase">Status</th>
                <th className="px-3 py-2 text-right font-bold uppercase">Total Amount (₦)</th>
                <th className="px-3 py-2 text-left font-bold uppercase">Date</th>
                <th className="px-3 py-2 text-center font-bold uppercase">Action</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    No journal vouchers found. Click "+ New Voucher" to create your first balanced transaction.
                  </td>
                </tr>
              ) : (
                batches.map((batch) => (
                  <tr
                    key={batch._id}
                    onClick={() => openVoucherLines(batch)}
                    className={`border-b cursor-pointer transition-colors ${theme.tableRow}`}
                  >
                    <td className="px-3 py-2.5 font-mono text-blue-500 font-bold hover:underline">
                      {batch.voucherNumber}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-400">
                        {batch.journalType}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-medium">{batch.description}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          batch.status === "Posted"
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                            : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                        }`}
                      >
                        {batch.status === "Posted" ? "● Posted" : "○ Draft"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">
                      ₦{(batch.totalDebit || 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-slate-400">
                      {new Date(batch.entryDate || batch.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                      {batch.status !== "Posted" ? (
                        <button
                          onClick={() => handleDeleteVoucher(batch._id)}
                          className="p-1 hover:text-red-400 text-slate-500 transition-colors"
                          title="Delete draft"
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : (
                        <span title="Locked" className="text-slate-600">
                          <Lock size={12} className="inline" />
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: NEW VOUCHER CREATION DIALOG */}
      {isNewVoucherModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl ${theme.card}`}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-black uppercase tracking-wider">Initialize Journal Voucher</h3>
              <button
                onClick={() => setIsNewVoucherModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateVoucher} className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider opacity-60">Journal Type</label>
                <select
                  value={newVoucherForm.journalType}
                  onChange={(e) => setNewVoucherForm({ ...newVoucherForm, journalType: e.target.value })}
                  className={`w-full mt-1.5 p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                >
                  {Object.entries(journalRegistry).map(([code, name]) => (
                    <option key={code} value={code}>
                      {code} - {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider opacity-60">Voucher Description</label>
                <input
                  type="text"
                  placeholder="e.g. Monthly Grocery Payment / Retainer Fee"
                  value={newVoucherForm.description}
                  onChange={(e) => setNewVoucherForm({ ...newVoucherForm, description: e.target.value })}
                  className={`w-full mt-1.5 p-2.5 rounded-xl text-xs font-bold border outline-none ${theme.input}`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewVoucherModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/20"
                >
                  Create & Enter Lines
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: VOUCHER LINES EDITOR & POSTING DRAWER */}
      {isModalOpen && selectedVoucher && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-4xl p-6 rounded-2xl border shadow-2xl flex flex-col max-h-[90vh] ${theme.card}`}>
            
            {/* Modal Header */}
            <div className="flex justify-between items-start pb-4 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-base font-bold text-blue-500">
                    {selectedVoucher.voucherNumber}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-400">
                    {selectedVoucher.journalType}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      selectedVoucher.status === "Posted"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                        : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                    }`}
                  >
                    {selectedVoucher.status}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{selectedVoucher.description}</p>
              </div>

              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">
                <X size={20} />
              </button>
            </div>

            {/* Balancer Alert Ribbon */}
            <div className="py-3 flex items-center justify-between text-xs font-mono font-bold border-b border-slate-800/60">
              <div className="flex items-center gap-4">
                <span>
                  Total Debit: <span className="text-emerald-400">₦{totalDebit.toLocaleString()}</span>
                </span>
                <span>
                  Total Credit: <span className="text-emerald-400">₦{totalCredit.toLocaleString()}</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {isBalanced ? (
                  <span className="px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> BALANCED (Difference: ₦0.00)
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded bg-rose-500/10 text-rose-400 flex items-center gap-1.5">
                    <AlertCircle size={14} /> OUT OF BALANCE (Diff: ₦{Math.abs(totalDebit - totalCredit).toLocaleString()})
                  </span>
                )}
              </div>
            </div>

            {/* Lines Table */}
            <div className="flex-1 overflow-y-auto py-4">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${theme.tableHeader}`}>
                    <th className="p-2 font-mono uppercase">Code</th>
                    <th className="p-2 uppercase">Account Name</th>
                    <th className="p-2 uppercase">Category</th>
                    <th className="p-2 uppercase">Line Memo</th>
                    <th className="p-2 font-mono text-right uppercase">Debit (₦)</th>
                    <th className="p-2 font-mono text-right uppercase">Credit (₦)</th>
                    {selectedVoucher.status !== "Posted" && <th className="p-2 text-center"></th>}
                  </tr>
                </thead>
                <tbody>
                  {selectedVoucher.lines.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-500 italic">
                        No lines entered. Add balanced debit & credit rows below to post.
                      </td>
                    </tr>
                  ) : (
                    selectedVoucher.lines.map((line, idx) => (
                      <tr key={idx} className={`border-b ${theme.tableRow}`}>
                        <td className="p-2 font-mono text-blue-400 font-bold">{line.accountCode}</td>
                        <td className="p-2 font-medium">{line.accountName}</td>
                        <td className="p-2">
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300">
                            {line.category}
                          </span>
                        </td>
                        <td className="p-2 text-slate-400">{line.description}</td>
                        <td className="p-2 font-mono text-right text-emerald-400 font-semibold">
                          {line.debit > 0 ? `₦${line.debit.toLocaleString()}` : "-"}
                        </td>
                        <td className="p-2 font-mono text-right text-emerald-400 font-semibold">
                          {line.credit > 0 ? `₦${line.credit.toLocaleString()}` : "-"}
                        </td>
                        {selectedVoucher.status !== "Posted" && (
                          <td className="p-2 text-center">
                            <button
                              onClick={() => handleRemoveLine(idx)}
                              className="text-slate-500 hover:text-red-400"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Add New Line Form (Only when Draft) */}
              {selectedVoucher.status !== "Posted" && (
                <div className="mt-4 p-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 space-y-3">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-500">
                    Add Journal Line
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    {/* Account Selector */}
                    <select
                      value={newLine.accountId}
                      onChange={(e) => setNewLine({ ...newLine, accountId: e.target.value })}
                      className={`p-2 rounded-lg text-xs font-bold border outline-none ${theme.input}`}
                    >
                      <option value="">Select Account...</option>
                      {accounts.map((acc) => (
                        <option key={acc._id} value={acc._id}>
                          {acc.accountCode} - {acc.accountName} ({acc.category})
                        </option>
                      ))}
                    </select>

                    {/* Memo */}
                    <input
                      type="text"
                      placeholder="Line Memo (Optional)"
                      value={newLine.description}
                      onChange={(e) => setNewLine({ ...newLine, description: e.target.value })}
                      className={`p-2 rounded-lg text-xs border outline-none ${theme.input}`}
                    />

                    {/* Debit Amount */}
                    <input
                      type="number"
                      placeholder="Debit Amount (₦)"
                      value={newLine.debit}
                      onChange={(e) => setNewLine({ ...newLine, debit: e.target.value, credit: "" })}
                      className={`p-2 rounded-lg text-xs font-mono font-bold border outline-none ${theme.input}`}
                    />

                    {/* Credit Amount */}
                    <input
                      type="number"
                      placeholder="Credit Amount (₦)"
                      value={newLine.credit}
                      onChange={(e) => setNewLine({ ...newLine, credit: e.target.value, debit: "" })}
                      className={`p-2 rounded-lg text-xs font-mono font-bold border outline-none ${theme.input}`}
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddLine}
                      disabled={!newLine.accountId}
                      className="px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider bg-slate-800 hover:bg-slate-700 text-white transition-all disabled:opacity-40"
                    >
                      + Add Row
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Action Feedback Message */}
            {actionMessage && (
              <div className="p-3 mb-2 rounded-xl text-xs font-medium bg-blue-500/10 border border-blue-500/20 text-blue-300">
                {actionMessage}
              </div>
            )}

            {/* Footer Commands */}
            <div className="pt-4 border-t border-slate-800 flex justify-between items-center">
              <span className="text-[11px] text-slate-500">
                {selectedVoucher.status === "Posted"
                  ? "🔒 Posted records cannot be edited or reversed directly."
                  : "Double-entry validation required before ledger posting."}
              </span>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Close
                </button>

                {selectedVoucher.status !== "Posted" && (
                  <button
                    onClick={handlePostVoucher}
                    disabled={!isBalanced || postingLoading}
                    className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-xl text-xs font-black tracking-wider uppercase transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Play size={14} /> {postingLoading ? "Posting..." : "Post to Ledger"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GeneralJournal;
