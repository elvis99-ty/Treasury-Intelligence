import React, { useState, useEffect } from "react";
import API from "../api/axios";
import * as XLSX from "xlsx";
import {
  Save,
  Plus,
  Trash2,
  ArrowLeft,
  RefreshCw,
  FileSpreadsheet,
  Check,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  Lock,
  Search,
  Filter,
  Layers,
  HelpCircle,
  BookOpen,
} from "lucide-react";

// D365 Journal Names Registry
const journalNames = [
  { code: "SAL", name: "Salary & Payroll Journal" },
  { code: "CPV", name: "Cheque Payment Voucher" },
  { code: "PCV", name: "Petty Cash Voucher" },
  { code: "EXPCLM", name: "Expense Claim Journal" },
  { code: "CALB", name: "Cash & Liquidity Bank Movement" },
  { code: "SNFT", name: "Software / Service Invoice" },
  { code: "PP03", name: "Prepayment Spread Journal" },
  { code: "DSSP", name: "Direct Settlement Journal" },
  { code: "JBR", name: "Journal Bank Reconciliation" },
  { code: "BKR", name: "Bank Reconciliation Journal" },
  { code: "ACRJ", name: "Accrual Journal" },
  { code: "TXJ", name: "Tax & VAT Adjustment" },
  { code: "GEN", name: "General Ledger Journal" },
];

const normalSide = (category) => {
  if (category === "Asset" || category === "Expense") {
    return { label: "Dr increases balance", badge: "DR", color: "text-blue-500" };
  }
  return { label: "Cr increases balance", badge: "CR", color: "text-amber-500" };
};

const GeneralJournal = ({ setActiveTab, isDarkMode = true }) => {
  // Navigation / View: 'list' (General journals table) | 'lines' (Voucher lines table)
  const [view, setView] = useState("list");
  const [batches, setBatches] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Selected row in General journals list
  const [selectedBatchId, setSelectedBatchId] = useState(null);

  // Filter state
  const [filterShow, setFilterShow] = useState("Not posted"); // 'Not posted' | 'Posted' | 'All'
  const [filterUserOnly, setFilterUserOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTabSub, setActiveTabSub] = useState("List"); // 'List' | 'General' | 'Setup' | 'Blocking' | 'History'

  // Inline creation row state
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newBatch, setNewBatch] = useState({
    name: "CPV",
    description: "",
  });

  // Action status / banner
  const [banner, setBanner] = useState({ type: "", text: "" });
  const [actionLoading, setActionLoading] = useState(false);

  // Lines view: selected line in voucher lines
  const [selectedLineIndex, setSelectedLineIndex] = useState(0);
  const [newLineForm, setNewLineForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    accountType: "Ledger",
    accountId: "",
    description: "",
    debit: "",
    credit: "",
    offsetAccountType: "Bank",
  });

  // ── 1. FETCH DATA ──────────────────────────────────────────────────────────
  const fetchData = async () => {
    setLoading(true);
    try {
      const [journalRes, accountsRes] = await Promise.all([
        API.get("/journal"),
        API.get("/reports/accounts"),
      ]);
      setBatches(journalRes.data);
      setAccounts(accountsRes.data);

      if (journalRes.data.length > 0 && !selectedBatchId) {
        setSelectedBatchId(journalRes.data[0]._id);
      }
    } catch (err) {
      console.error("Failed to load Dynamics 365 ledger data:", err);
      showBanner("error", "Failed to synchronize with Dynamics 365 ledger nodes.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner({ type: "", text: "" }), 6000);
  };

  const selectedBatch = batches.find((b) => b._id === selectedBatchId) || batches[0] || null;

  // ── 2. FILTERED BATCHES ───────────────────────────────────────────────────
  const filteredBatches = batches.filter((b) => {
    // Show filter
    if (filterShow === "Not posted" && b.status === "Posted") return false;
    if (filterShow === "Posted" && b.status !== "Posted") return false;
    // Search query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchNumber = (b.batchId || b.voucherNumber || "").toLowerCase().includes(q);
      const matchDesc = (b.description || "").toLowerCase().includes(q);
      const matchName = (b.journalType || "").toLowerCase().includes(q);
      if (!matchNumber && !matchDesc && !matchName) return false;
    }
    return true;
  });

  // ── 3. ACTIONS: NEW BATCH ─────────────────────────────────────────────────
  const handleCreateBatch = async () => {
    if (!newBatch.description.trim()) {
      showBanner("error", "Please provide a description for the new journal batch.");
      return;
    }
    setActionLoading(true);
    try {
      const { data } = await API.post("/journal", {
        name: newBatch.name,
        journalType: newBatch.name,
        description: newBatch.description,
        lines: [],
      });
      setBatches([data, ...batches]);
      setSelectedBatchId(data._id);
      setIsCreatingNew(false);
      setNewBatch({ name: "CPV", description: "" });
      showBanner("success", `Journal batch ${data.batchId || data.voucherNumber} created.`);
      // Immediately open lines just like D365
      setView("lines");
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to create journal batch.");
    } finally {
      setActionLoading(false);
    }
  };

  // ── 4. ACTIONS: DELETE BATCH ──────────────────────────────────────────────
  const handleDeleteBatch = async () => {
    if (!selectedBatch) return;
    if (selectedBatch.status === "Posted") {
      showBanner("error", "Posted journal batches cannot be deleted under Dynamics 365 audit rules.");
      return;
    }
    if (!confirm(`Delete journal batch ${selectedBatch.batchId || selectedBatch.voucherNumber}?`)) return;

    try {
      await API.delete(`/journal/${selectedBatch._id}`);
      const remaining = batches.filter((b) => b._id !== selectedBatch._id);
      setBatches(remaining);
      setSelectedBatchId(remaining.length > 0 ? remaining[0]._id : null);
      showBanner("success", "Journal batch deleted.");
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to delete journal batch.");
    }
  };

  // ── 5. ACTIONS: ADD LINE TO VOUCHER ───────────────────────────────────────
  const handleAddLine = async () => {
    if (!selectedBatch || !newLineForm.accountId) {
      showBanner("error", "Please select an account for the voucher line.");
      return;
    }

    const acc = accounts.find((a) => a._id === newLineForm.accountId);
    if (!acc) return;

    const debit = parseFloat(newLineForm.debit) || 0;
    const credit = parseFloat(newLineForm.credit) || 0;

    if (debit <= 0 && credit <= 0) {
      showBanner("error", "Please specify a Debit or Credit amount.");
      return;
    }

    const nextVoucherSeq = `${selectedBatch.voucherNumber || "VCH"}-${(selectedBatch.lines.length + 1)
      .toString()
      .padStart(2, "0")}`;

    const newLineObj = {
      account: acc._id,
      accountCode: acc.accountCode,
      accountName: acc.accountName,
      category: acc.category,
      description: newLineForm.description || selectedBatch.description,
      debit,
      credit,
      voucherLineNumber: nextVoucherSeq,
      date: newLineForm.date,
    };

    const updatedLines = [...(selectedBatch.lines || []), newLineObj];

    setActionLoading(true);
    try {
      const { data } = await API.put(`/journal/${selectedBatch._id}`, {
        lines: updatedLines,
      });
      setBatches(batches.map((b) => (b._id === data._id ? data : b)));
      setNewLineForm({
        date: new Date().toISOString().slice(0, 10),
        accountType: "Ledger",
        accountId: "",
        description: "",
        debit: "",
        credit: "",
        offsetAccountType: "Bank",
      });
      showBanner("success", "Journal line added.");
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to append voucher line.");
    } finally {
      setActionLoading(false);
    }
  };

  // ── 6. ACTIONS: REMOVE LINE ───────────────────────────────────────────────
  const handleRemoveLine = async (index) => {
    if (!selectedBatch || selectedBatch.status === "Posted") return;
    const updatedLines = selectedBatch.lines.filter((_, idx) => idx !== index);

    setActionLoading(true);
    try {
      const { data } = await API.put(`/journal/${selectedBatch._id}`, {
        lines: updatedLines,
      });
      setBatches(batches.map((b) => (b._id === data._id ? data : b)));
      showBanner("success", "Line removed.");
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to remove line.");
    } finally {
      setActionLoading(false);
    }
  };

  // ── 7. ACTIONS: VALIDATE ──────────────────────────────────────────────────
  const handleValidate = () => {
    if (!selectedBatch) return;
    const totalDebit = (selectedBatch.lines || []).reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const totalCredit = (selectedBatch.lines || []).reduce((s, l) => s + (Number(l.credit) || 0), 0);
    const diff = Math.abs(totalDebit - totalCredit);

    if (selectedBatch.lines.length < 2) {
      showBanner("error", "Validation failed: Double-entry requires at least two lines (Debit and Credit).");
      return;
    }

    if (diff < 0.01 && totalDebit > 0) {
      showBanner(
        "success",
        `✅ Validation successful: Total Debit (₦${totalDebit.toLocaleString()}) equals Total Credit. Journal is balanced.`
      );
    } else {
      showBanner(
        "error",
        `❌ Validation error: Journal out of balance by ₦${diff.toLocaleString()}. Debit: ₦${totalDebit.toLocaleString()} | Credit: ₦${totalCredit.toLocaleString()}`
      );
    }
  };

  // ── 8. ACTIONS: POST TO LEDGER ────────────────────────────────────────────
  const handlePost = async () => {
    if (!selectedBatch) return;
    setActionLoading(true);
    try {
      const { data } = await API.post(`/journal/${selectedBatch._id}/post`);
      setBatches(batches.map((b) => (b._id === data.entry._id ? data.entry : b)));
      showBanner("success", `✅ Voucher ${data.entry.voucherNumber} successfully posted to General Ledger.`);
    } catch (err) {
      showBanner("error", `❌ ${err.response?.data?.message || "Posting failed."}`);
    } finally {
      setActionLoading(false);
    }
  };

  // ── 9. EXCEL EXPORT (True native .xlsx via SheetJS) ───────────────────────
  const exportLinesToExcel = () => {
    if (!selectedBatch) return;

    const sheetRows = [
      ["Microsoft Dynamics 365 Finance and Operations - Journal Voucher Lines"],
      [`Journal Batch Number: ${selectedBatch.batchId || selectedBatch.voucherNumber}`],
      [`Name: ${selectedBatch.journalType || "GEN"} - Description: ${selectedBatch.description}`],
      [`Status: ${selectedBatch.status} | Exported: ${new Date().toLocaleDateString("en-NG")}`],
      [],
      ["Date", "Voucher", "Account Type", "Account", "Account Name", "Category", "Description", "Debit (NGN)", "Credit (NGN)", "Currency"],
    ];

    (selectedBatch.lines || []).forEach((line, idx) => {
      sheetRows.push([
        new Date(selectedBatch.entryDate).toLocaleDateString("en-NG"),
        `${selectedBatch.voucherNumber || "VCH"}-${(idx + 1).toString().padStart(2, "0")}`,
        "Ledger",
        line.accountCode,
        line.accountName,
        line.category,
        line.description || selectedBatch.description,
        Number(line.debit) || 0,
        Number(line.credit) || 0,
        "NGN",
      ]);
    });

    const totalDebit = (selectedBatch.lines || []).reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const totalCredit = (selectedBatch.lines || []).reduce((s, l) => s + (Number(l.credit) || 0), 0);

    sheetRows.push([]);
    sheetRows.push(["TOTALS", "", "", "", "", "", "", totalDebit, totalCredit, "NGN"]);

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Journal Lines");
    XLSX.writeFile(wb, `${selectedBatch.batchId || selectedBatch.voucherNumber}_Lines.xlsx`);
  };

  const exportBatchesToExcel = () => {
    const sheetRows = [
      ["Microsoft Dynamics 365 Finance and Operations - General Journals Register"],
      [`Exported: ${new Date().toLocaleDateString("en-NG")}`],
      [],
      [
        "Journal Batch Number",
        "Name",
        "Description",
        "Posted",
        "Posted On",
        "Log",
        "In Use",
        "In Use By",
        "Reversing Entry",
        "Reversing Date",
        "Modified By",
        "Total Debit (NGN)",
      ],
    ];

    filteredBatches.forEach((b) => {
      sheetRows.push([
        b.batchId || b.voucherNumber,
        b.journalType,
        b.description,
        b.status === "Posted" ? "Yes" : "No",
        b.postedAt ? new Date(b.postedAt).toLocaleDateString("en-NG") : "",
        b.log ? "Yes" : "No",
        b.inUse ? "Yes" : "No",
        b.inUseBy || "",
        b.reversingEntry ? "Yes" : "No",
        b.reversingDate ? new Date(b.reversingDate).toLocaleDateString("en-NG") : "",
        b.modifiedBy || "Admin",
        b.totalDebit || 0,
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "General Journals");
    XLSX.writeFile(wb, `General_Journals_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Group accounts for clean selection
  const accountsByCategory = {
    Asset: accounts.filter((a) => a.category === "Asset"),
    Liability: accounts.filter((a) => a.category === "Liability"),
    Equity: accounts.filter((a) => a.category === "Equity"),
    Revenue: accounts.filter((a) => a.category === "Revenue"),
    Expense: accounts.filter((a) => a.category === "Expense"),
  };

  // Dynamics 365 Theme Palettes
  const d365 = {
    headerBg: isDarkMode ? "bg-[#1f1f1f] border-[#2d2d2d] text-white" : "bg-[#0078d4] text-white",
    ribbonBg: isDarkMode ? "bg-[#252526] border-[#333333] text-slate-200" : "bg-[#f3f4f6] border-[#e5e7eb] text-slate-800",
    ribbonBtnHover: isDarkMode ? "hover:bg-[#333333]" : "hover:bg-white hover:shadow-sm",
    tabActive: isDarkMode ? "border-[#0078d4] text-[#0078d4] font-bold" : "border-[#0078d4] text-[#0078d4] font-bold",
    gridHeader: isDarkMode ? "bg-[#1e1e1e] border-[#2e2e2e] text-slate-400" : "bg-[#f8f9fa] border-[#e9ecef] text-slate-600",
    rowHover: isDarkMode ? "hover:bg-[#2a2d2e]" : "hover:bg-[#f1f5f9]",
    rowSelected: isDarkMode ? "bg-[#1e3a5f] border-l-4 border-l-[#0078d4]" : "bg-[#e8f0fe] border-l-4 border-l-[#0078d4]",
    border: isDarkMode ? "border-[#333333]" : "border-[#e0e0e0]",
    bg: isDarkMode ? "bg-[#181818] text-slate-200" : "bg-white text-slate-900",
    card: isDarkMode ? "bg-[#202020] border-[#333333]" : "bg-white border-[#e0e0e0]",
    input: isDarkMode ? "bg-[#282828] border-[#3a3a3a] text-white" : "bg-white border-[#d1d5db] text-slate-900",
  };

  // Balance calculation for current voucher
  const currentTotalDebit = (selectedBatch?.lines || []).reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const currentTotalCredit = (selectedBatch?.lines || []).reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const currentDiff = Math.abs(currentTotalDebit - currentTotalCredit);
  const isCurrentlyBalanced = currentDiff < 0.01 && currentTotalDebit > 0 && (selectedBatch?.lines || []).length >= 2;

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 1: GENERAL JOURNALS REGISTER (D365 LedgerJournalTable3)
  // ═══════════════════════════════════════════════════════════════════════════
  if (view === "list") {
    return (
      <div className={`flex flex-col min-h-screen ${d365.bg} font-sans select-none animate-in fade-in duration-200`}>

        {/* ── 1. D365 TOP BREADCRUMB HEADER ── */}
        <div className={`px-4 py-2 border-b flex items-center justify-between text-xs ${d365.headerBg}`}>
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 bg-[#107c41] rounded flex items-center justify-center font-black text-[10px] text-white shadow-sm">
              D
            </div>
            <span className="font-bold tracking-tight">Finance and Operations</span>
            <span className="opacity-40">|</span>
            <div className="flex items-center gap-1.5 opacity-90 text-[11px]">
              <span className="hover:underline cursor-pointer" onClick={() => setActiveTab("Overview")}>General ledger</span>
              <span>&gt;</span>
              <span>Journal entries</span>
              <span>&gt;</span>
              <span className="font-bold underline">General journals</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="px-2.5 py-0.5 rounded font-black text-[11px] bg-white/20 text-white tracking-widest">
              RS-E
            </span>
            <span className="text-[11px] opacity-80">Red Star Express</span>
          </div>
        </div>

        {/* ── 2. D365 ACTION PANE / RIBBON ── */}
        <div className={`px-3 py-1.5 border-b flex items-center justify-between gap-1 flex-wrap ${d365.ribbonBg}`}>
          <div className="flex items-center gap-1 flex-wrap">
            {/* Save */}
            <button
              onClick={() => showBanner("success", "Journal register changes saved.")}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
              title="Save (Ctrl+S)"
            >
              <Save size={13} className="text-blue-500" />
              <span>Save</span>
            </button>

            {/* + New (Alt+N) */}
            <button
              onClick={() => setIsCreatingNew(!isCreatingNew)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded font-bold transition-all ${d365.ribbonBtnHover}`}
              title="New (Alt+N)"
            >
              <Plus size={14} className="text-blue-600" />
              <span>New</span>
            </button>

            {/* Delete */}
            <button
              onClick={handleDeleteBatch}
              disabled={!selectedBatch || selectedBatch.status === "Posted"}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-all disabled:opacity-40 ${d365.ribbonBtnHover}`}
              title="Delete selected batch"
            >
              <Trash2 size={13} className="text-rose-500" />
              <span>Delete</span>
            </button>

            <div className={`w-px h-4 mx-1 ${isDarkMode ? "bg-slate-700" : "bg-slate-300"}`} />

            {/* LINES (The key D365 button to open voucher lines!) */}
            <button
              onClick={() => {
                if (selectedBatch) setView("lines");
                else showBanner("error", "Please select a journal batch first.");
              }}
              disabled={!selectedBatch}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-black rounded bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition-all disabled:opacity-40`}
              title="Open Voucher Lines"
            >
              <Layers size={13} />
              <span>Lines</span>
            </button>

            {/* Open lines in Excel */}
            <button
              onClick={exportBatchesToExcel}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded text-emerald-600 font-semibold transition-all ${d365.ribbonBtnHover}`}
              title="Export all journals to native Excel (.xlsx)"
            >
              <FileSpreadsheet size={14} className="text-emerald-500" />
              <span>Open in Excel</span>
            </button>

            <div className={`w-px h-4 mx-1 ${isDarkMode ? "bg-slate-700" : "bg-slate-300"}`} />

            {/* Validate */}
            <button
              onClick={handleValidate}
              disabled={!selectedBatch}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
            >
              <CheckCircle2 size={13} className="text-blue-400" />
              <span>Validate</span>
              <ChevronDown size={11} className="opacity-60" />
            </button>

            {/* Post */}
            <button
              onClick={handlePost}
              disabled={!selectedBatch || selectedBatch.status === "Posted" || !isCurrentlyBalanced}
              className={`flex items-center gap-1 px-3 py-1 text-xs font-bold rounded bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <span>Post</span>
              <ChevronDown size={11} className="opacity-80" />
            </button>

            {/* Inquiries */}
            <button
              onClick={() => setActiveTab("TrialBalance")}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
            >
              <span>Inquiries</span>
              <ChevronDown size={11} className="opacity-60" />
            </button>

            <button
              onClick={fetchData}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
              title="Refresh register"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {/* Quick search input on ribbon */}
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              placeholder="Filter..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`pl-7 pr-2 py-0.5 text-xs rounded border outline-none w-36 md:w-48 ${d365.input}`}
            />
          </div>
        </div>

        {/* ── 3. STATUS FEEDBACK BANNER ── */}
        {banner.text && (
          <div
            className={`px-4 py-2 text-xs font-medium border-b flex items-center justify-between ${
              banner.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : "bg-rose-500/10 border-rose-500/30 text-rose-400"
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner({ type: "", text: "" })} className="opacity-60 hover:opacity-100">
              ✕
            </button>
          </div>
        )}

        {/* ── 4. TITLE & DYNAMICS FILTER BAR ── */}
        <div className="px-6 pt-4 pb-2">
          <p className="text-[11px] opacity-60 uppercase tracking-widest font-bold">General journals</p>
          <div className="flex items-center justify-between flex-wrap gap-4 mt-0.5">
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              Standard view
              <ChevronDown size={16} className="opacity-60 cursor-pointer" />
            </h1>

            {/* Filter controls matching screenshot */}
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="opacity-70 font-medium">Show</span>
                <select
                  value={filterShow}
                  onChange={(e) => setFilterShow(e.target.value)}
                  className={`px-2.5 py-1 rounded text-xs font-bold border outline-none ${d365.input}`}
                >
                  <option value="Not posted">Not posted</option>
                  <option value="Posted">Posted</option>
                  <option value="All">All</option>
                </select>
              </div>

              <label className="flex items-center gap-1.5 cursor-pointer opacity-80 hover:opacity-100">
                <input
                  type="checkbox"
                  checked={filterUserOnly}
                  onChange={(e) => setFilterUserOnly(e.target.checked)}
                  className="rounded"
                />
                <span>Show user-created only</span>
              </label>
            </div>
          </div>

          {/* D365 Sub-Tabs matching screenshot */}
          <div className={`flex items-center gap-6 mt-3 border-b text-xs ${d365.border}`}>
            {["List", "General", "Setup", "Blocking", "Financial dimensions", "History"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTabSub(tab)}
                className={`pb-2 transition-all font-semibold ${
                  activeTabSub === tab
                    ? `${d365.tabActive} border-b-2`
                    : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* ── 5. INLINE NEW JOURNAL BATCH FORM (Alt+N) ── */}
        {isCreatingNew && (
          <div className={`mx-6 mb-3 p-4 rounded-xl border border-dashed border-blue-500/40 bg-blue-500/5 space-y-3`}>
            <div className="flex justify-between items-center">
              <p className="text-xs font-bold text-blue-500 uppercase tracking-wider">
                Create New Journal Batch (D365)
              </p>
              <button onClick={() => setIsCreatingNew(false)} className="text-xs text-slate-400 hover:text-white">
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                  Name (Journal Type)
                </label>
                <select
                  value={newBatch.name}
                  onChange={(e) => setNewBatch({ ...newBatch, name: e.target.value })}
                  className={`w-full p-2 rounded text-xs font-bold border outline-none ${d365.input}`}
                >
                  {journalNames.map((jn) => (
                    <option key={jn.code} value={jn.code}>
                      {jn.code} — {jn.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                  Description
                </label>
                <input
                  type="text"
                  placeholder="e.g. RSE May 2026 SAL SAPPHIRE / Tech Inflow..."
                  value={newBatch.description}
                  onChange={(e) => setNewBatch({ ...newBatch, description: e.target.value })}
                  className={`w-full p-2 rounded text-xs border outline-none ${d365.input}`}
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleCreateBatch}
                  disabled={actionLoading || !newBatch.description.trim()}
                  className="w-full py-2 px-4 rounded text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white transition-all shadow-sm disabled:opacity-40"
                >
                  {actionLoading ? "Creating..." : "Create & Open Lines →"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── 6. D365 GENERAL JOURNALS TABLE (EXACT SCREENSHOT COLUMNS) ── */}
        <div className="flex-1 px-6 pb-6 overflow-x-auto">
          <div className={`border rounded-lg overflow-hidden ${d365.border}`}>
            <table className="w-full border-collapse text-xs text-left">
              <thead>
                <tr className={`border-b text-[11px] font-semibold uppercase tracking-wider ${d365.gridHeader}`}>
                  <th className="w-8 px-3 py-2 text-center"></th>
                  <th className="px-3 py-2 font-mono">Journal batch number</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2 text-center">Posted</th>
                  <th className="px-3 py-2">Posted on</th>
                  <th className="px-3 py-2 text-center">Log</th>
                  <th className="px-3 py-2 text-center">In use</th>
                  <th className="px-3 py-2">In use by</th>
                  <th className="px-3 py-2 text-center">Reversing entry</th>
                  <th className="px-3 py-2">Reversing date</th>
                  <th className="px-3 py-2">Modified by</th>
                  <th className="px-3 py-2">Rejected by</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={13} className="p-8 text-center text-slate-500">
                      Loading Dynamics 365 journals...
                    </td>
                  </tr>
                ) : filteredBatches.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="p-10 text-center text-slate-500">
                      No journal batches found. Click &quot;+ New&quot; in the ribbon to create a journal.
                    </td>
                  </tr>
                ) : (
                  filteredBatches.map((b) => {
                    const isSelected = selectedBatch?._id === b._id;
                    const isPosted = b.status === "Posted";
                    const batchNum = b.batchId || b.voucherNumber;

                    return (
                      <tr
                        key={b._id}
                        onClick={() => setSelectedBatchId(b._id)}
                        onDoubleClick={() => {
                          setSelectedBatchId(b._id);
                          setView("lines");
                        }}
                        className={`border-b cursor-pointer transition-colors ${
                          isSelected ? d365.rowSelected : d365.rowHover
                        }`}
                      >
                        {/* Radio selection circle */}
                        <td className="px-3 py-2 text-center">
                          <div
                            className={`w-3.5 h-3.5 mx-auto rounded-full border flex items-center justify-center ${
                              isSelected ? "border-[#0078d4] bg-[#0078d4]" : "border-slate-400"
                            }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                        </td>

                        {/* Journal batch number (blue link like in D365) */}
                        <td className="px-3 py-2 font-mono font-bold text-blue-500 hover:underline">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBatchId(b._id);
                              setView("lines");
                            }}
                            className="text-left font-mono font-bold hover:underline"
                          >
                            {batchNum}
                          </button>
                        </td>

                        {/* Name (e.g. SAL, CPV, SNFT) */}
                        <td className="px-3 py-2 font-bold">{b.journalType || "GEN"}</td>

                        {/* Description */}
                        <td className="px-3 py-2 max-w-xs truncate">{b.description}</td>

                        {/* Posted checkbox */}
                        <td className="px-3 py-2 text-center">
                          <input type="checkbox" checked={isPosted} readOnly className="rounded pointer-events-none" />
                        </td>

                        {/* Posted on */}
                        <td className="px-3 py-2 text-slate-400">
                          {b.postedAt
                            ? new Date(b.postedAt).toLocaleDateString("en-NG", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : ""}
                        </td>

                        {/* Log */}
                        <td className="px-3 py-2 text-center">
                          <input type="checkbox" checked={Boolean(b.log)} readOnly className="rounded pointer-events-none" />
                        </td>

                        {/* In use */}
                        <td className="px-3 py-2 text-center">
                          <input type="checkbox" checked={Boolean(b.inUse)} readOnly className="rounded pointer-events-none" />
                        </td>

                        {/* In use by */}
                        <td className="px-3 py-2 text-slate-400">{b.inUseBy || ""}</td>

                        {/* Reversing entry */}
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(b.reversingEntry)}
                            readOnly
                            className="rounded pointer-events-none"
                          />
                        </td>

                        {/* Reversing date */}
                        <td className="px-3 py-2 text-slate-400">
                          {b.reversingDate ? new Date(b.reversingDate).toLocaleDateString("en-NG") : ""}
                        </td>

                        {/* Modified by */}
                        <td className="px-3 py-2 text-slate-400">{b.modifiedBy || "Admin"}</td>

                        {/* Rejected by */}
                        <td className="px-3 py-2 text-slate-400">{b.rejectedBy || ""}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── 7. FOOTER STATUS BAR ── */}
        <div className={`px-6 py-2 border-t flex justify-between items-center text-xs opacity-60 ${d365.border}`}>
          <span>{filteredBatches.length} journal batches displayed</span>
          <span>Double-click any row or click [Lines] in ribbon to open voucher lines</span>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 2: JOURNAL VOUCHER LINES (D365 LedgerJournalTransDaily)
  // ═══════════════════════════════════════════════════════════════════════════
  const isPosted = selectedBatch?.status === "Posted";
  const voucherLines = selectedBatch?.lines || [];

  return (
    <div className={`flex flex-col min-h-screen ${d365.bg} font-sans select-none animate-in fade-in duration-200`}>

      {/* ── 1. D365 TOP BREADCRUMB HEADER (WITH BATCH NUMBER) ── */}
      <div className={`px-4 py-2 border-b flex items-center justify-between text-xs ${d365.headerBg}`}>
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 bg-[#107c41] rounded flex items-center justify-center font-black text-[10px] text-white shadow-sm">
            D
          </div>
          <span className="font-bold tracking-tight">Finance and Operations</span>
          <span className="opacity-40">|</span>
          <div className="flex items-center gap-1.5 opacity-90 text-[11px]">
            <span className="hover:underline cursor-pointer" onClick={() => setActiveTab("Overview")}>General ledger</span>
            <span>&gt;</span>
            <span className="hover:underline cursor-pointer" onClick={() => setView("list")}>Journal entries</span>
            <span>&gt;</span>
            <span className="hover:underline cursor-pointer" onClick={() => setView("list")}>General journals</span>
            <span>&gt;</span>
            <span className="font-bold underline">{selectedBatch?.batchId || selectedBatch?.voucherNumber}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-2.5 py-0.5 rounded font-black text-[11px] bg-white/20 text-white tracking-widest">
            RS-E
          </span>
          <span className="text-[11px] opacity-80">Red Star Express</span>
        </div>
      </div>

      {/* ── 2. D365 ACTION PANE (VOUCHER LINES RIBBON) ── */}
      <div className={`px-3 py-1.5 border-b flex items-center justify-between gap-1 flex-wrap ${d365.ribbonBg}`}>
        <div className="flex items-center gap-1 flex-wrap">
          {/* Back to General journals */}
          <button
            onClick={() => setView("list")}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs rounded font-bold border transition-all ${d365.ribbonBtnHover}`}
          >
            <ArrowLeft size={13} />
            <span>General journals</span>
          </button>

          <div className={`w-px h-4 mx-1 ${isDarkMode ? "bg-slate-700" : "bg-slate-300"}`} />

          {/* Save */}
          {!isPosted && (
            <button
              onClick={() => showBanner("success", "Voucher lines saved.")}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
            >
              <Save size={13} className="text-blue-500" />
              <span>Save</span>
            </button>
          )}

          {/* Delete Line */}
          {!isPosted && (
            <button
              onClick={() => handleRemoveLine(selectedLineIndex)}
              disabled={voucherLines.length === 0}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-all disabled:opacity-40 ${d365.ribbonBtnHover}`}
            >
              <Trash2 size={13} className="text-rose-500" />
              <span>Delete line</span>
            </button>
          )}

          <div className={`w-px h-4 mx-1 ${isDarkMode ? "bg-slate-700" : "bg-slate-300"}`} />

          {/* Open lines in Excel */}
          <button
            onClick={exportLinesToExcel}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded text-emerald-600 font-semibold transition-all ${d365.ribbonBtnHover}`}
            title="Download voucher lines in real Excel .xlsx format"
          >
            <FileSpreadsheet size={14} className="text-emerald-500" />
            <span>Open lines in Excel</span>
          </button>

          {/* Validate */}
          {!isPosted && (
            <button
              onClick={handleValidate}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
            >
              <CheckCircle2 size={13} className="text-blue-400" />
              <span>Validate</span>
              <ChevronDown size={11} className="opacity-60" />
            </button>
          )}

          {/* Post to Ledger */}
          {!isPosted && (
            <button
              onClick={handlePost}
              disabled={!isCurrentlyBalanced || actionLoading}
              className={`flex items-center gap-1 px-3 py-1 text-xs font-bold rounded bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <span>{actionLoading ? "Posting..." : "Post"}</span>
              <ChevronDown size={11} className="opacity-80" />
            </button>
          )}

          {/* Inquiries */}
          <button
            onClick={() => setActiveTab("TrialBalance")}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
          >
            <span>Inquiries</span>
            <ChevronDown size={11} className="opacity-60" />
          </button>
        </div>

        {/* Status seal */}
        <span
          className={`px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
            isPosted
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
          }`}
        >
          {isPosted ? "● Posted" : "○ Not posted"}
        </span>
      </div>

      {/* ── 3. STATUS FEEDBACK BANNER ── */}
      {banner.text && (
        <div
          className={`px-4 py-2 text-xs font-medium border-b flex items-center justify-between ${
            banner.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-rose-500/10 border-rose-500/30 text-rose-400"
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner({ type: "", text: "" })} className="opacity-60 hover:opacity-100">
            ✕
          </button>
        </div>
      )}

      {/* ── 4. BATCH HEADER SUMMARY (FASTTAB) ── */}
      <div className={`px-6 py-3 border-b ${d365.border}`}>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-6 flex-wrap text-xs">
            <div>
              <span className="opacity-50 uppercase text-[10px] font-bold block">Journal batch number</span>
              <span className="font-mono font-bold text-sm text-blue-500">
                {selectedBatch?.batchId || selectedBatch?.voucherNumber}
              </span>
            </div>
            <div>
              <span className="opacity-50 uppercase text-[10px] font-bold block">Journal Name</span>
              <span className="font-bold text-sm">{selectedBatch?.journalType}</span>
            </div>
            <div>
              <span className="opacity-50 uppercase text-[10px] font-bold block">Description</span>
              <span className="font-medium text-sm">{selectedBatch?.description}</span>
            </div>
            <div>
              <span className="opacity-50 uppercase text-[10px] font-bold block">Posting Date</span>
              <span className="font-medium text-sm text-slate-400">
                {new Date(selectedBatch?.entryDate).toLocaleDateString("en-NG", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
          </div>
        </div>

        {/* ── ACCOUNTING DOUBLE-ENTRY RULE NOTICE ── */}
        {!isPosted && (
          <div className="mt-3 p-3 rounded-lg border border-blue-500/20 bg-blue-500/5 text-xs text-blue-400 flex items-start gap-2.5">
            <BookOpen size={16} className="text-blue-500 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-bold text-blue-300">Accounting Posting Principle: </span>
              Inflow from tech revenue $\rightarrow$ <strong>DR Bank Account</strong> (Asset increases via Debit) and <strong>CR Revenue Account</strong> (Revenue increases via Credit).
              Outflow / Expense payment $\rightarrow$ <strong>DR Expense Account</strong> and <strong>CR Bank Account</strong>. Total Debit must equal Total Credit.
            </div>
          </div>
        )}
      </div>

      {/* ── 5. VOUCHER LINES GRID TABLE ── */}
      <div className="flex-1 px-6 py-4 overflow-x-auto space-y-4">
        <div className={`border rounded-lg overflow-hidden ${d365.border}`}>
          <table className="w-full border-collapse text-xs text-left">
            <thead>
              <tr className={`border-b text-[11px] font-semibold uppercase tracking-wider ${d365.gridHeader}`}>
                <th className="w-8 px-3 py-2 text-center"></th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2 font-mono">Voucher</th>
                <th className="px-3 py-2">Account type</th>
                <th className="px-3 py-2 font-mono">Account</th>
                <th className="px-3 py-2">Account Name</th>
                <th className="px-3 py-2">Normal Balance</th>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2 font-mono text-right">Debit (₦)</th>
                <th className="px-3 py-2 font-mono text-right">Credit (₦)</th>
                <th className="px-3 py-2">Currency</th>
                {!isPosted && <th className="px-3 py-2 text-center w-10"></th>}
              </tr>
            </thead>
            <tbody>
              {voucherLines.length === 0 ? (
                <tr>
                  <td colSpan={isPosted ? 11 : 12} className="p-8 text-center text-slate-500 italic">
                    No voucher lines entered yet. Use the entry line below to record balanced debits and credits.
                  </td>
                </tr>
              ) : (
                voucherLines.map((line, idx) => {
                  const isLineSelected = selectedLineIndex === idx;
                  const ns = normalSide(line.category);

                  return (
                    <tr
                      key={idx}
                      onClick={() => setSelectedLineIndex(idx)}
                      className={`border-b transition-colors ${
                        isLineSelected ? d365.rowSelected : d365.rowHover
                      }`}
                    >
                      {/* Selection circle */}
                      <td className="px-3 py-2 text-center">
                        <div
                          className={`w-3.5 h-3.5 mx-auto rounded-full border flex items-center justify-center ${
                            isLineSelected ? "border-[#0078d4] bg-[#0078d4]" : "border-slate-400"
                          }`}
                        >
                          {isLineSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </td>

                      <td className="px-3 py-2 text-slate-400">
                        {new Date(selectedBatch.entryDate).toLocaleDateString("en-NG")}
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-blue-400">
                        {`${selectedBatch.voucherNumber || "VCH"}-${(idx + 1).toString().padStart(2, "0")}`}
                      </td>
                      <td className="px-3 py-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 font-medium">
                          Ledger
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono font-bold">{line.accountCode}</td>
                      <td className="px-3 py-2 font-medium">{line.accountName}</td>
                      <td className={`px-3 py-2 text-[10px] font-bold ${ns.color}`}>
                        <span className="font-mono mr-1 px-1 py-0.5 rounded bg-slate-800 text-slate-300 text-[9px]">
                          {ns.badge}
                        </span>
                        {ns.label}
                      </td>
                      <td className="px-3 py-2 text-slate-400 max-w-xs truncate">{line.description}</td>
                      <td className="px-3 py-2 font-mono text-right text-emerald-400 font-bold">
                        {line.debit > 0 ? `₦${Number(line.debit).toLocaleString()}` : "—"}
                      </td>
                      <td className="px-3 py-2 font-mono text-right text-amber-400 font-bold">
                        {line.credit > 0 ? `₦${Number(line.credit).toLocaleString()}` : "—"}
                      </td>
                      <td className="px-3 py-2 text-slate-400">NGN</td>
                      {!isPosted && (
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            className="text-slate-500 hover:text-red-400 p-1"
                            title="Delete row"
                          >
                            <Trash2 size={13} />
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

        {/* ── 6. INLINE LINE ENTRY FORM (D365 Standard Grid Input) ── */}
        {!isPosted && (
          <div className={`p-4 rounded-xl border ${d365.border} bg-slate-900/30 space-y-3`}>
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-wider text-blue-500">
                + Add Journal Voucher Line
              </span>
              {newLineForm.accountId && (
                <span className="text-[11px] font-bold text-slate-400">
                  Account:{" "}
                  <span className="text-blue-400">
                    {accounts.find((a) => a._id === newLineForm.accountId)?.accountName} (
                    {accounts.find((a) => a._id === newLineForm.accountId)?.category})
                  </span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              {/* Account Type */}
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                  Account Type
                </label>
                <select
                  value={newLineForm.accountType}
                  onChange={(e) => setNewLineForm({ ...newLineForm, accountType: e.target.value })}
                  className={`w-full p-2 rounded text-xs font-bold border outline-none ${d365.input}`}
                >
                  <option value="Ledger">Ledger</option>
                  <option value="Bank">Bank</option>
                  <option value="Customer">Customer</option>
                  <option value="Vendor">Vendor</option>
                </select>
              </div>

              {/* Account Selector (Grouped) */}
              <div className="md:col-span-2">
                <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                  Account
                </label>
                <select
                  value={newLineForm.accountId}
                  onChange={(e) => setNewLineForm({ ...newLineForm, accountId: e.target.value })}
                  className={`w-full p-2 rounded text-xs font-bold border outline-none ${d365.input}`}
                >
                  <option value="">Select Account...</option>
                  {Object.entries(accountsByCategory).map(([cat, accs]) =>
                    accs.length > 0 ? (
                      <optgroup key={cat} label={`── ${cat.toUpperCase()} ──`}>
                        {accs.map((acc) => (
                          <option key={acc._id} value={acc._id}>
                            {acc.accountCode} · {acc.accountName}
                          </option>
                        ))}
                      </optgroup>
                    ) : null
                  )}
                </select>
              </div>

              {/* Debit (₦) */}
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                  Debit (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0.00"
                  value={newLineForm.debit}
                  onChange={(e) => setNewLineForm({ ...newLineForm, debit: e.target.value, credit: "" })}
                  className={`w-full p-2 rounded text-xs font-mono font-bold border outline-none ${d365.input}`}
                />
              </div>

              {/* Credit (₦) */}
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                  Credit (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0.00"
                  value={newLineForm.credit}
                  onChange={(e) => setNewLineForm({ ...newLineForm, credit: e.target.value, debit: "" })}
                  className={`w-full p-2 rounded text-xs font-mono font-bold border outline-none ${d365.input}`}
                />
              </div>

              {/* Add Button */}
              <div>
                <button
                  type="button"
                  onClick={handleAddLine}
                  disabled={!newLineForm.accountId || actionLoading}
                  className="w-full py-2 px-4 rounded text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white transition-all shadow-sm disabled:opacity-40"
                >
                  + Add Line
                </button>
              </div>
            </div>

            {/* Memo description input */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                Line Description / Memo (Optional)
              </label>
              <input
                type="text"
                placeholder="Line narrative..."
                value={newLineForm.description}
                onChange={(e) => setNewLineForm({ ...newLineForm, description: e.target.value })}
                className={`w-full p-2 rounded text-xs border outline-none ${d365.input}`}
              />
            </div>
          </div>
        )}

        {/* ── 7. IMMUTABLE SEAL NOTICE FOR POSTED VOUCHERS ── */}
        {isPosted && (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-emerald-400 text-xs flex items-center gap-3">
            <Lock size={18} />
            <div>
              <p className="font-bold uppercase tracking-wider">Posted Dynamics 365 Ledger Voucher</p>
              <p className="opacity-80 text-[11px] mt-0.5">
                This voucher is sealed and posted to the General Ledger. Account balances have been updated.
                To reverse or correct this voucher, post an offsetting journal voucher.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── 8. D365 VOUCHER BALANCE FOOTER STRIP ── */}
      <div className={`px-6 py-3 border-t flex items-center justify-between flex-wrap gap-4 ${d365.border} bg-slate-900/60`}>
        <div className="flex items-center gap-8 text-xs font-mono font-bold flex-wrap">
          <span>
            Total debit: <span className="text-emerald-400">₦{currentTotalDebit.toLocaleString()}</span>
          </span>
          <span>
            Total credit: <span className="text-amber-400">₦{currentTotalCredit.toLocaleString()}</span>
          </span>
          <span className={currentDiff > 0 ? "text-rose-400" : "text-slate-400"}>
            Balance: ₦{currentDiff.toLocaleString()}
          </span>
        </div>

        <div>
          {isCurrentlyBalanced ? (
            <span className="flex items-center gap-2 px-3 py-1.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-black uppercase tracking-wider">
              <CheckCircle2 size={15} /> Balanced
            </span>
          ) : currentTotalDebit === 0 && currentTotalCredit === 0 ? (
            <span className="px-3 py-1.5 rounded bg-slate-500/10 border border-slate-500/20 text-slate-400 text-xs font-bold uppercase tracking-wider">
              No lines
            </span>
          ) : (
            <span className="flex items-center gap-2 px-3 py-1.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-black uppercase tracking-wider">
              <AlertCircle size={15} /> Out of balance
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default GeneralJournal;
