import React, { useState, useEffect, useRef } from "react";
import API from "../api/axios";
import * as XLSX from "xlsx";
import Logo from "../components/Logo";
import LoadingScreen from "../components/LoadingScreen";
import {
  Save,
  Plus,
  Trash2,
  ArrowLeft,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  Lock,
  Search,
  BookOpen,
  Check,
  X,
} from "lucide-react";

// Treasury Intelligence Personal Journal Catalog (Dynamics 365)
const journalNamesCatalog = [
  { code: "GEN", name: "General Ledger Journal" },
  { code: "EXPCLM", name: "Expense Journal" },
  { code: "CPV", name: "Payment Voucher / Cash Disbursement" },
  { code: "BKR", name: "Bank Transfer & Movement" },
  { code: "SAL", name: "Salary & Employment Paycheck" },
  { code: "CALB", name: "Ecommerce & Wallet Movement" },
  { code: "DSSP", name: "Direct Settlement & Distribution" },
  { code: "CUST", name: "Customer Receipt & Claims" },
  { code: "TINC", name: "Tech Income & Contract Revenue" },
  { code: "DEBT", name: "Personal Loans & Lending" },
];

const accountTypes = [
  "Ledger",
  "Customer",
  "Vendor",
  "Project",
  "Fixed assets",
  "Bank",
  "Petty cash",
];

const GeneralJournal = ({ user, setActiveTab, isDarkMode = true }) => {
  // View mode: 'list' (General journals table) | 'lines' (Voucher lines table)
  const [view, setView] = useState("list");
  const [batches, setBatches] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Selected batch in General journals list
  const [selectedBatchId, setSelectedBatchId] = useState(null);

  // List view filters
  const [filterShow, setFilterShow] = useState("Not posted"); // 'Not posted' | 'Posted' | 'All'
  const [filterUserOnly, setFilterUserOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTabSub, setActiveTabSub] = useState("List");

  // Inline new batch creation
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newBatchName, setNewBatchName] = useState("");
  const [newBatchDesc, setNewBatchDesc] = useState("");
  const [showNameDropdown, setShowNameDropdown] = useState(false);

  // Action status banner
  const [banner, setBanner] = useState({ type: "", text: "" });
  const [actionLoading, setActionLoading] = useState(false);
  const [actionLoadingMessage, setActionLoadingMessage] = useState(null);

  // Lines view: selected line index in voucher lines
  const [selectedLineIndex, setSelectedLineIndex] = useState(0);

  // Inline new line entry form
  const [newLine, setNewLine] = useState({
    date: new Date().toISOString().slice(0, 10),
    voucher: "",
    accountType: "Bank",
    accountSearch: "",
    account: null, // selected Account obj
    description: "",
    debit: "",
    credit: "",
    offsetAccountType: "Ledger",
    offsetAccountSearch: "",
    offsetAccount: null, // selected Account obj
  });

  // Autocomplete dropdown active states for line inputs
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [showOffsetDropdown, setShowOffsetDropdown] = useState(false);

  const accountRef = useRef(null);
  const offsetRef = useRef(null);
  const nameInputRef = useRef(null);

  // ── 1. FETCH DATA ──────────────────────────────────────────────────────────
  const fetchData = async (isManual = false) => {
    setLoading(true);
    if (isManual) {
      setActionLoadingMessage({
        message: "Synchronizing General Journals...",
        submessage: "Connecting to Treasury Intelligence Dynamics 365 ledger nodes...",
      });
    }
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
      showBanner("error", "Failed to synchronize with Treasury Intelligence ledger nodes.");
    } finally {
      setLoading(false);
      setActionLoadingMessage(null);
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
    if (filterShow === "Not posted" && b.status === "Posted") return false;
    if (filterShow === "Posted" && b.status !== "Posted") return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchNumber = (b.batchId || b.voucherNumber || "").toLowerCase().includes(q);
      const matchDesc = (b.description || "").toLowerCase().includes(q);
      const matchName = (b.journalType || "").toLowerCase().includes(q);
      if (!matchNumber && !matchDesc && !matchName) return false;
    }
    return true;
  });

  // Filtered journal names for the typeahead lookup in Screenshot 1
  const filteredJournalNames = journalNamesCatalog.filter((jn) => {
    if (!newBatchName.trim()) return true;
    const q = newBatchName.toLowerCase();
    return jn.code.toLowerCase().includes(q) || jn.name.toLowerCase().includes(q);
  });

  // Filtered accounts for Line Primary Account typeahead
  const filteredPrimaryAccounts = accounts.filter((acc) => {
    if (!newLine.accountSearch.trim()) return true;
    const q = newLine.accountSearch.toLowerCase();
    return (
      acc.accountCode.toLowerCase().includes(q) ||
      acc.accountName.toLowerCase().includes(q) ||
      acc.category.toLowerCase().includes(q)
    );
  });

  // Filtered accounts for Line Offset Account typeahead
  const filteredOffsetAccounts = accounts.filter((acc) => {
    if (!newLine.offsetAccountSearch.trim()) return true;
    const q = newLine.offsetAccountSearch.toLowerCase();
    return (
      acc.accountCode.toLowerCase().includes(q) ||
      acc.accountName.toLowerCase().includes(q) ||
      acc.category.toLowerCase().includes(q)
    );
  });

  // ── 3. ACTIONS: CREATE BATCH ──────────────────────────────────────────────
  const getNextBatchNumber = () => {
    const nextSeq = (batches.length + 1).toString().padStart(7, "0");
    return `TI-${nextSeq}`;
  };

  const handleSelectJournalName = (jn) => {
    setNewBatchName(jn.code);
    setNewBatchDesc(jn.name);
    setShowNameDropdown(false);
  };

  const handleCreateBatch = async () => {
    const code = newBatchName.trim().toUpperCase() || "GEN";
    const desc = newBatchDesc.trim() || journalNamesCatalog.find((j) => j.code === code)?.name || "General Ledger Journal";

    setActionLoading(true);
    setActionLoadingMessage({
      message: "Creating Journal Batch...",
      submessage: "Initializing voucher sequence and registering batch in General Ledger...",
    });
    try {
      const { data } = await API.post("/journal", {
        name: code,
        journalType: code,
        description: desc,
        lines: [],
      });
      setBatches([data, ...batches]);
      setSelectedBatchId(data._id);
      setIsCreatingNew(false);
      setNewBatchName("");
      setNewBatchDesc("");
      showBanner("success", `Journal batch ${data.batchId || data.voucherNumber} created. Click Lines in the ribbon to enter transactions.`);
      // Option A: Row stays in grid; user clicks Lines or Save at their own pace
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to create journal batch.");
    } finally {
      setActionLoading(false);
      setActionLoadingMessage(null);
    }
  };

  // ── 4. ACTIONS: DELETE BATCH ──────────────────────────────────────────────
  const handleDeleteBatch = async () => {
    if (!selectedBatch) return;
    if (selectedBatch.status === "Posted") {
      showBanner("error", "Posted journal batches cannot be deleted under Treasury Intelligence audit rules.");
      return;
    }
    if (!confirm(`Delete journal batch ${selectedBatch.batchId || selectedBatch.voucherNumber}?`)) return;

    setActionLoading(true);
    setActionLoadingMessage({
      message: "Deleting Journal Batch...",
      submessage: "Removing unposted draft voucher batch from General Ledger...",
    });
    try {
      await API.delete(`/journal/${selectedBatch._id}`);
      const remaining = batches.filter((b) => b._id !== selectedBatch._id);
      setBatches(remaining);
      setSelectedBatchId(remaining.length > 0 ? remaining[0]._id : null);
      showBanner("success", "Journal batch deleted.");
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to delete journal batch.");
    } finally {
      setActionLoading(false);
      setActionLoadingMessage(null);
    }
  };

  // ── 5. ACTIONS: ADD VOUCHER LINE (WITH OFFSET ACCOUNT) ────────────────────
  const handleAddLine = async () => {
    if (!selectedBatch) return;

    if (!newLine.account) {
      showBanner("error", "Please select a primary account.");
      return;
    }

    const debit = parseFloat(newLine.debit) || 0;
    const credit = parseFloat(newLine.credit) || 0;

    if (debit <= 0 && credit <= 0) {
      showBanner("error", "Please specify a Debit or Credit amount.");
      return;
    }

    const nextLineIndex = (selectedBatch.lines?.length || 0) + 1;
    const voucherLineNumber = `TI-${nextLineIndex.toString().padStart(5, "0")}/12/1`;

    const formattedLine = {
      date: newLine.date || new Date().toISOString().slice(0, 10),
      voucherLineNumber,
      company: "TI",
      accountType: newLine.accountType,
      account: newLine.account._id,
      accountCode: newLine.account.accountCode,
      accountName: newLine.account.accountName,
      category: newLine.account.category,
      description: newLine.description || selectedBatch.description,
      debit,
      credit,
      offsetCompany: "TI",
      offsetAccountType: newLine.offsetAccountType,
      offsetAccount: newLine.offsetAccount ? newLine.offsetAccount._id : null,
      offsetAccountCode: newLine.offsetAccount ? newLine.offsetAccount.accountCode : "",
      offsetAccountName: newLine.offsetAccount ? newLine.offsetAccount.accountName : "",
      offsetCategory: newLine.offsetAccount ? newLine.offsetAccount.category : "",
    };

    const updatedLines = [...(selectedBatch.lines || []), formattedLine];

    setActionLoading(true);
    setActionLoadingMessage({
      message: "Updating Voucher Lines...",
      submessage: "Computing line balance, validating offset accounts, and saving to batch...",
    });
    try {
      const { data } = await API.put(`/journal/${selectedBatch._id}`, {
        lines: updatedLines,
      });
      setBatches(batches.map((b) => (b._id === data._id ? data : b)));
      setNewLine({
        date: new Date().toISOString().slice(0, 10),
        voucher: "",
        accountType: "Bank",
        accountSearch: "",
        account: null,
        description: "",
        debit: "",
        credit: "",
        offsetAccountType: "Ledger",
        offsetAccountSearch: "",
        offsetAccount: null,
      });
      showBanner("success", "Journal voucher line added.");
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to add voucher line.");
    } finally {
      setActionLoading(false);
      setActionLoadingMessage(null);
    }
  };

  // ── 6. ACTIONS: REMOVE LINE ───────────────────────────────────────────────
  const handleRemoveLine = async (index) => {
    if (!selectedBatch || selectedBatch.status === "Posted") return;
    const updatedLines = (selectedBatch.lines || []).filter((_, idx) => idx !== index);

    setActionLoading(true);
    setActionLoadingMessage({
      message: "Removing Voucher Line...",
      submessage: "Recalculating debit and credit equilibrium...",
    });
    try {
      const { data } = await API.put(`/journal/${selectedBatch._id}`, {
        lines: updatedLines,
      });
      setBatches(batches.map((b) => (b._id === data._id ? data : b)));
      showBanner("success", "Voucher line removed.");
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to remove line.");
    } finally {
      setActionLoading(false);
      setActionLoadingMessage(null);
    }
  };

  // ── 7. COMPUTE VOUCHER TOTALS (ACCOUNTING FOR OFFSETS) ────────────────────
  const computeVoucherTotals = (lines = []) => {
    let effectiveDebit = 0;
    let effectiveCredit = 0;
    for (const l of lines) {
      const d = Number(l.debit) || 0;
      const c = Number(l.credit) || 0;
      effectiveDebit += d;
      effectiveCredit += c;
      if (l.offsetAccountCode || l.offsetAccount) {
        // Offset receives mirror opposite
        effectiveDebit += c;
        effectiveCredit += d;
      }
    }
    const diff = Math.abs(effectiveDebit - effectiveCredit);
    const isBalanced = diff < 0.01 && effectiveDebit > 0 && (lines.length >= 2 || (lines.length === 1 && (lines[0].offsetAccountCode || lines[0].offsetAccount)));
    return { effectiveDebit, effectiveCredit, diff, isBalanced };
  };

  const { effectiveDebit, effectiveCredit, diff: balanceDiff, isBalanced: isVoucherBalanced } = computeVoucherTotals(selectedBatch?.lines || []);

  // ── 8. ACTIONS: VALIDATE ──────────────────────────────────────────────────
  const handleValidate = () => {
    if (!selectedBatch) return;
    if (isVoucherBalanced) {
      showBanner(
        "success",
        `✅ Validation successful: Total Debit (₦${effectiveDebit.toLocaleString()}) equals Total Credit (₦${effectiveCredit.toLocaleString()}). Voucher is balanced.`
      );
    } else if ((selectedBatch.lines || []).length === 0) {
      showBanner("error", "❌ Validation error: Journal voucher has no lines.");
    } else {
      showBanner(
        "error",
        `❌ Validation error: Voucher is out of balance by ₦${balanceDiff.toLocaleString()}. Debit: ₦${effectiveDebit.toLocaleString()} | Credit: ₦${effectiveCredit.toLocaleString()}`
      );
    }
  };

  // ── 9. ACTIONS: POST TO LEDGER ────────────────────────────────────────────
  const handlePost = async () => {
    if (!selectedBatch) return;
    setActionLoading(true);
    setActionLoadingMessage({
      message: "Posting Voucher to General Ledger...",
      submessage: "Validating D365 double-entry rules, updating primary & offset accounts, and sealing audit trail...",
    });
    try {
      const { data } = await API.post(`/journal/${selectedBatch._id}/post`);
      setBatches(batches.map((b) => (b._id === data.entry._id ? data.entry : b)));
      showBanner("success", `✅ Voucher ${data.entry.voucherNumber} successfully posted to General Ledger.`);
    } catch (err) {
      showBanner("error", `❌ ${err.response?.data?.message || "Posting failed."}`);
    } finally {
      setActionLoading(false);
      setActionLoadingMessage(null);
    }
  };

  // ── 10. EXCEL EXPORT (True .xlsx format via SheetJS) ──────────────────────
  const exportLinesToExcel = () => {
    if (!selectedBatch) return;

    const sheetRows = [
      ["Treasury Intelligence - Dynamics 365 Journal Voucher Lines"],
      [`Journal Batch Number: ${selectedBatch.batchId || selectedBatch.voucherNumber}`],
      [`Name: ${selectedBatch.journalType || "GEN"} - Description: ${selectedBatch.description}`],
      [`Company: TI (Treasury Intelligence) | Exported: ${new Date().toLocaleDateString("en-NG")}`],
      [],
      [
        "Date",
        "Voucher",
        "Company",
        "Account Type",
        "Account",
        "Account Name",
        "Description",
        "Debit (NGN)",
        "Credit (NGN)",
        "Offset Company",
        "Offset Account Type",
        "Offset Account",
        "Offset Account Name",
      ],
    ];

    (selectedBatch.lines || []).forEach((line) => {
      sheetRows.push([
        new Date(line.date || selectedBatch.entryDate).toLocaleDateString("en-NG"),
        line.voucherLineNumber || selectedBatch.voucherNumber,
        line.company || "TI",
        line.accountType || "Ledger",
        line.accountCode,
        line.accountName,
        line.description,
        Number(line.debit) || 0,
        Number(line.credit) || 0,
        line.offsetCompany || "TI",
        line.offsetAccountType || "Ledger",
        line.offsetAccountCode || "",
        line.offsetAccountName || "",
      ]);
    });

    sheetRows.push([]);
    sheetRows.push(["TOTALS", "", "", "", "", "", "", effectiveDebit, effectiveCredit]);

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Journal Lines");
    XLSX.writeFile(wb, `${selectedBatch.batchId || selectedBatch.voucherNumber}_Lines.xlsx`);
  };

  const exportBatchesToExcel = () => {
    const sheetRows = [
      ["Treasury Intelligence - Dynamics 365 General Journals Register"],
      [`Company: TI | Exported: ${new Date().toLocaleDateString("en-NG")}`],
      [],
      [
        "Journal Batch Number",
        "Name",
        "Description",
        "Posted",
        "Posted On",
        "In Use",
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
        b.inUse ? "Yes" : "No",
        b.modifiedBy || "Admin",
        b.totalDebit || 0,
      ]);
    });

    setActionLoadingMessage({
      message: "Exporting Journals to Excel...",
      submessage: "Formatting Dynamics 365 ledger register rows and voucher headers...",
    });

    setTimeout(() => {
      try {
        const ws = XLSX.utils.aoa_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "General Journals");
        XLSX.writeFile(wb, `General_Journals_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } catch (err) {
        console.error("Export error:", err);
      } finally {
        setActionLoadingMessage(null);
      }
    }, 450);
  };

  // Currently focused line for details panel in Screenshot 2
  const currentLine = (selectedBatch?.lines || [])[selectedLineIndex] || null;

  // Dynamics 365 Theme Palettes
  const d365 = {
    headerBg: isDarkMode ? "bg-[#1b1d1e] border-[#2d2f30] text-white" : "bg-[#0078d4] text-white",
    ribbonBg: isDarkMode ? "bg-[#252526] border-[#333333] text-slate-200" : "bg-[#f3f4f6] border-[#e5e7eb] text-slate-800",
    ribbonBtnHover: isDarkMode ? "hover:bg-[#333333]" : "hover:bg-white hover:shadow-sm",
    tabActive: isDarkMode ? "border-[#0078d4] text-[#0078d4] font-bold" : "border-[#0078d4] text-[#0078d4] font-bold",
    gridHeader: isDarkMode ? "bg-[#1e1e1e] border-[#2e2e2e] text-slate-400" : "bg-[#f8f9fa] border-[#e9ecef] text-slate-600",
    rowHover: isDarkMode ? "hover:bg-[#2a2d2e]" : "hover:bg-[#f1f5f9]",
    rowSelected: isDarkMode ? "bg-emerald-950/35 border-l-4 border-l-emerald-500" : "bg-[#d5e8d4] border-l-4 border-l-emerald-600",
    border: isDarkMode ? "border-[#333333]" : "border-[#e0e0e0]",
    bg: isDarkMode ? "bg-[#181818] text-slate-200" : "bg-white text-slate-900",
    input: isDarkMode ? "bg-[#282828] border-[#3a3a3a] text-white" : "bg-white border-[#d1d5db] text-slate-900",
    dropdown: isDarkMode ? "bg-[#202020] border-[#3a3a3a] text-white shadow-2xl" : "bg-white border-[#d1d5db] text-slate-900 shadow-xl",
  };

  if (loading && batches.length === 0) {
    return (
      <LoadingScreen
        message="Loading General Journals..."
        submessage="Connecting to Treasury Intelligence Dynamics 365 ledger nodes..."
      />
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 1: GENERAL JOURNALS REGISTER (D365 LedgerJournalTable3)
  // ═══════════════════════════════════════════════════════════════════════════
  if (view === "list") {
    return (
      <div className={`flex flex-col min-h-screen ${d365.bg} font-sans select-none animate-in fade-in duration-200`}>
        {actionLoadingMessage && (
          <LoadingScreen
            message={actionLoadingMessage.message}
            submessage={actionLoadingMessage.submessage}
          />
        )}

        {/* ── 1. D365 TOP BREADCRUMB HEADER (TREASURY INTELLIGENCE) ── */}
        <div className={`px-4 py-2 border-b flex items-center justify-between text-xs ${d365.headerBg}`}>
          <div className="flex items-center gap-3">
            <Logo size="xs" variant="icon" />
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

          <div className="flex items-center gap-3">
            <span className="px-2.5 py-0.5 rounded font-black text-[11px] bg-white/20 text-white tracking-widest">
              TI
            </span>
            <span className="text-[11px] opacity-90 font-medium">Treasury Intelligence</span>
          </div>
        </div>

        {/* ── 2. D365 ACTION PANE / RIBBON ── */}
        <div className={`px-3 py-1.5 border-b flex items-center justify-between gap-1 flex-wrap ${d365.ribbonBg}`}>
          <div className="flex items-center gap-1 flex-wrap">
            {/* Save */}
            <button
              onClick={() => {
                if (isCreatingNew) {
                  handleCreateBatch();
                } else {
                  showBanner("success", "Journal register changes saved.");
                }
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
              title="Save (Ctrl+S)"
            >
              <Save size={13} className="text-blue-500" />
              <span>Save</span>
            </button>

            {/* + New (Alt+N) */}
            <button
              onClick={() => {
                setIsCreatingNew(true);
                setShowNameDropdown(true);
                setTimeout(() => nameInputRef.current?.focus(), 50);
              }}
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

            {/* LINES (Opens Voucher Lines View) */}
            <button
              onClick={() => {
                if (selectedBatch) {
                  setActionLoadingMessage({
                    message: "Opening Voucher Line Journal...",
                    submessage: `Querying line entries and balance equilibrium for journal ${selectedBatch.batchId || selectedBatch.voucherNumber}...`,
                  });
                  setTimeout(() => {
                    setView("lines");
                    setActionLoadingMessage(null);
                  }, 400);
                } else {
                  showBanner("error", "Please select a journal batch first.");
                }
              }}
              disabled={!selectedBatch}
              className="flex items-center gap-1.5 px-3 py-1 text-xs font-black rounded bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition-all disabled:opacity-40"
              title="Open Voucher Lines"
            >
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
              disabled={!selectedBatch || selectedBatch.status === "Posted" || !isVoucherBalanced}
              className="flex items-center gap-1 px-3 py-1 text-xs font-bold rounded bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed"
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
              onClick={() => fetchData(true)}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
              title="Refresh register"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {/* Quick search input */}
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

            {/* Filter controls */}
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

          {/* D365 Sub-Tabs */}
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

        {/* ── 5. D365 GENERAL JOURNALS TABLE ── */}
        <div className="flex-1 px-6 pb-6 overflow-x-auto">
          <div className={`border rounded-lg overflow-visible ${d365.border}`}>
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
                {/* ── INLINE NEW BATCH ROW (SCREENSHOT 1 DYNAMICS 365 STYLE) ── */}
                {isCreatingNew && (
                  <tr className="border-b bg-emerald-500/15 border-l-4 border-l-emerald-500">
                    <td className="px-3 py-2 text-center">
                      <div className="w-4 h-4 mx-auto rounded-full border border-emerald-500 bg-emerald-600 flex items-center justify-center text-white shadow-sm">
                        <Check size={10} strokeWidth={3} />
                      </div>
                    </td>

                    {/* Real sequential batch number (NO 'Auto:' text!) */}
                    <td className="px-3 py-2 font-mono font-bold text-blue-500">
                      {getNextBatchNumber()}
                    </td>

                    {/* Name column with combobox dropdown arrow + typeahead suggestions */}
                    <td className="px-3 py-2 relative">
                      <div className="relative flex items-center">
                        <input
                          ref={nameInputRef}
                          type="text"
                          placeholder="Select Name..."
                          value={newBatchName}
                          onChange={(e) => {
                            setNewBatchName(e.target.value);
                            setShowNameDropdown(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              if (filteredJournalNames.length > 0 && showNameDropdown) {
                                handleSelectJournalName(filteredJournalNames[0]);
                              } else {
                                handleCreateBatch();
                              }
                            } else if (e.key === "Escape") {
                              setShowNameDropdown(false);
                            }
                          }}
                          onFocus={() => setShowNameDropdown(true)}
                          className={`w-32 pr-6 p-1 text-xs font-bold font-mono border rounded outline-none ${d365.input}`}
                        />
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => setShowNameDropdown(!showNameDropdown)}
                          className="absolute right-1 text-slate-400 hover:text-white p-0.5"
                          title="List all journal types"
                        >
                          <ChevronDown size={14} />
                        </button>

                        {/* Dropdown table matching Screenshot 1 */}
                        {showNameDropdown && (
                          <div
                            className={`absolute left-0 top-full mt-1 w-80 max-h-60 overflow-y-auto border rounded-lg shadow-2xl z-50 ${d365.dropdown}`}
                          >
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b bg-slate-800/60 text-[10px] uppercase font-bold text-slate-400 sticky top-0 backdrop-blur-md">
                                  <th className="p-2 font-mono">Name ⌵</th>
                                  <th className="p-2">Description</th>
                                </tr>
                              </thead>
                              <tbody>
                                {filteredJournalNames.length === 0 ? (
                                  <tr>
                                    <td colSpan={2} className="p-3 text-center text-slate-500">
                                      Press Enter to use &quot;{newBatchName}&quot;
                                    </td>
                                  </tr>
                                ) : (
                                  filteredJournalNames.map((jn) => (
                                    <tr
                                      key={jn.code}
                                      onClick={() => handleSelectJournalName(jn)}
                                      className="border-b last:border-0 hover:bg-blue-600 hover:text-white cursor-pointer transition-colors group"
                                    >
                                      <td className="p-2 font-mono font-bold text-blue-400 group-hover:text-white">{jn.code}</td>
                                      <td className="p-2 truncate">{jn.name}</td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Description input */}
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        placeholder="Voucher narrative / Description..."
                        value={newBatchDesc}
                        onChange={(e) => setNewBatchDesc(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            handleCreateBatch();
                          }
                        }}
                        className={`w-full p-1 text-xs border rounded outline-none ${d365.input}`}
                      />
                    </td>

                    <td className="px-3 py-2 text-center">
                      <input type="checkbox" checked={false} readOnly className="rounded pointer-events-none opacity-40" />
                    </td>
                    <td className="px-3 py-2 text-slate-400 text-[11px]"></td>
                    <td className="px-3 py-2 text-center"><input type="checkbox" checked={false} readOnly className="rounded pointer-events-none opacity-40" /></td>
                    <td className="px-3 py-2 text-center"><input type="checkbox" checked={false} readOnly className="rounded pointer-events-none opacity-40" /></td>
                    <td className="px-3 py-2 text-slate-400"></td>
                    <td className="px-3 py-2 text-center"><input type="checkbox" checked={false} readOnly className="rounded pointer-events-none opacity-40" /></td>
                    <td className="px-3 py-2 text-slate-400"></td>
                    <td className="px-3 py-2 font-bold text-slate-300">{user?.fullName || "Admin"}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={handleCreateBatch}
                          disabled={actionLoading}
                          className="px-2.5 py-1 rounded bg-blue-600 text-white font-bold text-xs hover:bg-blue-500 shadow-sm transition-all flex items-center gap-1"
                          title="Save batch header (Enter)"
                        >
                          <Save size={12} />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCreatingNew(false);
                            setNewBatchName("");
                            setNewBatchDesc("");
                          }}
                          className="px-2 py-1 rounded border text-slate-400 hover:text-white text-xs"
                          title="Cancel"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )}

                {/* ── BATCH ROWS ── */}
                {loading ? (
                  <tr>
                    <td colSpan={13} className="p-8 text-center text-slate-500">
                      Loading Treasury Intelligence journals...
                    </td>
                  </tr>
                ) : filteredBatches.length === 0 && !isCreatingNew ? (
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
                          setActionLoadingMessage({
                            message: "Opening Voucher Line Journal...",
                            submessage: `Querying line entries and balance equilibrium for journal ${batchNum}...`,
                          });
                          setTimeout(() => {
                            setView("lines");
                            setActionLoadingMessage(null);
                          }, 400);
                        }}
                        className={`border-b cursor-pointer transition-colors ${
                          isSelected ? d365.rowSelected : d365.rowHover
                        }`}
                      >
                        <td className="px-3 py-2 text-center">
                          <div
                            className={`w-4 h-4 mx-auto rounded-full border flex items-center justify-center ${
                              isSelected ? "border-emerald-500 bg-emerald-600 text-white shadow-sm" : "border-slate-400"
                            }`}
                          >
                            {isSelected && <Check size={10} strokeWidth={3} />}
                          </div>
                        </td>

                        {/* Clickable batch number link */}
                        <td className="px-3 py-2 font-mono font-bold text-blue-500 hover:underline">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBatchId(b._id);
                              setActionLoadingMessage({
                                message: "Opening Voucher Line Journal...",
                                submessage: `Querying line entries and balance equilibrium for journal ${batchNum}...`,
                              });
                              setTimeout(() => {
                                setView("lines");
                                setActionLoadingMessage(null);
                              }, 400);
                            }}
                            className="text-left font-mono font-bold hover:underline"
                          >
                            {batchNum}
                          </button>
                        </td>

                        <td className="px-3 py-2 font-bold">{b.journalType || "GEN"}</td>
                        <td className="px-3 py-2 max-w-xs truncate">{b.description}</td>
                        <td className="px-3 py-2 text-center">
                          <input type="checkbox" checked={isPosted} readOnly className="rounded pointer-events-none" />
                        </td>
                        <td className="px-3 py-2 text-slate-400">
                          {b.postedAt
                            ? new Date(b.postedAt).toLocaleDateString("en-NG", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : ""}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input type="checkbox" checked={Boolean(b.log)} readOnly className="rounded pointer-events-none" />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input type="checkbox" checked={Boolean(b.inUse)} readOnly className="rounded pointer-events-none" />
                        </td>
                        <td className="px-3 py-2 text-slate-400">{b.inUseBy || ""}</td>
                        <td className="px-3 py-2 text-center">
                          <input type="checkbox" checked={Boolean(b.reversingEntry)} readOnly className="rounded pointer-events-none" />
                        </td>
                        <td className="px-3 py-2 text-slate-400">
                          {b.reversingDate ? new Date(b.reversingDate).toLocaleDateString("en-NG") : ""}
                        </td>
                        <td className="px-3 py-2 text-slate-400">{b.modifiedBy || "Admin"}</td>
                        <td className="px-3 py-2 text-slate-400">{b.rejectedBy || ""}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── 6. FOOTER BAR ── */}
        <div className={`px-6 py-2 border-t flex justify-between items-center text-xs opacity-60 ${d365.border}`}>
          <span>{filteredBatches.length} journal batches registered</span>
          <span>Click [Lines] or double-click row to open voucher lines with offset accounts</span>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 2: JOURNAL VOUCHER LINES (D365 LedgerJournalTransDaily WITH OFFSET ACCOUNT)
  // ═══════════════════════════════════════════════════════════════════════════
  const isPosted = selectedBatch?.status === "Posted";
  const voucherLines = selectedBatch?.lines || [];

  return (
    <div className={`flex flex-col min-h-screen ${d365.bg} font-sans select-none animate-in fade-in duration-200`}>
      {actionLoadingMessage && (
        <LoadingScreen
          message={actionLoadingMessage.message}
          submessage={actionLoadingMessage.submessage}
        />
      )}

      {/* ── 1. D365 TOP BREADCRUMB HEADER (TREASURY INTELLIGENCE) ── */}
      <div className={`px-4 py-2 border-b flex items-center justify-between text-xs ${d365.headerBg}`}>
        <div className="flex items-center gap-3">
          <Logo size="xs" variant="icon" />
          <span className="font-bold tracking-tight">Finance and Operations</span>
          <span className="opacity-40">|</span>
          <div className="flex items-center gap-1.5 opacity-90 text-[11px]">
            <span className="hover:underline cursor-pointer" onClick={() => setActiveTab("Overview")}>General ledger</span>
            <span>&gt;</span>
            <span
              className="hover:underline cursor-pointer"
              onClick={() => {
                setActionLoadingMessage({
                  message: "Returning to General Journals Register...",
                  submessage: "Synchronizing journal batch headers and balances...",
                });
                setTimeout(() => {
                  setView("list");
                  setActionLoadingMessage(null);
                }, 350);
              }}
            >
              Journal entries
            </span>
            <span>&gt;</span>
            <span
              className="hover:underline cursor-pointer"
              onClick={() => {
                setActionLoadingMessage({
                  message: "Returning to General Journals Register...",
                  submessage: "Synchronizing journal batch headers and balances...",
                });
                setTimeout(() => {
                  setView("list");
                  setActionLoadingMessage(null);
                }, 350);
              }}
            >
              General journals
            </span>
            <span>&gt;</span>
            <span className="font-bold underline">{selectedBatch?.batchId || selectedBatch?.voucherNumber}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-2.5 py-0.5 rounded font-black text-[11px] bg-white/20 text-white tracking-widest">
            TI
          </span>
          <span className="text-[11px] opacity-90 font-medium">Treasury Intelligence</span>
        </div>
      </div>

      {/* ── 2. D365 ACTION PANE (VOUCHER LINES RIBBON - SCREENSHOT 2) ── */}
      <div className={`px-3 py-1.5 border-b flex items-center justify-between gap-1 flex-wrap ${d365.ribbonBg}`}>
        <div className="flex items-center gap-1 flex-wrap">
          {/* Back to General journals */}
          <button
            onClick={() => {
              setActionLoadingMessage({
                message: "Returning to General Journals Register...",
                submessage: "Synchronizing journal batch headers and balances...",
              });
              setTimeout(() => {
                setView("list");
                setActionLoadingMessage(null);
              }, 350);
            }}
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

          {/* Post */}
          {!isPosted && (
            <button
              onClick={handlePost}
              disabled={!isVoucherBalanced || actionLoading}
              className="flex items-center gap-1 px-3 py-1 text-xs font-bold rounded bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>{actionLoading ? "Posting..." : "Post"}</span>
              <ChevronDown size={11} className="opacity-80" />
            </button>
          )}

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

          {/* Inquiries */}
          <button
            onClick={() => setActiveTab("TrialBalance")}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-all ${d365.ribbonBtnHover}`}
          >
            <span>Inquiries</span>
            <ChevronDown size={11} className="opacity-60" />
          </button>
        </div>

        {/* Status badge */}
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

      {/* ── 4. D365 HEADER TITLE (SCREENSHOT 2) ── */}
      <div className="px-6 pt-3 pb-2">
        <p className="text-[11px] opacity-60 uppercase tracking-widest font-bold">
          Journal voucher | {selectedBatch?.batchId || selectedBatch?.voucherNumber} : {selectedBatch?.journalType}
        </p>
        <div className="flex items-center justify-between flex-wrap gap-4 mt-0.5">
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            Standard view
            <ChevronDown size={16} className="opacity-60 cursor-pointer" />
          </h1>

          <div className="flex items-center gap-2 text-xs">
            <span className="opacity-70 font-medium">Display journal lines</span>
            <select className={`px-2.5 py-1 rounded text-xs font-bold border outline-none ${d365.input}`}>
              <option>All</option>
            </select>
          </div>
        </div>

        {/* D365 Sub-Tabs matching Screenshot 2 */}
        <div className={`flex items-center gap-6 mt-3 border-b text-xs ${d365.border}`}>
          {["List", "General", "Invoice", "Payment", "Payment fee", "Fixed assets", "Remittance", "History"].map((tab) => (
            <button
              key={tab}
              className={`pb-2 transition-all font-semibold ${
                tab === "List"
                  ? `${d365.tabActive} border-b-2`
                  : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* ── 5. COMMAND BAR ABOVE GRID (SCREENSHOT 2 & 3) ── */}
      <div className="px-6 py-2 flex items-center justify-between text-xs border-b border-slate-800/40">
        <div className="flex items-center gap-3">
          {!isPosted && (
            <button
              onClick={() => accountRef.current?.focus()}
              className="flex items-center gap-1 font-bold text-blue-500 hover:text-blue-400"
            >
              <Plus size={14} /> New
            </button>
          )}
          {!isPosted && (
            <button
              onClick={() => handleRemoveLine(selectedLineIndex)}
              disabled={voucherLines.length === 0}
              className="flex items-center gap-1 text-slate-400 hover:text-rose-400 disabled:opacity-40"
            >
              <Trash2 size={13} /> Delete
            </button>
          )}
          <span className="opacity-60">|</span>
          <span className="cursor-pointer hover:underline opacity-80">Voucher</span>
          <span className="cursor-pointer hover:underline opacity-80">Financial dimensions ⌵</span>
          <span className="cursor-pointer hover:underline opacity-80">Sales tax</span>
          <span className="cursor-pointer hover:underline opacity-80">Functions ⌵</span>
          <span className="cursor-pointer hover:underline opacity-80">Deferrals</span>
        </div>

        <div className="text-[11px] opacity-60 font-mono">
          Total {voucherLines.length} rows
        </div>
      </div>

      {/* ── 6. D365 VOUCHER LINES GRID TABLE (SCREENSHOT 2 & 3) ── */}
      <div className="flex-1 px-6 py-2 overflow-x-auto space-y-4">
        <div className={`border rounded-lg overflow-visible ${d365.border}`}>
          <table className="w-full border-collapse text-xs text-left">
            <thead>
              <tr className={`border-b text-[11px] font-semibold uppercase tracking-wider ${d365.gridHeader}`}>
                <th className="w-8 px-2 py-2 text-center"></th>
                <th className="px-2 py-2">Date</th>
                <th className="px-2 py-2 font-mono">Voucher</th>
                <th className="px-2 py-2">Company</th>
                <th className="px-2 py-2">Account type</th>
                <th className="px-2 py-2 font-mono">Account</th>
                <th className="px-2 py-2">Description</th>
                <th className="px-2 py-2 font-mono text-right">Debit (₦)</th>
                <th className="px-2 py-2 font-mono text-right">Credit (₦)</th>
                <th className="px-2 py-2">Offset co..</th>
                <th className="px-2 py-2">Offset account type</th>
                <th className="px-2 py-2 font-mono">Offset account</th>
                {!isPosted && <th className="px-2 py-2 text-center w-8"></th>}
              </tr>
            </thead>
            <tbody>
              {/* Existing voucher lines */}
              {voucherLines.length === 0 && isPosted ? (
                <tr>
                  <td colSpan={13} className="p-8 text-center text-slate-500 italic">
                    No lines in this voucher.
                  </td>
                </tr>
              ) : (
                voucherLines.map((line, idx) => {
                  const isSelected = selectedLineIndex === idx;

                  return (
                    <tr
                      key={idx}
                      onClick={() => setSelectedLineIndex(idx)}
                      className={`border-b transition-colors cursor-pointer ${
                        isSelected ? d365.rowSelected : d365.rowHover
                      }`}
                    >
                      {/* Selection circle with checkmark (Screenshot 2) */}
                      <td className="px-2 py-2 text-center">
                        <div
                          className={`w-3.5 h-3.5 mx-auto rounded-full border flex items-center justify-center ${
                            isSelected ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-400"
                          }`}
                        >
                          {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </td>

                      {/* Date */}
                      <td className="px-2 py-2 text-slate-400 whitespace-nowrap">
                        {new Date(line.date || selectedBatch.entryDate).toLocaleDateString("en-NG")}
                      </td>

                      {/* Line voucher number */}
                      <td className="px-2 py-2 font-mono text-blue-400 font-bold whitespace-nowrap">
                        {line.voucherLineNumber || `${selectedBatch.voucherNumber}-${idx + 1}`}
                      </td>

                      {/* Company (TI) */}
                      <td className="px-2 py-2 font-bold text-slate-300">TI</td>

                      {/* Account type */}
                      <td className="px-2 py-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300">
                          {line.accountType || "Ledger"}
                        </span>
                      </td>

                      {/* Account Code & Name */}
                      <td className="px-2 py-2 font-mono font-bold text-emerald-400">
                        {line.accountCode}
                        <span className="block text-[10px] font-sans font-normal text-slate-400 truncate max-w-[120px]">
                          {line.accountName}
                        </span>
                      </td>

                      {/* Description */}
                      <td className="px-2 py-2 max-w-xs truncate">{line.description}</td>

                      {/* Debit */}
                      <td className="px-2 py-2 font-mono text-right text-emerald-400 font-bold">
                        {line.debit > 0 ? `₦${Number(line.debit).toLocaleString()}` : "—"}
                      </td>

                      {/* Credit */}
                      <td className="px-2 py-2 font-mono text-right text-amber-400 font-bold">
                        {line.credit > 0 ? `₦${Number(line.credit).toLocaleString()}` : "—"}
                      </td>

                      {/* Offset Company (TI) */}
                      <td className="px-2 py-2 font-bold text-slate-300">TI</td>

                      {/* Offset Account Type */}
                      <td className="px-2 py-2">
                        {line.offsetAccountCode ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300">
                            {line.offsetAccountType || "Ledger"}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      {/* Offset Account Code & Name */}
                      <td className="px-2 py-2 font-mono font-bold text-amber-400">
                        {line.offsetAccountCode ? (
                          <>
                            {line.offsetAccountCode}
                            <span className="block text-[10px] font-sans font-normal text-slate-400 truncate max-w-[120px]">
                              {line.offsetAccountName}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      {!isPosted && (
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveLine(idx);
                            }}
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

              {/* ── INLINE NEW LINE ROW (D365 OFFSET GRID ENTRY) ── */}
              {!isPosted && (
                <tr className="border-b bg-blue-500/5">
                  <td className="px-2 py-2 text-center">
                    <div className="w-3.5 h-3.5 mx-auto rounded-full border border-blue-500 bg-blue-500" />
                  </td>

                  {/* Date */}
                  <td className="px-2 py-2">
                    <input
                      type="date"
                      value={newLine.date}
                      onChange={(e) => setNewLine({ ...newLine, date: e.target.value })}
                      className={`p-1 text-xs rounded border outline-none w-28 ${d365.input}`}
                    />
                  </td>

                  {/* Voucher (auto) */}
                  <td className="px-2 py-2 font-mono text-slate-400 text-[10px]">
                    [Auto TI-...]
                  </td>

                  {/* Company */}
                  <td className="px-2 py-2 font-bold text-blue-400">TI</td>

                  {/* Account type dropdown (Screenshot 3) */}
                  <td className="px-2 py-2">
                    <select
                      value={newLine.accountType}
                      onChange={(e) => setNewLine({ ...newLine, accountType: e.target.value })}
                      className={`p-1 text-xs font-bold border rounded outline-none ${d365.input}`}
                    >
                      {accountTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Account search with Typeahead Lookup */}
                  <td className="px-2 py-2 relative">
                    <div className="relative">
                      <input
                        ref={accountRef}
                        type="text"
                        placeholder="Search code / name (e.g. 140120)..."
                        value={newLine.accountSearch}
                        onChange={(e) => {
                          setNewLine({ ...newLine, accountSearch: e.target.value, account: null });
                          setShowAccountDropdown(true);
                        }}
                        onFocus={() => setShowAccountDropdown(true)}
                        className={`p-1 text-xs font-mono font-bold border rounded outline-none w-36 ${d365.input}`}
                      />
                      {showAccountDropdown && (
                        <div
                          className={`absolute left-0 top-full mt-1 w-64 max-h-48 overflow-y-auto border rounded-lg z-50 ${d365.dropdown}`}
                        >
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400">
                                <th className="p-1.5">Code</th>
                                <th className="p-1.5">Account Name</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredPrimaryAccounts.length === 0 ? (
                                <tr>
                                  <td colSpan={2} className="p-2 text-center text-slate-500">
                                    No accounts match &quot;{newLine.accountSearch}&quot;
                                  </td>
                                </tr>
                              ) : (
                                filteredPrimaryAccounts.map((acc) => (
                                  <tr
                                    key={acc._id}
                                    onClick={() => {
                                      setNewLine({
                                        ...newLine,
                                        account: acc,
                                        accountSearch: acc.accountCode,
                                      });
                                      setShowAccountDropdown(false);
                                    }}
                                    className="border-b last:border-0 hover:bg-blue-600 hover:text-white cursor-pointer transition-colors"
                                  >
                                    <td className="p-1.5 font-mono font-bold">{acc.accountCode}</td>
                                    <td className="p-1.5 truncate">
                                      {acc.accountName} ({acc.category})
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Description */}
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      placeholder="Line memo..."
                      value={newLine.description}
                      onChange={(e) => setNewLine({ ...newLine, description: e.target.value })}
                      className={`p-1 text-xs border rounded outline-none w-32 ${d365.input}`}
                    />
                  </td>

                  {/* Debit */}
                  <td className="px-2 py-2">
                    <input
                      type="number"
                      placeholder="0.00"
                      value={newLine.debit}
                      onChange={(e) => setNewLine({ ...newLine, debit: e.target.value, credit: "" })}
                      className={`p-1 text-xs font-mono font-bold border rounded outline-none text-right w-24 ${d365.input}`}
                    />
                  </td>

                  {/* Credit */}
                  <td className="px-2 py-2">
                    <input
                      type="number"
                      placeholder="0.00"
                      value={newLine.credit}
                      onChange={(e) => setNewLine({ ...newLine, credit: e.target.value, debit: "" })}
                      className={`p-1 text-xs font-mono font-bold border rounded outline-none text-right w-24 ${d365.input}`}
                    />
                  </td>

                  {/* Offset Company */}
                  <td className="px-2 py-2 font-bold text-blue-400">TI</td>

                  {/* Offset Account Type */}
                  <td className="px-2 py-2">
                    <select
                      value={newLine.offsetAccountType}
                      onChange={(e) => setNewLine({ ...newLine, offsetAccountType: e.target.value })}
                      className={`p-1 text-xs font-bold border rounded outline-none ${d365.input}`}
                    >
                      {accountTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Offset Account with Typeahead Lookup */}
                  <td className="px-2 py-2 relative">
                    <div className="relative">
                      <input
                        ref={offsetRef}
                        type="text"
                        placeholder="Offset code (e.g. 54071)..."
                        value={newLine.offsetAccountSearch}
                        onChange={(e) => {
                          setNewLine({ ...newLine, offsetAccountSearch: e.target.value, offsetAccount: null });
                          setShowOffsetDropdown(true);
                        }}
                        onFocus={() => setShowOffsetDropdown(true)}
                        className={`p-1 text-xs font-mono font-bold border rounded outline-none w-36 ${d365.input}`}
                      />
                      {showOffsetDropdown && (
                        <div
                          className={`absolute left-0 top-full mt-1 w-64 max-h-48 overflow-y-auto border rounded-lg z-50 ${d365.dropdown}`}
                        >
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400">
                                <th className="p-1.5">Code</th>
                                <th className="p-1.5">Account Name</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredOffsetAccounts.length === 0 ? (
                                <tr>
                                  <td colSpan={2} className="p-2 text-center text-slate-500">
                                    No accounts match &quot;{newLine.offsetAccountSearch}&quot;
                                  </td>
                                </tr>
                              ) : (
                                filteredOffsetAccounts.map((acc) => (
                                  <tr
                                    key={acc._id}
                                    onClick={() => {
                                      setNewLine({
                                        ...newLine,
                                        offsetAccount: acc,
                                        offsetAccountSearch: acc.accountCode,
                                      });
                                      setShowOffsetDropdown(false);
                                    }}
                                    className="border-b last:border-0 hover:bg-blue-600 hover:text-white cursor-pointer transition-colors"
                                  >
                                    <td className="p-1.5 font-mono font-bold">{acc.accountCode}</td>
                                    <td className="p-1.5 truncate">
                                      {acc.accountName} ({acc.category})
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Add Line button */}
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={handleAddLine}
                      disabled={!newLine.account || actionLoading}
                      className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all disabled:opacity-40"
                    >
                      Add
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ── 7. D365 BOTTOM DETAILS PANEL (MATCHING SCREENSHOT 2) ── */}
        <div className={`p-4 border rounded-lg ${d365.border} bg-slate-900/30 space-y-3`}>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
            {/* Account Name */}
            <div className="md:col-span-2">
              <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                Account name
              </label>
              <input
                type="text"
                readOnly
                value={
                  newLine.account
                    ? `${newLine.account.accountName} (${newLine.account.category})`
                    : currentLine
                    ? `${currentLine.accountName} (${currentLine.category})`
                    : ""
                }
                placeholder="No account selected"
                className={`w-full p-1.5 rounded text-xs border outline-none font-medium opacity-80 ${d365.input}`}
              />
            </div>

            {/* Offset Account Name */}
            <div className="md:col-span-2">
              <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                Offset account name
              </label>
              <input
                type="text"
                readOnly
                value={
                  newLine.offsetAccount
                    ? `${newLine.offsetAccount.accountName} (${newLine.offsetAccount.category})`
                    : currentLine && currentLine.offsetAccountName
                    ? `${currentLine.offsetAccountName} (${currentLine.offsetCategory})`
                    : ""
                }
                placeholder="No offset account selected"
                className={`w-full p-1.5 rounded text-xs border outline-none font-medium opacity-80 ${d365.input}`}
              />
            </div>

            {/* Due date */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block mb-1">
                Due date
              </label>
              <input
                type="date"
                readOnly
                value={new Date().toISOString().slice(0, 10)}
                className={`w-full p-1.5 rounded text-xs border outline-none opacity-80 ${d365.input}`}
              />
            </div>
          </div>

          {/* D365 Balance Grid (VOUCHER vs JOURNAL) */}
          <div className="pt-2 flex items-center justify-between flex-wrap gap-4 border-t border-slate-800/40">
            <div className="flex items-center gap-4 text-xs font-mono">
              <div className="border border-slate-700/60 rounded px-3 py-1.5 bg-slate-950/60">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Voucher</span>
                <span className="font-bold">
                  DEBIT: <span className="text-emerald-400">₦{effectiveDebit.toLocaleString()}</span> | CREDIT: <span className="text-amber-400">₦{effectiveCredit.toLocaleString()}</span> | BALANCE: <span className={balanceDiff > 0 ? "text-rose-400" : "text-slate-400"}>₦{balanceDiff.toLocaleString()}</span>
                </span>
              </div>

              <div className="border border-slate-700/60 rounded px-3 py-1.5 bg-slate-950/60">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Journal Total</span>
                <span className="font-bold">
                  DEBIT: <span className="text-emerald-400">₦{effectiveDebit.toLocaleString()}</span> | CREDIT: <span className="text-amber-400">₦{effectiveCredit.toLocaleString()}</span> | BALANCE: <span className={balanceDiff > 0 ? "text-rose-400" : "text-slate-400"}>₦{balanceDiff.toLocaleString()}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[10px] opacity-60 font-medium">Budget check results: Budget check not performed</span>
              {isVoucherBalanced ? (
                <span className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-black uppercase tracking-wider">
                  <CheckCircle2 size={14} /> Balanced
                </span>
              ) : (
                <span className="flex items-center gap-1.5 px-3 py-1 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-black uppercase tracking-wider">
                  <AlertCircle size={14} /> Out of balance
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── 8. IMMUTABLE SEAL NOTICE FOR POSTED VOUCHERS ── */}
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
    </div>
  );
};

export default GeneralJournal;
