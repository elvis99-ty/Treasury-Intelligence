import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import API from "../api/axios";
import * as XLSX from "xlsx";
import LoadingScreen from "../components/LoadingScreen";
import ConfirmDialog from "../components/ConfirmDialog";
import Pagination from "../components/Pagination";
import {
  Save,
  Plus,
  Trash2,
  ArrowLeft,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ShieldCheck,
  ChevronDown,
  Lock,
  Search,
  Check,
  X,
  RotateCcw,
  ArrowRight,
  Send,
  Layers,
  Info,
} from "lucide-react";

// Treasury Intelligence Journal Types Catalog
const JOURNAL_TYPES = [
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

// Category styling badges (restrained institutional neutral)
const CATEGORY_STYLES = {
  Asset: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  Liability: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  Equity: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  Revenue: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  Expense: "bg-slate-500/10 text-slate-400 border-slate-500/20",
};

// Infer accountType enum value for backend schema compatibility
const inferAccountType = (acc) => {
  if (!acc) return "Ledger";
  const code = String(acc.accountCode || "");
  if (code.startsWith("14")) return "Bank";
  if (code.startsWith("17")) return "Customer";
  if (code.startsWith("21") || code.startsWith("23")) return "Vendor";
  return "Ledger";
};

// Calculate projected account balance after posting a debit/credit
const computeProjectedBalance = (account, debit = 0, credit = 0) => {
  if (!account) return 0;
  const current = Number(account.balance) || 0;
  const d = Number(debit) || 0;
  const c = Number(credit) || 0;
  switch (account.category) {
    case "Asset":
    case "Expense":
      return current + (d - c);
    case "Liability":
    case "Equity":
    case "Revenue":
      return current + (c - d);
    default:
      return current + (d - c);
  }
};

// Extract string ID safely whether raw or populated object
const getRefId = (val) => {
  if (!val) return null;
  if (typeof val === "object" && val._id) return val._id;
  return val;
};

const formatCurrency = (val, hidden = false) => {
  if (hidden) return "••••••";
  return `₦${(Number(val) || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

// Viewport-safe portal dropdown so combobox menus NEVER get clipped by overflow-x-auto tables
const PortalDropdown = ({ anchorEl, align = "left", className = "", children }) => {
  const [coords, setCoords] = useState(null);

  useEffect(() => {
    if (!anchorEl) return;
    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(320, vw - 24);
      const maxHeight = 256;

      let left = align === "right" ? rect.right - width : rect.left;
      left = Math.max(12, Math.min(left, vw - width - 12));

      const spaceBelow = vh - rect.bottom - 12;
      const openAbove = spaceBelow < 180 && rect.top > spaceBelow;
      const top = openAbove
        ? Math.max(12, rect.top - Math.min(maxHeight, rect.top - 12) - 6)
        : rect.bottom + 6;
      const clampedMaxH = openAbove
        ? Math.min(maxHeight, rect.top - 18)
        : Math.min(maxHeight, Math.max(140, spaceBelow));

      setCoords({ top, left, width, maxHeight: clampedMaxH });
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [anchorEl, align]);

  if (!anchorEl || !coords) return null;

  return createPortal(
    <div
      data-combobox
      style={{
        position: "fixed",
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        maxHeight: `${coords.maxHeight}px`,
        zIndex: 95,
      }}
      className={`overflow-y-auto rounded-xl border shadow-2xl ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};

const GeneralJournal = ({ user, setActiveTab, isDarkMode = true, balancesHidden = false }) => {
  // Two-step view: 'list' (Journal Register) | 'lines' (Journal Lines Workspace)
  const [view, setView] = useState("list");
  const [batches, setBatches] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Selected batch in register
  const [selectedBatchId, setSelectedBatchId] = useState(null);

  // List view filters
  const [statusFilter, setStatusFilter] = useState("All"); // 'All' | 'Draft' | 'Posted'
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Inline new batch creation state (Two-step flow: Step 1)
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newBatchType, setNewBatchType] = useState("");
  const [newBatchDesc, setNewBatchDesc] = useState("");
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);

  // Lines view state (Two-step flow: Step 2)
  const [workingLines, setWorkingLines] = useState([]);
  const [editingDescription, setEditingDescription] = useState("");
  const [selectedLineIndex, setSelectedLineIndex] = useState(0);
  const [openDropdown, setOpenDropdown] = useState(null); // { idx, field: 'account' | 'offset' } | null
  const [dropdownQuery, setDropdownQuery] = useState("");

  // Feedback, Pre-Posting Validation Report & unified loading overlay
  const [banner, setBanner] = useState({ type: "", text: "" });
  const [validationReport, setValidationReport] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [loadingOverlay, setLoadingOverlay] = useState(null);
  const [dialog, setDialog] = useState(null);

  useEffect(() => {
    setValidationReport(null);
  }, [selectedBatchId, view]);

  const typeInputRef = useRef(null);
  const containerRef = useRef(null);

  // Close open dropdowns on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest("[data-combobox]")) {
        setShowTypeDropdown(false);
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowTypeDropdown(false);
        setOpenDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // ── 1. DATA FETCHING ───────────────────────────────────────────────────────
  const fetchData = async (isManual = false) => {
    if (isManual) {
      setLoadingOverlay({
        message: "Synchronizing General Journal...",
        submessage: "Refreshing voucher register and Chart of Accounts balances...",
      });
    } else {
      setLoading(true);
    }
    try {
      const [journalRes, accountsRes] = await Promise.all([
        API.get("/journal"),
        API.get("/reports/accounts"),
      ]);
      const fetchedBatches = journalRes.data || [];
      const fetchedAccounts = accountsRes.data || [];
      setBatches(fetchedBatches);
      setAccounts(fetchedAccounts);

      if (fetchedBatches.length > 0 && !selectedBatchId) {
        setSelectedBatchId(fetchedBatches[0]._id);
      }
    } catch (err) {
      console.error("Failed to load journal data:", err);
      showBanner("error", "Failed to synchronize with Treasury Intelligence ledger.");
    } finally {
      setLoading(false);
      setLoadingOverlay(null);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const showBanner = (type, text) => {
    setBanner({ type, text });
  };

  // Helper: find full account object (with live balance) by id or code
  const findAccountObj = (id, code) => {
    const refId = getRefId(id);
    if (refId) {
      const byId = accounts.find((a) => String(a._id) === String(refId));
      if (byId) return byId;
    }
    if (code) {
      return accounts.find((a) => a.accountCode === code) || null;
    }
    return null;
  };

  // Next sequential batch number (mirrors backend strictly increasing logic)
  const getNextBatchNumber = () => {
    let maxSeq = batches.length;
    for (const b of batches) {
      const match = String(b.batchId || b.voucherNumber || "").match(/(\d+)$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    return `TI-${(maxSeq + 1).toString().padStart(7, "0")}`;
  };

  // Create a clean empty working line
  const createEmptyLine = (batch, rowNum = 1) => {
    const batchNum = batch?.batchId || batch?.voucherNumber || "TI-0000001";
    return {
      _tempId: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: new Date().toISOString().slice(0, 10),
      voucherLineNumber: `${batchNum}/${rowNum}`,
      accountId: null,
      accountCode: "",
      accountName: "",
      category: "",
      accountType: "Ledger",
      description: batch?.description || "",
      debit: "",
      credit: "",
      offsetAccountId: null,
      offsetAccountCode: "",
      offsetAccountName: "",
      offsetCategory: "",
      offsetAccountType: "Ledger",
    };
  };

  // Hydrate server lines into working lines
  const hydrateLines = (batch) => {
    if (batch?.lines && batch.lines.length > 0) {
      return batch.lines.map((l, idx) => ({
        _tempId: l._id || `line-${idx}`,
        date: l.date ? new Date(l.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
        voucherLineNumber: l.voucherLineNumber || `${batch.batchId || batch.voucherNumber}/${idx + 1}`,
        accountId: getRefId(l.account),
        accountCode: l.accountCode || l.account?.accountCode || "",
        accountName: l.accountName || l.account?.accountName || "",
        category: l.category || l.account?.category || "",
        accountType: l.accountType || "Ledger",
        description: l.description || "",
        debit: Number(l.debit) > 0 ? String(l.debit) : "",
        credit: Number(l.credit) > 0 ? String(l.credit) : "",
        offsetAccountId: getRefId(l.offsetAccount),
        offsetAccountCode: l.offsetAccountCode || l.offsetAccount?.accountCode || "",
        offsetAccountName: l.offsetAccountName || l.offsetAccount?.accountName || "",
        offsetCategory: l.offsetCategory || l.offsetAccount?.category || "",
        offsetAccountType: l.offsetAccountType || "Ledger",
      }));
    }
    return [createEmptyLine(batch, 1)];
  };

  // Effective double-entry totals (supports both 1-line offset & multi-line)
  const computeVoucherTotals = (lines = []) => {
    let effectiveDebit = 0;
    let effectiveCredit = 0;
    const populatedLines = lines.filter(
      (l) => l.accountCode || l.offsetAccountCode || Number(l.debit) > 0 || Number(l.credit) > 0
    );

    for (const l of populatedLines) {
      const d = Number(l.debit) || 0;
      const c = Number(l.credit) || 0;
      effectiveDebit += d;
      effectiveCredit += c;
      if (l.offsetAccountCode || l.offsetAccountId || l.offsetAccount) {
        effectiveDebit += c;
        effectiveCredit += d;
      }
    }

    const diff = Math.abs(effectiveDebit - effectiveCredit);
    const hasEnoughEntries =
      populatedLines.length >= 2 ||
      (populatedLines.length === 1 &&
        Boolean(populatedLines[0].offsetAccountCode || populatedLines[0].offsetAccountId || populatedLines[0].offsetAccount));

    const allHavePrimaryAccount = populatedLines.every((l) => Boolean(l.accountId || l.account));
    const noSelfOffset = populatedLines.every(
      (l) =>
        !(l.offsetAccountId || l.offsetAccount) ||
        String(getRefId(l.accountId || l.account)) !== String(getRefId(l.offsetAccountId || l.offsetAccount))
    );

    const isBalanced =
      populatedLines.length > 0 &&
      hasEnoughEntries &&
      allHavePrimaryAccount &&
      noSelfOffset &&
      effectiveDebit > 0 &&
      diff < 0.01;

    return {
      effectiveDebit,
      effectiveCredit,
      diff,
      isBalanced,
      populatedCount: populatedLines.length,
    };
  };

  // Current selected batch (explicitly matching selectedBatchId — never silently hijacking)
  const selectedBatch = batches.find((b) => b._id === selectedBatchId) || null;

  // Filtered batches for Register
  const filteredBatches = batches.filter((b) => {
    if (statusFilter === "Draft" && b.status === "Posted") return false;
    if (statusFilter === "Posted" && b.status !== "Posted") return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchBatch = (b.batchId || b.voucherNumber || "").toLowerCase().includes(q);
      const matchType = (b.journalType || "").toLowerCase().includes(q);
      const matchDesc = (b.description || "").toLowerCase().includes(q);
      if (!matchBatch && !matchType && !matchDesc) return false;
    }
    return true;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchQuery]);

  const paginatedBatches = filteredBatches.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // Register stats
  const draftCount = batches.filter((b) => b.status !== "Posted").length;
  const postedCount = batches.filter((b) => b.status === "Posted").length;
  const totalPostedVolume = batches
    .filter((b) => b.status === "Posted")
    .reduce((sum, b) => sum + computeVoucherTotals(b.lines || []).effectiveDebit, 0);

  // Filtered journal types for Step 1 inline combobox
  const filteredJournalTypes = JOURNAL_TYPES.filter((jt) => {
    if (!newBatchType.trim()) return true;
    const q = newBatchType.toLowerCase();
    return jt.code.toLowerCase().includes(q) || jt.name.toLowerCase().includes(q);
  });

  // Filtered accounts for Step 2 smart combobox
  const filteredAccounts = accounts.filter((acc) => {
    if (!dropdownQuery.trim()) return true;
    const q = dropdownQuery.toLowerCase();
    return (
      acc.accountCode.toLowerCase().includes(q) ||
      acc.accountName.toLowerCase().includes(q) ||
      (acc.category || "").toLowerCase().includes(q)
    );
  });

  // ── 2. STEP 1 ACTIONS: CREATE / DELETE / OPEN LINES ───────────────────────
  const handleSelectBatchType = (jt) => {
    setNewBatchType(jt.code);
    if (!newBatchDesc.trim()) {
      setNewBatchDesc(jt.name);
    }
    setShowTypeDropdown(false);
  };

  const handleCreateBatch = async () => {
    const code = newBatchType.trim().toUpperCase() || "GEN";
    const desc =
      newBatchDesc.trim() ||
      JOURNAL_TYPES.find((j) => j.code === code)?.name ||
      "General Ledger Journal";

    setActionLoading(true);
    setLoadingOverlay({
      message: "Creating Journal Batch...",
      submessage: `Assigning voucher sequence and registering ${code} draft batch...`,
    });
    try {
      const { data } = await API.post("/journal", {
        name: code,
        journalType: code,
        description: desc,
        lines: [],
      });
      setBatches((prev) => [data, ...prev]);
      setSelectedBatchId(data._id);
      setIsCreatingNew(false);
      setNewBatchType("");
      setNewBatchDesc("");
      setShowTypeDropdown(false);
      if (statusFilter === "Posted") setStatusFilter("All");
      showBanner(
        "success",
        `Journal batch ${data.batchId || data.voucherNumber} (${code}) created. Click "Open Lines" to enter transactions.`
      );
      return data;
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to create journal batch.");
      return null;
    } finally {
      setActionLoading(false);
      setLoadingOverlay(null);
    }
  };

  const handleOpenLines = async (batchOverride = null) => {
    let target = batchOverride;

    // If user clicks "Open Lines" directly while typing a new batch inline, create it first
    if (!target && isCreatingNew) {
      target = await handleCreateBatch();
      if (!target) return;
    }

    if (!target) {
      target = selectedBatch;
    }

    if (!target) {
      showBanner("error", "Please select a journal batch first, or click + New Journal.");
      return;
    }

    setLoadingOverlay({
      message: "Opening Journal Lines...",
      submessage: `Loading voucher ${target.batchId || target.voucherNumber} (${target.journalType || "GEN"})...`,
    });

    setSelectedBatchId(target._id);
    setEditingDescription(target.description || "");
    setWorkingLines(hydrateLines(target));
    setSelectedLineIndex(0);
    setOpenDropdown(null);
    setBanner({ type: "", text: "" });

    setTimeout(() => {
      setView("lines");
      setLoadingOverlay(null);
    }, 300);
  };

  const executeDeleteBatch = async (target) => {
    setActionLoading(true);
    setLoadingOverlay({
      message: "Deleting Draft Batch...",
      submessage: `Removing ${target.batchId || target.voucherNumber} from register...`,
    });
    try {
      await API.delete(`/journal/${target._id}`);
      const remaining = batches.filter((b) => b._id !== target._id);
      setBatches(remaining);
      setSelectedBatchId(remaining.length > 0 ? remaining[0]._id : null);
      showBanner("success", `Draft batch ${target.batchId || target.voucherNumber} deleted.`);
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to delete draft batch.");
    } finally {
      setActionLoading(false);
      setLoadingOverlay(null);
    }
  };

  const handleDeleteBatch = (batchOverride = null) => {
    const target = batchOverride || selectedBatch;
    if (!target) return;
    if (target.status === "Posted") {
      showBanner(
        "error",
        "Posted vouchers are locked for audit integrity. Open the voucher and click Reverse Voucher instead."
      );
      return;
    }
    const batchLabel = target.batchId || target.voucherNumber;
    setDialog({
      title: "Delete Draft Batch",
      message: `Are you sure you want to permanently remove draft batch ${batchLabel}?`,
      note: "This draft has not been posted to the General Ledger. Deleting it will discard all unsaved or saved lines inside this batch.",
      confirmText: "Delete Draft",
      variant: "danger",
      onConfirm: () => {
        setDialog(null);
        executeDeleteBatch(target);
      },
    });
  };

  // ── 3. STEP 2 ACTIONS: IN-GRID EDITING / SAVE / VALIDATE / POST / REVERSE ─
  const updateLineField = (idx, field, value) => {
    setWorkingLines((prev) => {
      const next = [...prev];
      const line = { ...next[idx], [field]: value };
      if (field === "debit" && value !== "") {
        line.credit = "";
      } else if (field === "credit" && value !== "") {
        line.debit = "";
      }
      next[idx] = line;
      return next;
    });
  };

  const selectAccountOnLine = (idx, field, acc) => {
    setWorkingLines((prev) => {
      const next = [...prev];
      if (field === "account") {
        next[idx] = {
          ...next[idx],
          accountId: acc._id,
          accountCode: acc.accountCode,
          accountName: acc.accountName,
          category: acc.category,
          accountType: inferAccountType(acc),
        };
      } else {
        next[idx] = {
          ...next[idx],
          offsetAccountId: acc._id,
          offsetAccountCode: acc.accountCode,
          offsetAccountName: acc.accountName,
          offsetCategory: acc.category,
          offsetAccountType: inferAccountType(acc),
        };
      }
      return next;
    });
    setOpenDropdown(null);
    setDropdownQuery("");
  };

  const clearOffsetAccount = (idx) => {
    setWorkingLines((prev) => {
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        offsetAccountId: null,
        offsetAccountCode: "",
        offsetAccountName: "",
        offsetCategory: "",
        offsetAccountType: "Ledger",
      };
      return next;
    });
  };

  const handleAddLine = () => {
    if (!selectedBatch || selectedBatch.status === "Posted") return;
    const nextRow = createEmptyLine(selectedBatch, workingLines.length + 1);
    setWorkingLines((prev) => [...prev, nextRow]);
    setSelectedLineIndex(workingLines.length);
  };

  const handleRemoveLine = (idx) => {
    if (!selectedBatch || selectedBatch.status === "Posted") return;
    if (workingLines.length <= 1) {
      setWorkingLines([createEmptyLine(selectedBatch, 1)]);
      setSelectedLineIndex(0);
      return;
    }
    const next = workingLines.filter((_, i) => i !== idx);
    setWorkingLines(next);
    setSelectedLineIndex(Math.min(selectedLineIndex, next.length - 1));
  };

  const serializeWorkingLines = () => {
    const populated = workingLines.filter(
      (l) => l.accountId || l.accountCode || l.offsetAccountId || Number(l.debit) > 0 || Number(l.credit) > 0
    );
    return populated.map((l, idx) => ({
      date: l.date || new Date().toISOString().slice(0, 10),
      voucherLineNumber: l.voucherLineNumber || `${selectedBatch.batchId || selectedBatch.voucherNumber}/${idx + 1}`,
      company: "TI",
      accountType: l.accountType || "Ledger",
      account: l.accountId,
      accountCode: l.accountCode,
      accountName: l.accountName,
      category: l.category || "Asset",
      description: l.description || editingDescription || selectedBatch.description || "",
      debit: parseFloat(l.debit) || 0,
      credit: parseFloat(l.credit) || 0,
      offsetCompany: "TI",
      offsetAccountType: l.offsetAccountType || "Ledger",
      offsetAccount: l.offsetAccountId || null,
      offsetAccountCode: l.offsetAccountCode || "",
      offsetAccountName: l.offsetAccountName || "",
      offsetCategory: l.offsetCategory || "",
    }));
  };

  const handleSaveDraft = async () => {
    if (!selectedBatch || selectedBatch.status === "Posted") return;

    const payloadLines = serializeWorkingLines();
    for (let i = 0; i < payloadLines.length; i++) {
      if (!payloadLines[i].account) {
        showBanner("error", `Line ${i + 1}: Please select an Account from the dropdown before saving.`);
        return;
      }
      if (
        payloadLines[i].offsetAccount &&
        String(payloadLines[i].account) === String(payloadLines[i].offsetAccount)
      ) {
        showBanner("error", `Line ${i + 1}: Primary Account and Offset Account cannot be the same.`);
        return;
      }
    }

    setActionLoading(true);
    setLoadingOverlay({
      message: "Saving Draft Voucher...",
      submessage: `Persisting lines for ${selectedBatch.batchId || selectedBatch.voucherNumber}...`,
    });

    try {
      const { data } = await API.put(`/journal/${selectedBatch._id}`, {
        description: editingDescription,
        lines: payloadLines,
      });
      setBatches((prev) => prev.map((b) => (b._id === data._id ? data : b)));
      setWorkingLines(hydrateLines(data));
      showBanner("success", `Draft ${data.batchId || data.voucherNumber} saved.`);
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to save draft voucher.");
    } finally {
      setActionLoading(false);
      setLoadingOverlay(null);
    }
  };

  const handleValidate = async () => {
    if (!selectedBatch || selectedBatch.status === "Posted") return;

    setBanner({ type: "", text: "" });
    setValidationReport(null);
    setActionLoading(true);
    setLoadingOverlay({
      message: "Running Pre-Posting Validation Checks...",
      submessage:
        "Verifying double-entry balance, open fiscal period, system lock, and active Chart of Accounts...",
    });

    try {
      const payloadLines = serializeWorkingLines();
      const firstLineDate = payloadLines[0]?.date || selectedBatch.entryDate || new Date().toISOString().split("T")[0];

      // Run real backend validation suite alongside a brief minimum visual pass so the user clearly sees checks execute
      const [res] = await Promise.all([
        API.post(`/journal/${selectedBatch._id}/validate`, {
          entryDate: firstLineDate,
          lines: payloadLines,
        }),
        new Promise((resolve) => setTimeout(resolve, 750)),
      ]);

      setValidationReport(res.data);
    } catch (err) {
      const msg = err.response?.data?.message || "Pre-posting validation failed due to a server error.";
      setValidationReport({
        passed: false,
        checkedAt: new Date().toISOString(),
        summary: "Validation could not be completed.",
        checks: [],
        errors: [msg],
        warnings: [],
      });
    } finally {
      setActionLoading(false);
      setLoadingOverlay(null);
    }
  };

  const handlePostVoucher = async () => {
    if (!selectedBatch || selectedBatch.status === "Posted") return;

    const payloadLines = serializeWorkingLines();
    if (payloadLines.length === 0) {
      showBanner("error", "Cannot post an empty voucher.");
      return;
    }

    for (let i = 0; i < payloadLines.length; i++) {
      if (!payloadLines[i].account) {
        showBanner("error", `Line ${i + 1}: Please select an Account from the dropdown.`);
        return;
      }
      if (
        payloadLines[i].offsetAccount &&
        String(payloadLines[i].account) === String(payloadLines[i].offsetAccount)
      ) {
        showBanner("error", `Line ${i + 1}: Account and Offset Account cannot be the same.`);
        return;
      }
    }

    const { isBalanced, diff } = computeVoucherTotals(workingLines);
    if (!isBalanced) {
      showBanner("error", `Cannot post: Voucher is out of balance by ${formatCurrency(diff)}.`);
      return;
    }

    setActionLoading(true);
    setLoadingOverlay({
      message: "Posting Voucher to General Ledger...",
      submessage: "Validating double-entry equilibrium, updating account balances, and sealing audit record...",
    });

    try {
      // 1. Persist latest working lines and description
      await API.put(`/journal/${selectedBatch._id}`, {
        description: editingDescription,
        lines: payloadLines,
      });

      // 2. Post to General Ledger
      const { data } = await API.post(`/journal/${selectedBatch._id}/post`);

      // 3. Refresh accounts so live balances reflect the post immediately
      const accountsRes = await API.get("/reports/accounts");
      setAccounts(accountsRes.data || []);

      setValidationReport(null);
      setBatches((prev) => prev.map((b) => (b._id === data.entry._id ? data.entry : b)));
      setWorkingLines(hydrateLines(data.entry));
      showBanner(
        "success",
        `Voucher ${data.entry.batchId || data.entry.voucherNumber} posted to General Ledger. Account balances updated.`
      );
    } catch (err) {
      const msg = err.response?.data?.message || "Posting failed.";
      showBanner("error", msg);
      setValidationReport({
        passed: false,
        checkedAt: new Date().toISOString(),
        summary: "Posting bounced back from the General Ledger.",
        checks: [],
        errors: [msg],
        warnings: [],
      });
    } finally {
      setActionLoading(false);
      setLoadingOverlay(null);
    }
  };

  const executeReverseVoucher = async () => {
    if (!selectedBatch || selectedBatch.status !== "Posted") return;
    setActionLoading(true);
    setLoadingOverlay({
      message: "Generating Reversal Voucher...",
      submessage: "Mirroring debits and credits into an audit-safe draft batch...",
    });

    try {
      const { data } = await API.post(`/journal/${selectedBatch._id}/reverse`);
      const reversal = data.entry;
      setBatches((prev) => [reversal, ...prev]);
      setSelectedBatchId(reversal._id);
      setEditingDescription(reversal.description || "");
      setWorkingLines(hydrateLines(reversal));
      setSelectedLineIndex(0);
      showBanner("success", data.message);
    } catch (err) {
      showBanner("error", err.response?.data?.message || "Failed to generate reversal voucher.");
    } finally {
      setActionLoading(false);
      setLoadingOverlay(null);
    }
  };

  const handleReverseVoucher = () => {
    if (!selectedBatch || selectedBatch.status !== "Posted") return;
    const batchLabel = selectedBatch.batchId || selectedBatch.voucherNumber;
    setDialog({
      title: "Generate Reversal Voucher",
      message: `Create a mirrored reversing draft voucher for ${batchLabel}?`,
      note: "All debits and credits will be swapped in a new Draft batch so you can review the reversal before posting to the General Ledger.",
      confirmText: "Create Reversal",
      variant: "warning",
      onConfirm: () => {
        setDialog(null);
        executeReverseVoucher();
      },
    });
  };

  const handleBackToList = () => {
    setLoadingOverlay({
      message: "Returning to Journal Register...",
      submessage: "Refreshing batch register and balances...",
    });
    setTimeout(() => {
      setView("list");
      setOpenDropdown(null);
      setBanner({ type: "", text: "" });
      setLoadingOverlay(null);
    }, 250);
  };

  // ── 4. EXCEL EXPORTS ───────────────────────────────────────────────────────
  const exportRegisterToExcel = () => {
    setLoadingOverlay({
      message: "Exporting Journal Register...",
      submessage: "Generating Excel workbook (.xlsx)...",
    });
    setTimeout(() => {
      try {
        const rows = [
          ["Treasury Intelligence — General Journal Register"],
          [`Exported: ${new Date().toLocaleDateString("en-NG")}`],
          [],
          ["Batch #", "Type", "Description", "Total Amount (NGN)", "Status", "Date", "Modified By"],
          ...filteredBatches.map((b) => [
            b.batchId || b.voucherNumber,
            b.journalType || "GEN",
            b.description || "",
            computeVoucherTotals(b.lines || []).effectiveDebit,
            b.status,
            new Date(b.postedAt || b.entryDate || b.createdAt).toLocaleDateString("en-NG"),
            b.modifiedBy || "Admin",
          ]),
        ];
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Journal Register");
        XLSX.writeFile(wb, `Treasury_Journal_Register_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } finally {
        setLoadingOverlay(null);
      }
    }, 300);
  };

  const exportLinesToExcel = () => {
    if (!selectedBatch) return;
    setLoadingOverlay({
      message: "Exporting Voucher Lines...",
      submessage: `Formatting ${selectedBatch.batchId || selectedBatch.voucherNumber} to Excel...`,
    });
    setTimeout(() => {
      try {
        const totals = computeVoucherTotals(workingLines);
        const rows = [
          ["Treasury Intelligence — Journal Voucher"],
          [`Batch: ${selectedBatch.batchId || selectedBatch.voucherNumber} | Type: ${selectedBatch.journalType}`],
          [`Description: ${editingDescription || selectedBatch.description}`],
          [`Status: ${selectedBatch.status}`],
          [],
          ["Date", "Account Code", "Account Name", "Description", "Debit (NGN)", "Credit (NGN)", "Offset Code", "Offset Name"],
          ...workingLines.map((l) => [
            l.date,
            l.accountCode,
            l.accountName,
            l.description,
            Number(l.debit) || 0,
            Number(l.credit) || 0,
            l.offsetAccountCode || "",
            l.offsetAccountName || "",
          ]),
          [],
          ["TOTALS", "", "", "", totals.effectiveDebit, totals.effectiveCredit],
        ];
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Voucher Lines");
        XLSX.writeFile(wb, `${selectedBatch.batchId || selectedBatch.voucherNumber}.xlsx`);
      } finally {
        setLoadingOverlay(null);
      }
    }, 300);
  };

  // ── 5. THEME TOKENS (NATIVE TREASURY INTELLIGENCE PALETTE) ─────────────────
  const ui = {
    card: isDarkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200 shadow-sm",
    cardSoft: isDarkMode ? "bg-slate-900/60 border-slate-800/80" : "bg-slate-50 border-slate-200",
    border: isDarkMode ? "border-slate-800" : "border-slate-200",
    headerRow: isDarkMode ? "bg-slate-950/70 text-slate-400" : "bg-slate-50 text-slate-500",
    rowHover: isDarkMode ? "hover:bg-slate-800/50" : "hover:bg-slate-50",
    rowSelected: isDarkMode
      ? "bg-slate-800/70 border-l-2 border-l-blue-500"
      : "bg-slate-100 border-l-2 border-l-blue-600",
    input: isDarkMode
      ? "bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-600 focus:border-blue-500"
      : "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500",
    dropdown: isDarkMode
      ? "bg-slate-900 border-slate-700 text-slate-100 shadow-2xl shadow-black/60"
      : "bg-white border-slate-200 text-slate-900 shadow-xl",
    subText: isDarkMode ? "text-slate-400" : "text-slate-500",
    title: isDarkMode ? "text-white" : "text-slate-900",
    btnSecondary: isDarkMode
      ? "bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200"
      : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700",
  };

  if (loading && batches.length === 0) {
    return (
      <LoadingScreen
        message="Loading General Journal..."
        submessage="Synchronizing voucher batches and Chart of Accounts..."
      />
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 1: JOURNAL REGISTER (BATCH LIST)
  // ═══════════════════════════════════════════════════════════════════════════
  if (view === "list") {
    return (
      <div ref={containerRef} className="space-y-6 animate-in fade-in duration-300">
        {loadingOverlay && (
          <LoadingScreen message={loadingOverlay.message} submessage={loadingOverlay.submessage} />
        )}
        <ConfirmDialog
          open={Boolean(dialog)}
          title={dialog?.title}
          message={dialog?.message}
          note={dialog?.note}
          confirmText={dialog?.confirmText}
          variant={dialog?.variant}
          isDarkMode={isDarkMode}
          onConfirm={dialog?.onConfirm}
          onCancel={() => setDialog(null)}
        />

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
              <Layers size={13} />
              <span>General Ledger • Double-Entry Core</span>
            </div>
            <h1 className={`text-2xl font-black tracking-tight mt-1 ${ui.title}`}>
              General Journal
            </h1>
            <p className={`text-xs mt-1 ${ui.subText}`}>
              Create draft journal batches, open lines to balance debits &amp; credits, and post permanently to the ledger.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                setIsCreatingNew(true);
                setShowTypeDropdown(true);
                setBanner({ type: "", text: "" });
                setTimeout(() => typeInputRef.current?.focus(), 40);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white transition-all"
            >
              <Plus size={15} />
              <span>New Journal</span>
            </button>

            <button
              onClick={() => handleOpenLines()}
              disabled={!selectedBatch && !isCreatingNew}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${ui.btnSecondary}`}
            >
              <span>Open Lines</span>
              <ArrowRight size={14} />
            </button>

            <button
              onClick={() => handleDeleteBatch()}
              disabled={!selectedBatch || selectedBatch.status === "Posted"}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all disabled:opacity-35 disabled:cursor-not-allowed ${ui.btnSecondary}`}
              title="Delete selected draft batch"
            >
              <Trash2 size={14} className="text-slate-400" />
              <span>Delete</span>
            </button>

            <button
              onClick={exportRegisterToExcel}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${ui.btnSecondary}`}
              title="Export register to Excel (.xlsx)"
            >
              <FileSpreadsheet size={14} className="text-slate-400" />
              <span>Excel</span>
            </button>

            <button
              onClick={() => fetchData(true)}
              className={`p-2 rounded-xl border transition-all ${ui.btnSecondary}`}
              title="Refresh register"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className={`p-4 rounded-2xl border ${ui.card}`}>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Draft Batches</p>
            <div className="flex items-baseline justify-between mt-1">
              <p className={`text-2xl font-black ${ui.title}`}>{draftCount}</p>
              <span className={`text-[11px] ${ui.subText}`}>Unposted / Editable</span>
            </div>
          </div>

          <div className={`p-4 rounded-2xl border ${ui.card}`}>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Posted Vouchers</p>
            <div className="flex items-baseline justify-between mt-1">
              <p className={`text-2xl font-black ${ui.title}`}>{postedCount}</p>
              <span className={`text-[11px] ${ui.subText}`}>Sealed in Ledger</span>
            </div>
          </div>

          <div className={`p-4 rounded-2xl border ${ui.card}`}>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Posted Volume</p>
            <div className="flex items-baseline justify-between mt-1">
              <p className={`text-2xl font-black font-mono ${ui.title}`}>
                {formatCurrency(totalPostedVolume, balancesHidden)}
              </p>
              <span className={`text-[11px] ${ui.subText}`}>All-time debits</span>
            </div>
          </div>
        </div>

        {/* Status Feedback Banner */}
        {banner.text && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
              banner.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : "bg-rose-500/10 border-rose-500/30 text-rose-400"
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
              <span>{banner.text}</span>
            </div>
            <button onClick={() => setBanner({ type: "", text: "" })} className="opacity-60 hover:opacity-100">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Filter Bar + Register Table */}
        <div className={`rounded-2xl border overflow-visible ${ui.card}`}>
          {/* Filter & Search Toolbar */}
          <div className={`px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${ui.border}`}>
            <div className="flex items-center gap-1.5">
              {[
                { id: "All", label: `All (${batches.length})` },
                { id: "Draft", label: `Drafts (${draftCount})` },
                { id: "Posted", label: `Posted (${postedCount})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    statusFilter === pill.id
                      ? "bg-blue-600 text-white shadow-sm"
                      : `${ui.subText} hover:bg-slate-500/10`
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search batch #, type, description..."
                className={`w-full pl-9 pr-3 py-1.5 rounded-lg border text-xs outline-none ${ui.input}`}
              />
            </div>
          </div>

          {/* 8-Column Clean Fixed-Layout Table (Scrollable on Mobile, Locked on Desktop) */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] table-fixed border-collapse text-xs text-left">
              <thead>
                <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${ui.border} ${ui.headerRow}`}>
                  <th className="w-10 px-3 py-3 text-center"></th>
                  <th className="w-28 px-3 py-3">Batch #</th>
                  <th className="w-20 px-3 py-3">Type</th>
                  <th className="px-3 py-3">Description</th>
                  <th className="w-32 px-3 py-3 text-right">Total Amount</th>
                  <th className="w-24 px-3 py-3 text-center">Status</th>
                  <th className="w-28 px-3 py-3">Date</th>
                  <th className="w-28 px-3 py-3">Modified By</th>
                </tr>
              </thead>
              <tbody>
                {/* Inline New Batch Row */}
                {isCreatingNew && (
                  <tr className={`border-b ${ui.border} ${isDarkMode ? "bg-slate-800/60" : "bg-slate-100"}`}>
                    <td className="px-4 py-3 text-center">
                      <div className="w-4 h-4 mx-auto rounded-full bg-blue-600 text-white flex items-center justify-center">
                        <Plus size={10} strokeWidth={3} />
                      </div>
                    </td>

                    <td className="px-4 py-3 font-mono font-semibold text-slate-400 whitespace-nowrap">
                      {getNextBatchNumber()}
                    </td>

                    {/* Journal Type Combobox */}
                    <td className="px-4 py-3 relative" data-combobox>
                      <div className="relative flex items-center w-36">
                        <input
                          ref={typeInputRef}
                          type="text"
                          value={newBatchType}
                          placeholder="Type (e.g. BKR)"
                          onFocus={() => setShowTypeDropdown(true)}
                          onChange={(e) => {
                            setNewBatchType(e.target.value);
                            setShowTypeDropdown(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              if (showTypeDropdown && filteredJournalTypes.length > 0 && !newBatchType.trim()) {
                                handleSelectBatchType(filteredJournalTypes[0]);
                              } else {
                                handleCreateBatch();
                              }
                            }
                          }}
                          className={`w-full pr-7 px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold uppercase outline-none ${ui.input}`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowTypeDropdown((v) => !v)}
                          className="absolute right-2 text-slate-400 hover:text-blue-400"
                        >
                          <ChevronDown size={14} />
                        </button>

                        {showTypeDropdown && (
                          <PortalDropdown anchorEl={typeInputRef.current} align="left" className={ui.dropdown}>
                            <div className={`px-3 py-2 border-b text-[10px] font-bold uppercase tracking-wider sticky top-0 backdrop-blur-md ${ui.border} ${ui.headerRow}`}>
                              Select Journal Type
                            </div>
                            {filteredJournalTypes.length === 0 ? (
                              <div className={`p-3 text-xs ${ui.subText}`}>
                                Press Enter to use &quot;{newBatchType.toUpperCase()}&quot;
                              </div>
                            ) : (
                              filteredJournalTypes.map((jt) => (
                                <button
                                  type="button"
                                  key={jt.code}
                                  onClick={() => handleSelectBatchType(jt)}
                                  className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-blue-600 hover:text-white transition-colors group"
                                >
                                  <span className="font-mono font-semibold text-slate-400 group-hover:text-white">
                                    {jt.code}
                                  </span>
                                  <span className="text-[11px] opacity-80 truncate">{jt.name}</span>
                                </button>
                              ))
                            )}
                          </PortalDropdown>
                        )}
                      </div>
                    </td>

                    {/* Description Input */}
                    <td className="px-4 py-3" colSpan={2}>
                      <input
                        type="text"
                        value={newBatchDesc}
                        onChange={(e) => setNewBatchDesc(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleCreateBatch();
                        }}
                        placeholder="Enter journal description / narrative..."
                        className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${ui.input}`}
                      />
                    </td>

                    <td className="px-4 py-3 text-center">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-slate-500/10 text-amber-500 border border-slate-500/20">
                        New Draft
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap" colSpan={2}>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCreateBatch}
                          disabled={actionLoading}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all"
                        >
                          <Save size={13} />
                          <span>Save Batch</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCreatingNew(false);
                            setNewBatchType("");
                            setNewBatchDesc("");
                            setShowTypeDropdown(false);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold ${ui.btnSecondary}`}
                        >
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                )}

                {/* Existing Batch Rows */}
                {filteredBatches.length === 0 && !isCreatingNew ? (
                  <tr>
                    <td colSpan={8} className={`py-14 text-center ${ui.subText}`}>
                      <p className="font-semibold">No journal batches match your current filter.</p>
                      <p className="text-[11px] mt-1">
                        Click <span className="font-semibold">+ New Journal</span> above to start a batch.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedBatches.map((b) => {
                    const isSelected = selectedBatchId === b._id;
                    const isPosted = b.status === "Posted";
                    const batchNum = b.batchId || b.voucherNumber;
                    const totals = computeVoucherTotals(b.lines || []);
                    const displayAmount = totals.effectiveDebit || Number(b.totalDebit) || Number(b.totalCredit) || 0;

                    return (
                      <tr
                        key={b._id}
                        onClick={() => setSelectedBatchId(b._id)}
                        onDoubleClick={() => handleOpenLines(b)}
                        className={`border-b last:border-0 cursor-pointer transition-colors ${ui.border} ${
                          isSelected ? ui.rowSelected : ui.rowHover
                        }`}
                      >
                        <td className="px-3 py-3.5 text-center">
                          <div
                            className={`w-4 h-4 mx-auto rounded-full border flex items-center justify-center transition-all ${
                              isSelected
                                ? "border-blue-500 bg-blue-600 text-white"
                                : "border-slate-500/50"
                            }`}
                          >
                            {isSelected && <Check size={10} strokeWidth={3} />}
                          </div>
                        </td>

                        <td className="px-3 py-3.5 font-mono font-bold whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenLines(b);
                            }}
                            className="hover:text-blue-500 hover:underline"
                          >
                            {batchNum}
                          </button>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold border ${
                              isDarkMode
                                ? "bg-slate-800 border-slate-700 text-slate-200"
                                : "bg-slate-100 border-slate-200 text-slate-700"
                            }`}
                          >
                            {b.journalType || "GEN"}
                          </span>
                        </td>

                        <td className="px-3 py-3.5 font-medium" title={b.description || ""}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate">
                              {b.description || <span className="opacity-40 italic">No description</span>}
                            </span>
                            <span className={`text-[10px] shrink-0 ${ui.subText}`}>
                              ({(b.lines || []).length} {(b.lines || []).length === 1 ? "line" : "lines"})
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 text-right font-mono font-bold whitespace-nowrap">
                          {formatCurrency(displayAmount, balancesHidden)}
                        </td>

                        <td className="px-3 py-3.5 text-center whitespace-nowrap">
                          {isPosted ? (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-500/10 border border-slate-500/20 ${isDarkMode ? "text-emerald-500" : "text-emerald-600"}`}>
                              <Lock size={10} />
                              Posted
                            </span>
                          ) : (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-500/10 border border-slate-500/20 ${isDarkMode ? "text-amber-500" : "text-amber-600"}`}>
                              Draft
                            </span>
                          )}
                        </td>

                        <td className={`px-3 py-3.5 whitespace-nowrap ${ui.subText}`}>
                          {new Date(b.postedAt || b.entryDate || b.createdAt).toLocaleDateString("en-NG", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>

                        <td className={`px-3 py-3.5 truncate ${ui.subText}`} title={b.modifiedBy || user?.fullName || "Admin"}>
                          {b.modifiedBy || user?.fullName || "Admin"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Bar */}
          <Pagination
            currentPage={currentPage}
            totalItems={filteredBatches.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemLabel="batches"
            isDarkMode={isDarkMode}
          />
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 2: JOURNAL LINES WORKSPACE (CLEAN, FULL-WIDTH, FLEXIBLE DOUBLE-ENTRY)
  // ═══════════════════════════════════════════════════════════════════════════
  const isPosted = selectedBatch?.status === "Posted";
  const totals = computeVoucherTotals(workingLines);
  const activeLine = workingLines[selectedLineIndex] || workingLines[0] || null;
  const activePrimaryAcc = activeLine ? findAccountObj(activeLine.accountId, activeLine.accountCode) : null;
  const activeOffsetAcc = activeLine ? findAccountObj(activeLine.offsetAccountId, activeLine.offsetAccountCode) : null;
  const activeDebit = Number(activeLine?.debit) || 0;
  const activeCredit = Number(activeLine?.credit) || 0;

  return (
    <div ref={containerRef} className="space-y-6 animate-in fade-in duration-300">
      {loadingOverlay && (
        <LoadingScreen message={loadingOverlay.message} submessage={loadingOverlay.submessage} />
      )}
      <ConfirmDialog
        open={Boolean(dialog)}
        title={dialog?.title}
        message={dialog?.message}
        note={dialog?.note}
        confirmText={dialog?.confirmText}
        variant={dialog?.variant}
        isDarkMode={isDarkMode}
        onConfirm={dialog?.onConfirm}
        onCancel={() => setDialog(null)}
      />

      {/* Top Navigation & Actions Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            onClick={handleBackToList}
            className={`mt-0.5 p-2 rounded-xl border transition-all ${ui.btnSecondary}`}
            title="Back to Journal Register"
          >
            <ArrowLeft size={16} />
          </button>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm font-bold">
                {selectedBatch?.batchId || selectedBatch?.voucherNumber}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border ${
                  isDarkMode
                    ? "bg-slate-800 border-slate-700 text-slate-300"
                    : "bg-slate-100 border-slate-200 text-slate-700"
                }`}
              >
                {selectedBatch?.journalType || "GEN"}
              </span>
              {isPosted ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-500/10 text-emerald-500 border border-slate-500/20">
                  <Lock size={10} />
                  Posted • Immutable
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-500/10 text-amber-500 border border-slate-500/20">
                  Draft • Editable
                </span>
              )}
            </div>

            {isPosted ? (
              <h1 className={`text-xl font-black tracking-tight mt-1 ${ui.title}`}>
                {selectedBatch?.description || "Posted Journal Voucher"}
              </h1>
            ) : (
              <input
                type="text"
                value={editingDescription}
                onChange={(e) => setEditingDescription(e.target.value)}
                placeholder="Journal batch description..."
                className={`mt-1.5 w-full sm:w-96 px-2.5 py-1 rounded-lg border text-sm font-bold outline-none ${ui.input}`}
              />
            )}
          </div>
        </div>

        {/* Real Action Buttons (Zero Dead Buttons) */}
        <div className="flex items-center gap-2 flex-wrap">
          {!isPosted && (
            <>
              <button
                onClick={handleSaveDraft}
                disabled={actionLoading}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${ui.btnSecondary}`}
              >
                <Save size={14} className="text-slate-400" />
                <span>Save Draft</span>
              </button>

              <button
                onClick={handleValidate}
                disabled={actionLoading}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${ui.btnSecondary}`}
              >
                <CheckCircle2 size={14} className="text-slate-400" />
                <span>Validate</span>
              </button>

              <button
                onClick={handlePostVoucher}
                disabled={actionLoading || !totals.isBalanced}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                title={
                  totals.isBalanced
                    ? "Post voucher to General Ledger"
                    : "Voucher must be balanced before posting"
                }
              >
                <Send size={13} />
                <span>Post to Ledger</span>
              </button>
            </>
          )}

          {isPosted && (
            <button
              onClick={handleReverseVoucher}
              disabled={actionLoading}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${ui.btnSecondary}`}
              title="Create a mirrored Draft reversal entry to undo this posted voucher cleanly"
            >
              <RotateCcw size={14} />
              <span>Reverse Voucher</span>
            </button>
          )}

          <button
            onClick={exportLinesToExcel}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${ui.btnSecondary}`}
          >
            <FileSpreadsheet size={14} />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {banner.text && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            banner.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-rose-500/10 border-rose-500/30 text-rose-400"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{banner.text}</span>
          </div>
          <button onClick={() => setBanner({ type: "", text: "" })} className="opacity-60 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      )}

      {/* PRE-POSTING VALIDATION REPORT PANEL */}
      {validationReport && (
        <div
          className={`rounded-2xl border overflow-hidden animate-in fade-in duration-200 ${
            validationReport.passed
              ? isDarkMode
                ? "bg-slate-900/90 border-emerald-500/30"
                : "bg-white border-emerald-300 shadow-sm"
              : isDarkMode
              ? "bg-slate-900/90 border-rose-500/30"
              : "bg-white border-rose-300 shadow-sm"
          }`}
        >
          {/* Report Header */}
          <div
            className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 ${
              validationReport.passed
                ? "bg-emerald-500/10 border-emerald-500/20"
                : "bg-rose-500/10 border-rose-500/20"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {validationReport.passed ? (
                <ShieldCheck size={18} className="text-emerald-500 shrink-0" />
              ) : (
                <AlertCircle size={18} className="text-rose-500 shrink-0" />
              )}
              <div>
                <p
                  className={`text-xs font-bold uppercase tracking-wider ${
                    validationReport.passed ? "text-emerald-500" : "text-rose-500"
                  }`}
                >
                  {validationReport.passed
                    ? "All Checks Cleared — Go for Posting"
                    : `Validation Bounced Back (${validationReport.errors?.length || 1} Issue${
                        (validationReport.errors?.length || 1) > 1 ? "s" : ""
                      })`}
                </p>
                <p className={`text-[11px] mt-0.5 ${ui.subText}`}>{validationReport.summary}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {validationReport.passed && !isPosted && (
                <button
                  type="button"
                  onClick={handlePostVoucher}
                  disabled={actionLoading}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all"
                >
                  <Send size={12} />
                  Post to Ledger Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setValidationReport(null)}
                className={`p-1.5 rounded-lg transition-colors ${
                  isDarkMode ? "text-slate-400 hover:text-white hover:bg-slate-800" : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                }`}
                title="Dismiss validation report"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Check-by-Check Audit Grid */}
          {validationReport.checks?.length > 0 && (
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {validationReport.checks.map((chk) => {
                const isPass = chk.status === "pass";
                const isWarn = chk.status === "warning";
                return (
                  <div
                    key={chk.id}
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                      isPass
                        ? isDarkMode
                          ? "bg-slate-950/60 border-slate-800"
                          : "bg-slate-50 border-slate-200"
                        : isWarn
                        ? "bg-amber-500/5 border-amber-500/25"
                        : "bg-rose-500/5 border-rose-500/25"
                    }`}
                  >
                    {isPass ? (
                      <CheckCircle2 size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                    ) : isWarn ? (
                      <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={14} className="text-rose-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`font-bold text-[11px] ${ui.title}`}>{chk.label}</span>
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            isPass
                              ? "bg-emerald-500/10 text-emerald-500"
                              : isWarn
                              ? "bg-amber-500/10 text-amber-500"
                              : "bg-rose-500/10 text-rose-500"
                          }`}
                        >
                          {chk.status}
                        </span>
                      </div>
                      <p className={`text-[11px] mt-1 leading-relaxed ${isPass ? ui.subText : isWarn ? "text-amber-400" : "text-rose-400"}`}>
                        {chk.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Explicit Bounce-Back Error List (when multiple errors exist) */}
          {validationReport.errors?.length > 0 && (
            <div className={`px-5 py-3.5 border-t ${ui.border} ${isDarkMode ? "bg-slate-950/60" : "bg-rose-50/40"}`}>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-2">
                Reasons Posting Bounced Back (Fix Before Posting)
              </p>
              <ul className="space-y-1.5 text-xs text-rose-400">
                {validationReport.errors.map((errText, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono text-[10px] font-bold mt-0.5">{idx + 1}.</span>
                    <span>{errText}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Non-blocking Advisory Warnings */}
          {validationReport.warnings?.length > 0 && (
            <div className={`px-5 py-3 border-t ${ui.border} ${isDarkMode ? "bg-slate-950/40" : "bg-amber-50/40"}`}>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 mb-1.5">
                Advisory Warning (Does Not Block Posting)
              </p>
              <ul className="space-y-1 text-xs text-amber-400">
                {validationReport.warnings.map((wText, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                    <span>{wText}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Clean 8-Column Lines Grid Card (Fits 100% Desktop Width — No Horizontal Scroll) */}
      <div className={`rounded-2xl border overflow-visible ${ui.card}`}>
        {/* Sub-Toolbar */}
        <div className={`px-5 py-3 border-b flex items-center justify-between flex-wrap gap-3 ${ui.border}`}>
          <div className="flex items-center gap-3">
            {!isPosted && (
              <button
                type="button"
                onClick={handleAddLine}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all"
              >
                <Plus size={14} />
                <span>Add Line</span>
              </button>
            )}
            <span className={`text-xs ${ui.subText}`}>
              {workingLines.length} {workingLines.length === 1 ? "line" : "lines"}
            </span>
          </div>

          {!isPosted && (
            <div className={`flex items-center gap-1.5 text-[11px] ${ui.subText}`}>
              <Info size={13} className="text-slate-400 shrink-0" />
              <span>
                Use <strong className={ui.title}>Offset Account</strong> for a fast 1-line entry, or leave it blank and add multiple Debit &amp; Credit rows.
              </span>
            </div>
          )}
        </div>

        {/* Lines Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-xs text-left">
            <thead>
              <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${ui.border} ${ui.headerRow}`}>
                <th className="w-10 px-3 py-3 text-center">#</th>
                <th className="w-36 px-3 py-3">Date</th>
                <th className="px-3 py-3">Account</th>
                <th className="px-3 py-3">Description</th>
                <th className="w-32 px-3 py-3 text-right">Debit (₦)</th>
                <th className="w-32 px-3 py-3 text-right">Credit (₦)</th>
                <th className="px-3 py-3">Offset Account <span className="opacity-50 font-normal">(optional)</span></th>
                {!isPosted && <th className="w-12 px-2 py-3 text-center"></th>}
              </tr>
            </thead>
            <tbody>
              {workingLines.map((line, idx) => {
                const isActive = selectedLineIndex === idx;
                const isAccountDropdownOpen = openDropdown?.idx === idx && openDropdown?.field === "account";
                const isOffsetDropdownOpen = openDropdown?.idx === idx && openDropdown?.field === "offset";

                return (
                  <tr
                    key={line._tempId || idx}
                    onClick={() => setSelectedLineIndex(idx)}
                    className={`border-b last:border-0 transition-colors ${ui.border} ${
                      isActive ? ui.rowSelected : ui.rowHover
                    }`}
                  >
                    {/* # */}
                    <td className="px-3 py-2.5 text-center font-mono font-bold opacity-60">
                      {idx + 1}
                    </td>

                    {/* Date */}
                    <td className="px-3 py-2.5">
                      {isPosted ? (
                        <span className="font-mono">
                          {new Date(line.date).toLocaleDateString("en-NG", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      ) : (
                        <input
                          type="date"
                          value={line.date || ""}
                          onChange={(e) => updateLineField(idx, "date", e.target.value)}
                          className={`w-full px-2 py-1.5 rounded-lg border text-xs outline-none ${ui.input}`}
                        />
                      )}
                    </td>

                    {/* Primary Account Smart Combobox */}
                    <td className="px-3 py-2.5 relative min-w-[200px]" data-combobox>
                      {isPosted ? (
                        <div>
                          <span className="font-mono font-semibold text-slate-400">{line.accountCode}</span>
                          <span className={`block text-[11px] truncate ${ui.subText}`}>{line.accountName}</span>
                        </div>
                      ) : (
                        <div className="relative">
                          <div className="relative flex items-center">
                            <input
                              type="text"
                              value={
                                isAccountDropdownOpen
                                  ? dropdownQuery
                                  : line.accountCode
                                  ? `${line.accountCode} — ${line.accountName}`
                                  : ""
                              }
                              placeholder="Search code or account..."
                              onFocus={(e) => {
                                setSelectedLineIndex(idx);
                                setOpenDropdown({ idx, field: "account", anchorEl: e.currentTarget.closest("[data-combobox]") });
                                setDropdownQuery("");
                              }}
                              onChange={(e) => {
                                setDropdownQuery(e.target.value);
                                setOpenDropdown({ idx, field: "account", anchorEl: e.currentTarget.closest("[data-combobox]") });
                              }}
                              className={`w-full pr-7 px-2.5 py-1.5 rounded-lg border text-xs font-medium outline-none ${ui.input}`}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLineIndex(idx);
                                if (isAccountDropdownOpen) {
                                  setOpenDropdown(null);
                                } else {
                                  setOpenDropdown({ idx, field: "account", anchorEl: e.currentTarget.closest("[data-combobox]") });
                                  setDropdownQuery("");
                                }
                              }}
                              className="absolute right-2 text-slate-400 hover:text-blue-400"
                            >
                              <ChevronDown size={14} />
                            </button>
                          </div>

                          {isAccountDropdownOpen && (
                            <PortalDropdown anchorEl={openDropdown?.anchorEl} align="left" className={ui.dropdown}>
                              <div className={`px-3 py-2 border-b text-[10px] font-bold uppercase tracking-wider sticky top-0 backdrop-blur-md ${ui.border} ${ui.headerRow}`}>
                                Chart of Accounts ({filteredAccounts.length})
                              </div>
                              {filteredAccounts.length === 0 ? (
                                <div className={`p-3 text-xs text-center ${ui.subText}`}>
                                  No account matches &quot;{dropdownQuery}&quot;
                                </div>
                              ) : (
                                filteredAccounts.map((acc) => (
                                  <button
                                    type="button"
                                    key={acc._id}
                                    onClick={() => selectAccountOnLine(idx, "account", acc)}
                                    className="w-full px-3 py-2 text-left border-b last:border-0 border-slate-500/10 hover:bg-blue-600 hover:text-white transition-colors group"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-mono font-semibold text-slate-400 group-hover:text-white">
                                        {acc.accountCode}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border group-hover:border-white/40 group-hover:text-white group-hover:bg-white/10 ${
                                          CATEGORY_STYLES[acc.category] || ""
                                        }`}
                                      >
                                        {acc.category}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 mt-0.5">
                                      <span className="text-xs font-medium truncate">{acc.accountName}</span>
                                      <span className="font-mono text-[10px] opacity-70 shrink-0">
                                        {formatCurrency(acc.balance, balancesHidden)}
                                      </span>
                                    </div>
                                  </button>
                                ))
                              )}
                            </PortalDropdown>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Line Description */}
                    <td className="px-3 py-2.5 min-w-[160px]">
                      {isPosted ? (
                        <span className="block truncate max-w-xs">{line.description}</span>
                      ) : (
                        <input
                          type="text"
                          value={line.description || ""}
                          onChange={(e) => updateLineField(idx, "description", e.target.value)}
                          placeholder="Line memo..."
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${ui.input}`}
                        />
                      )}
                    </td>

                    {/* Debit */}
                    <td className="px-3 py-2.5">
                      {isPosted ? (
                        <span className="block text-right font-mono font-semibold">
                          {Number(line.debit) > 0 ? formatCurrency(line.debit, balancesHidden) : "—"}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.debit}
                          onChange={(e) => updateLineField(idx, "debit", e.target.value)}
                          placeholder="0.00"
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold text-right outline-none ${ui.input}`}
                        />
                      )}
                    </td>

                    {/* Credit */}
                    <td className="px-3 py-2.5">
                      {isPosted ? (
                        <span className="block text-right font-mono font-semibold text-slate-400">
                          {Number(line.credit) > 0 ? formatCurrency(line.credit, balancesHidden) : "—"}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.credit}
                          onChange={(e) => updateLineField(idx, "credit", e.target.value)}
                          placeholder="0.00"
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold text-right outline-none ${ui.input}`}
                        />
                      )}
                    </td>

                    {/* Offset Account Smart Combobox (Optional) */}
                    <td className="px-3 py-2.5 relative min-w-[200px]" data-combobox>
                      {isPosted ? (
                        line.offsetAccountCode ? (
                          <div>
                            <span className="font-mono font-semibold text-slate-400">{line.offsetAccountCode}</span>
                            <span className={`block text-[11px] truncate ${ui.subText}`}>{line.offsetAccountName}</span>
                          </div>
                        ) : (
                          <span className={`text-xs ${ui.subText}`}>—</span>
                        )
                      ) : (
                        <div className="relative">
                          <div className="relative flex items-center">
                            <input
                              type="text"
                              value={
                                isOffsetDropdownOpen
                                  ? dropdownQuery
                                  : line.offsetAccountCode
                                  ? `${line.offsetAccountCode} — ${line.offsetAccountName}`
                                  : ""
                              }
                              placeholder="Optional offset account..."
                              onFocus={(e) => {
                                setSelectedLineIndex(idx);
                                setOpenDropdown({ idx, field: "offset", anchorEl: e.currentTarget.closest("[data-combobox]") });
                                setDropdownQuery("");
                              }}
                              onChange={(e) => {
                                setDropdownQuery(e.target.value);
                                setOpenDropdown({ idx, field: "offset", anchorEl: e.currentTarget.closest("[data-combobox]") });
                              }}
                              className={`w-full pr-12 px-2.5 py-1.5 rounded-lg border text-xs font-medium outline-none ${ui.input}`}
                            />
                            <div className="absolute right-2 flex items-center gap-1">
                              {line.offsetAccountCode && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    clearOffsetAccount(idx);
                                  }}
                                  className="text-slate-400 hover:text-rose-400"
                                  title="Clear offset account"
                                >
                                  <X size={13} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedLineIndex(idx);
                                  if (isOffsetDropdownOpen) {
                                    setOpenDropdown(null);
                                  } else {
                                    setOpenDropdown({ idx, field: "offset", anchorEl: e.currentTarget.closest("[data-combobox]") });
                                    setDropdownQuery("");
                                  }
                                }}
                                className="text-slate-400 hover:text-blue-400"
                              >
                                <ChevronDown size={14} />
                              </button>
                            </div>
                          </div>

                          {isOffsetDropdownOpen && (
                            <PortalDropdown anchorEl={openDropdown?.anchorEl} align="right" className={ui.dropdown}>
                              <div className={`px-3 py-2 border-b text-[10px] font-bold uppercase tracking-wider sticky top-0 backdrop-blur-md ${ui.border} ${ui.headerRow}`}>
                                Offset Account ({filteredAccounts.length})
                              </div>
                              {filteredAccounts.length === 0 ? (
                                <div className={`p-3 text-xs text-center ${ui.subText}`}>
                                  No account matches &quot;{dropdownQuery}&quot;
                                </div>
                              ) : (
                                filteredAccounts.map((acc) => (
                                  <button
                                    type="button"
                                    key={acc._id}
                                    onClick={() => selectAccountOnLine(idx, "offset", acc)}
                                    className="w-full px-3 py-2 text-left border-b last:border-0 border-slate-500/10 hover:bg-blue-600 hover:text-white transition-colors group"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-mono font-semibold text-slate-400 group-hover:text-white">
                                        {acc.accountCode}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border group-hover:border-white/40 group-hover:text-white group-hover:bg-white/10 ${
                                          CATEGORY_STYLES[acc.category] || ""
                                        }`}
                                      >
                                        {acc.category}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 mt-0.5">
                                      <span className="text-xs font-medium truncate">{acc.accountName}</span>
                                      <span className="font-mono text-[10px] opacity-70 shrink-0">
                                        {formatCurrency(acc.balance, balancesHidden)}
                                      </span>
                                    </div>
                                  </button>
                                ))
                              )}
                            </PortalDropdown>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Remove Row */}
                    {!isPosted && (
                      <td className="px-2 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveLine(idx);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                          title="Remove line"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Equilibrium & Live Balance Impact Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Active Row Balance Impact Preview */}
        <div className={`lg:col-span-7 p-5 rounded-2xl border ${ui.card}`}>
          <p className={`text-[10px] font-bold uppercase tracking-widest mb-3 ${ui.subText}`}>
            Line {selectedLineIndex + 1} Account Impact Preview
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Primary Account Card */}
            <div className={`p-3.5 rounded-xl border ${ui.cardSoft}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${ui.subText}`}>
                  Primary Account
                </span>
                {activePrimaryAcc && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                      CATEGORY_STYLES[activePrimaryAcc.category] || ""
                    }`}
                  >
                    {activePrimaryAcc.category}
                  </span>
                )}
              </div>
              {activePrimaryAcc ? (
                <>
                  <p className={`text-sm font-bold mt-1 truncate ${ui.title}`}>
                    {activePrimaryAcc.accountCode} — {activePrimaryAcc.accountName}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs font-mono">
                    <span className={ui.subText}>
                      Current: {formatCurrency(activePrimaryAcc.balance, balancesHidden)}
                    </span>
                    {!isPosted && (activeDebit > 0 || activeCredit > 0) && (
                      <span className="font-semibold">
                        → {formatCurrency(computeProjectedBalance(activePrimaryAcc, activeDebit, activeCredit), balancesHidden)}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <p className={`text-xs mt-2 italic ${ui.subText}`}>No primary account selected</p>
              )}
            </div>

            {/* Offset Account Card */}
            <div className={`p-3.5 rounded-xl border ${ui.cardSoft}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${ui.subText}`}>
                  Offset Account
                </span>
                {activeOffsetAcc && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                      CATEGORY_STYLES[activeOffsetAcc.category] || ""
                    }`}
                  >
                    {activeOffsetAcc.category}
                  </span>
                )}
              </div>
              {activeOffsetAcc ? (
                <>
                  <p className={`text-sm font-bold mt-1 truncate ${ui.title}`}>
                    {activeOffsetAcc.accountCode} — {activeOffsetAcc.accountName}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs font-mono">
                    <span className={ui.subText}>
                      Current: {formatCurrency(activeOffsetAcc.balance, balancesHidden)}
                    </span>
                    {!isPosted && (activeDebit > 0 || activeCredit > 0) && (
                      <span className="font-semibold">
                        → {formatCurrency(computeProjectedBalance(activeOffsetAcc, activeCredit, activeDebit), balancesHidden)}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <p className={`text-xs mt-2 italic ${ui.subText}`}>
                  None (multi-line balancing mode)
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Double-Entry Equilibrium Box */}
        <div className={`lg:col-span-5 p-5 rounded-2xl border flex flex-col justify-between ${ui.card}`}>
          <div className="flex items-center justify-between">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${ui.subText}`}>
              Voucher Equilibrium
            </p>
            {totals.isBalanced ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-slate-500/10 text-emerald-500 border border-slate-500/20">
                <CheckCircle2 size={12} />
                Balanced
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-slate-500/10 text-rose-500 border border-slate-500/20">
                <AlertCircle size={12} />
                {totals.populatedCount === 0 ? "Empty" : "Out of Balance"}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 mt-4 font-mono">
            <div className={`p-3 rounded-xl border ${ui.cardSoft}`}>
              <span className={`text-[10px] font-sans font-bold uppercase block ${ui.subText}`}>Total Debit</span>
              <span className="text-sm font-bold mt-1 block">
                {formatCurrency(totals.effectiveDebit, balancesHidden)}
              </span>
            </div>
            <div className={`p-3 rounded-xl border ${ui.cardSoft}`}>
              <span className={`text-[10px] font-sans font-bold uppercase block ${ui.subText}`}>Total Credit</span>
              <span className="text-sm font-bold mt-1 block">
                {formatCurrency(totals.effectiveCredit, balancesHidden)}
              </span>
            </div>
            <div className={`p-3 rounded-xl border ${ui.cardSoft}`}>
              <span className={`text-[10px] font-sans font-bold uppercase block ${ui.subText}`}>Difference</span>
              <span
                className={`text-sm font-black mt-1 block ${
                  totals.diff > 0.01 ? "text-rose-400" : ui.title
                }`}
              >
                {formatCurrency(totals.diff, balancesHidden)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Immutable Audit Seal Notice (Posted Only) */}
      {isPosted && (
        <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/50 text-slate-300 text-xs flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Lock size={18} className="shrink-0" />
            <div>
              <p className="font-bold uppercase tracking-wider">Sealed General Ledger Voucher</p>
              <p className="opacity-80 text-[11px] mt-0.5">
                Posted on{" "}
                {selectedBatch?.postedAt
                  ? new Date(selectedBatch.postedAt).toLocaleString("en-NG")
                  : "record date"}
                . Account balances and Trial Balance have been updated. Use <strong>Reverse Voucher</strong> to post an audit-safe correction.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab("TrialBalance")}
            className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 font-bold text-xs transition-all"
          >
            View Trial Balance →
          </button>
        </div>
      )}
    </div>
  );
};

export default GeneralJournal;
