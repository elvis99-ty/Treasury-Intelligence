import JournalEntry from '../models/JournalEntry.js';
import Account from '../models/Account.js';
import User from '../models/User.js';
import Budget from '../models/Budget.js';
import { computePeriodActuals } from './budgetController.js';
import { assertPostingAllowed, resolveFiscalCoordinates } from '../utils/fiscalService.js';

// Helper to apply balance impact according to standard accounting rules
const applyBalanceImpact = (account, debit, credit) => {
  switch (account.category) {
    case 'Asset': // Debits increase Assets (e.g. cash received), Credits decrease
      account.balance = (account.balance || 0) + (debit - credit);
      break;
    case 'Liability': // Credits increase Liabilities, Debits decrease
      account.balance = (account.balance || 0) + (credit - debit);
      break;
    case 'Equity': // Credits increase Equity, Debits decrease
      account.balance = (account.balance || 0) + (credit - debit);
      break;
    case 'Revenue': // Credits increase Revenue, Debits decrease
      account.balance = (account.balance || 0) + (credit - debit);
      break;
    case 'Expense': // Debits increase Expense, Credits decrease
      account.balance = (account.balance || 0) + (debit - credit);
      break;
    default:
      account.balance = (account.balance || 0) + (debit - credit);
  }
};

// Helper to safely extract ObjectId whether raw or populated
const extractObjectId = (val) => {
  if (!val) return null;
  if (typeof val === 'object' && val._id) return val._id;
  return val;
};

// Helper to compute next strictly increasing sequence number for a user
const getNextSequenceNumber = async (userId) => {
  const entries = await JournalEntry.find({ user: userId }).select('batchId voucherNumber').lean();
  let maxSeq = entries.length;
  for (const e of entries) {
    const match = String(e.batchId || e.voucherNumber || '').match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return (maxSeq + 1).toString().padStart(7, '0');
};

// Helper to format line object
const formatLineObject = (line) => {
  const debit = parseFloat(line.debit) || 0;
  const credit = parseFloat(line.credit) || 0;
  const accountId = extractObjectId(line.accountId || line.account);
  const offsetAccountId = extractObjectId(line.offsetAccountId || line.offsetAccount);
  return {
    date: line.date ? new Date(line.date) : new Date(),
    voucherLineNumber: line.voucherLineNumber || '',
    company: line.company || 'TI',
    accountType: line.accountType || 'Ledger',
    account: accountId,
    accountCode: line.accountCode,
    accountName: line.accountName,
    category: line.category || 'Asset',
    description: line.description || '',
    debit,
    credit,
    offsetCompany: line.offsetCompany || 'TI',
    offsetAccountType: line.offsetAccountType || 'Ledger',
    offsetAccount: offsetAccountId || null,
    offsetAccountCode: line.offsetAccountCode || '',
    offsetAccountName: line.offsetAccountName || '',
    offsetCategory: line.offsetCategory || '',
  };
};

// Calculate effective totals accounting for offset side
export const computeEffectiveTotals = (lines) => {
  let effectiveDebit = 0;
  let effectiveCredit = 0;
  for (const line of lines) {
    const d = Number(line.debit) || 0;
    const c = Number(line.credit) || 0;
    effectiveDebit += d;
    effectiveCredit += c;
    if (line.offsetAccountCode || line.offsetAccount) {
      // Offset gets opposite side
      effectiveDebit += c;
      effectiveCredit += d;
    }
  }
  return { effectiveDebit, effectiveCredit, diff: Math.abs(effectiveDebit - effectiveCredit) };
};

// Get all journal entries / batches for current user
export const getJournalEntries = async (req, res) => {
  try {
    const userId = req.user._id;
    const entries = await JournalEntry.find({ user: userId })
      .sort({ createdAt: -1 })
      .populate('lines.account', 'accountName accountCode category')
      .populate('lines.offsetAccount', 'accountName accountCode category');

    res.status(200).json(entries);
  } catch (error) {
    console.error("Fetch Journal Entries Error:", error.message);
    res.status(500).json({ message: "Failed to retrieve journal entries." });
  }
};

// Get a single journal entry by ID
export const getJournalEntryById = async (req, res) => {
  try {
    const userId = req.user._id;
    const entry = await JournalEntry.findOne({ _id: req.params.id, user: userId })
      .populate('lines.account', 'accountName accountCode category balance')
      .populate('lines.offsetAccount', 'accountName accountCode category balance');

    if (!entry) {
      return res.status(404).json({ message: "Journal voucher not found." });
    }

    res.status(200).json(entry);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve journal voucher." });
  }
};

// Create a new draft journal voucher
export const createJournalEntry = async (req, res) => {
  try {
    const userId = req.user._id;
    const { journalType, description, entryDate, fiscalPeriod, fiscalYear, lines, batchId: userBatchId, name } = req.body;

    const nextSeq = await getNextSequenceNumber(userId);
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = userBatchId || `TI-${nextSeq}`;

    const formattedLines = Array.isArray(lines) ? lines.map((line) => formatLineObject(line)) : [];
    const { effectiveDebit, effectiveCredit } = computeEffectiveTotals(formattedLines);
    const resolvedDate = entryDate ? new Date(entryDate) : new Date();
    const coords = resolveFiscalCoordinates(resolvedDate);

    const newEntry = new JournalEntry({
      user: userId,
      batchId,
      voucherNumber,
      journalType: name || journalType || 'GEN',
      description: description || '',
      entryDate: resolvedDate,
      fiscalPeriod: fiscalPeriod || coords.fiscalPeriod,
      fiscalYear: fiscalYear || coords.fiscalYear,
      status: 'Draft',
      modifiedBy: req.user.fullName || 'Admin',
      lines: formattedLines,
      totalDebit: effectiveDebit,
      totalCredit: effectiveCredit,
    });

    await newEntry.save();
    res.status(201).json(newEntry);
  } catch (error) {
    console.error("Create Journal Error:", error.message);
    res.status(500).json({ message: "Failed to initialize journal voucher." });
  }
};

// Update an existing draft voucher
export const updateJournalEntry = async (req, res) => {
  try {
    const userId = req.user._id;
    const entry = await JournalEntry.findOne({ _id: req.params.id, user: userId });

    if (!entry) {
      return res.status(404).json({ message: "Voucher not found." });
    }

    if (entry.status === 'Posted') {
      return res.status(400).json({ message: "Posted vouchers are immutable and cannot be edited." });
    }

    const { journalType, description, entryDate, fiscalPeriod, fiscalYear, lines, name } = req.body;

    if (name || journalType) entry.journalType = name || journalType;
    if (description !== undefined) entry.description = description;
    if (entryDate) entry.entryDate = new Date(entryDate);
    if (fiscalPeriod) entry.fiscalPeriod = fiscalPeriod;
    if (fiscalYear) entry.fiscalYear = fiscalYear;
    entry.modifiedBy = req.user.fullName || entry.modifiedBy || 'Admin';

    if (Array.isArray(lines)) {
      // Validate lines that have an amount also have a valid primary account
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        const accId = extractObjectId(l.accountId || l.account);
        if (!accId || !l.accountCode) {
          return res.status(400).json({
            message: `Line ${i + 1} is missing a valid primary account. Please select an account from the list.`,
          });
        }
      }

      const formattedLines = lines.map((line) => formatLineObject(line));
      const { effectiveDebit, effectiveCredit } = computeEffectiveTotals(formattedLines);

      entry.lines = formattedLines;
      entry.totalDebit = effectiveDebit;
      entry.totalCredit = effectiveCredit;
    }

    await entry.save();
    res.status(200).json(entry);
  } catch (error) {
    console.error("Update Voucher Error:", error.message);
    res.status(500).json({ message: "Failed to update voucher." });
  }
};

// Delete a draft voucher
export const deleteJournalEntry = async (req, res) => {
  try {
    const userId = req.user._id;
    const entry = await JournalEntry.findOne({ _id: req.params.id, user: userId });

    if (!entry) {
      return res.status(404).json({ message: "Voucher not found." });
    }

    if (entry.status === 'Posted') {
      return res.status(400).json({ message: "Posted vouchers cannot be deleted (Audit Trail Rule)." });
    }

    await JournalEntry.deleteOne({ _id: entry._id });
    res.status(200).json({ message: "Voucher deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete voucher." });
  }
};

// PRE-POSTING VALIDATION ENGINE (Runs full IFRS/GAAP & governance checks without mutating balances)
export const validateJournalEntry = async (req, res) => {
  try {
    const userId = req.user._id;
    const entry = await JournalEntry.findOne({ _id: req.params.id, user: userId }).lean();

    if (!entry) {
      return res.status(404).json({ message: "Voucher not found." });
    }

    if (entry.status === 'Posted') {
      return res.status(400).json({ message: "Voucher is already posted to the General Ledger." });
    }

    // Allow validating live unsaved working lines sent from the UI, or fall back to persisted lines
    const linesToCheck = Array.isArray(req.body?.lines) ? req.body.lines : (entry.lines || []);
    const headerDate = req.body?.entryDate ? new Date(req.body.entryDate) : (entry.entryDate || new Date());

    const checks = [];
    const errors = [];
    const warnings = [];

    // 1. GLOBAL SYSTEM LOCK CHECK
    const user = await User.findById(userId).select('nodeConfiguration').lean();
    if (user?.nodeConfiguration?.systemLock) {
      const msg = "Global System Lock is enabled in COA & Settings. Unlock the ledger before posting.";
      errors.push(msg);
      checks.push({ id: 'system-lock', label: 'Global System Lock', status: 'fail', detail: msg });
    } else {
      checks.push({
        id: 'system-lock',
        label: 'Global System Lock',
        status: 'pass',
        detail: 'Ledger is unlocked and accepting new postings.',
      });
    }

    // 2. LINE INTEGRITY CHECK
    const lineErrors = [];
    if (!linesToCheck || linesToCheck.length === 0) {
      lineErrors.push("Voucher has no journal lines. Add at least one line with an account and amount.");
    } else {
      const hasEnoughEntries =
        linesToCheck.length >= 2 ||
        (linesToCheck.length === 1 && (linesToCheck[0].offsetAccount || linesToCheck[0].offsetAccountCode));

      if (!hasEnoughEntries) {
        lineErrors.push("Double-entry requires at least 2 lines, or 1 line with an Offset Account selected.");
      }

      for (let i = 0; i < linesToCheck.length; i++) {
        const l = linesToCheck[i];
        const debit = Number(l.debit) || 0;
        const credit = Number(l.credit) || 0;

        if (!l.account && !l.accountCode) {
          lineErrors.push(`Line ${i + 1}: Primary Account is missing.`);
        }
        if (debit <= 0 && credit <= 0) {
          lineErrors.push(`Line ${i + 1}: Must have a Debit or Credit amount greater than ₦0.00.`);
        }
        if (debit > 0 && credit > 0) {
          lineErrors.push(`Line ${i + 1}: Cannot have both Debit and Credit populated on the same line.`);
        }
        if (
          (l.account && l.offsetAccount && String(l.account) === String(l.offsetAccount)) ||
          (l.accountCode && l.offsetAccountCode && String(l.accountCode) === String(l.offsetAccountCode))
        ) {
          lineErrors.push(`Line ${i + 1}: Account and Offset Account cannot be the same.`);
        }
      }
    }

    if (lineErrors.length > 0) {
      errors.push(...lineErrors);
      checks.push({
        id: 'line-integrity',
        label: 'Line Structure & Completeness',
        status: 'fail',
        detail: lineErrors[0],
        issues: lineErrors,
      });
    } else {
      checks.push({
        id: 'line-integrity',
        label: 'Line Structure & Completeness',
        status: 'pass',
        detail: `${linesToCheck.length} journal line(s) properly structured.`,
      });
    }

    // 3. DOUBLE-ENTRY EQUILIBRIUM CHECK (DEBIT = CREDIT)
    const { effectiveDebit, effectiveCredit, diff } = computeEffectiveTotals(linesToCheck || []);
    if (effectiveDebit <= 0) {
      const msg = "Total voucher value is ₦0.00. Enter valid Debit and Credit amounts.";
      errors.push(msg);
      checks.push({ id: 'double-entry', label: 'Double-Entry Balance (Dr = Cr)', status: 'fail', detail: msg });
    } else if (diff > 0.01) {
      const msg = `Out of balance by ₦${diff.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Debits (₦${effectiveDebit.toLocaleString('en-NG', { minimumFractionDigits: 2 })}) must equal Credits (₦${effectiveCredit.toLocaleString('en-NG', { minimumFractionDigits: 2 })}).`;
      errors.push(msg);
      checks.push({ id: 'double-entry', label: 'Double-Entry Balance (Dr = Cr)', status: 'fail', detail: msg });
    } else {
      checks.push({
        id: 'double-entry',
        label: 'Double-Entry Balance (Dr = Cr)',
        status: 'pass',
        detail: `Balanced: Total Debits = Total Credits (₦${effectiveDebit.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`,
      });
    }

    // 4. FISCAL PERIOD & GENERAL JOURNAL MODULE LOCK CHECK
    const periodErrors = [];
    const checkedPeriods = new Set();
    const datesToCheck = [{ label: 'Voucher Header', date: headerDate }];
    (linesToCheck || []).forEach((l, i) => {
      if (l.date) datesToCheck.push({ label: `Line ${i + 1}`, date: new Date(l.date) });
    });

    for (const item of datesToCheck) {
      const dt = new Date(item.date);
      if (Number.isNaN(dt.getTime())) {
        periodErrors.push(`${item.label}: Invalid posting date.`);
        continue;
      }
      const dateKey = dt.toISOString().slice(0, 10);
      if (checkedPeriods.has(dateKey)) continue;
      checkedPeriods.add(dateKey);

      try {
        await assertPostingAllowed(userId, dt, 'journal');
      } catch (fiscalErr) {
        periodErrors.push(`${item.label} (${dt.toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' })}): ${fiscalErr.message}`);
      }
    }

    if (periodErrors.length > 0) {
      errors.push(...periodErrors);
      checks.push({
        id: 'fiscal-period',
        label: 'Fiscal Period & Module Status',
        status: 'fail',
        detail: periodErrors[0],
        issues: periodErrors,
      });
    } else {
      checks.push({
        id: 'fiscal-period',
        label: 'Fiscal Period & Module Status',
        status: 'pass',
        detail: 'Target fiscal period is Open and General Journal module postings are allowed.',
      });
    }

    // 5. CHART OF ACCOUNTS EXISTENCE & ACTIVE STATUS CHECK + 6. BANK LIQUIDITY CHECK
    const accountErrors = [];
    const bankNetDeltas = new Map(); // accountId -> { account, delta }
    const userAccounts = await Account.find({ user: userId }).lean();
    const accById = new Map(userAccounts.map((a) => [String(a._id), a]));
    const accByCode = new Map(userAccounts.map((a) => [String(a.accountCode), a]));

    const lookupAcc = (id, code) => {
      if (id && accById.has(String(id))) return accById.get(String(id));
      if (code && accByCode.has(String(code))) return accByCode.get(String(code));
      return null;
    };

    const trackBankImpact = (acc, debit, credit) => {
      if (!acc) return;
      const code = String(acc.accountCode || '');
      if (acc.category === 'Asset' && (code.startsWith('14') || code.startsWith('10') || code.startsWith('11'))) {
        const key = String(acc._id);
        const existing = bankNetDeltas.get(key) || { account: acc, delta: 0 };
        existing.delta += debit - credit;
        bankNetDeltas.set(key, existing);
      }
    };

    for (let i = 0; i < (linesToCheck || []).length; i++) {
      const l = linesToCheck[i];
      const debit = Number(l.debit) || 0;
      const credit = Number(l.credit) || 0;

      if (l.account || l.accountCode) {
        const primaryAcc = lookupAcc(l.account, l.accountCode);
        if (!primaryAcc) {
          accountErrors.push(`Line ${i + 1}: Account (${l.accountCode || l.account}) does not exist in Chart of Accounts.`);
        } else if (primaryAcc.isActive === false) {
          accountErrors.push(`Line ${i + 1}: Account ${primaryAcc.accountCode} (${primaryAcc.accountName}) is archived and blocked from posting.`);
        } else {
          trackBankImpact(primaryAcc, debit, credit);
        }
      }

      if (l.offsetAccount || l.offsetAccountCode) {
        const offsetAcc = lookupAcc(l.offsetAccount, l.offsetAccountCode);
        if (!offsetAcc) {
          accountErrors.push(`Line ${i + 1}: Offset Account (${l.offsetAccountCode || l.offsetAccount}) does not exist in Chart of Accounts.`);
        } else if (offsetAcc.isActive === false) {
          accountErrors.push(`Line ${i + 1}: Offset Account ${offsetAcc.accountCode} (${offsetAcc.accountName}) is archived and blocked from posting.`);
        } else {
          trackBankImpact(offsetAcc, credit, debit);
        }
      }
    }

    if (accountErrors.length > 0) {
      errors.push(...accountErrors);
      checks.push({
        id: 'accounts-active',
        label: 'Chart of Accounts Verification',
        status: 'fail',
        detail: accountErrors[0],
        issues: accountErrors,
      });
    } else {
      checks.push({
        id: 'accounts-active',
        label: 'Chart of Accounts Verification',
        status: 'pass',
        detail: 'All primary and offset accounts are verified active in the Chart of Accounts.',
      });
    }

    // 6. BANK LIQUIDITY WARNING (Non-blocking advisory if a bank account would go below ₦0)
    const liquidityWarnings = [];
    for (const { account, delta } of bankNetDeltas.values()) {
      const projected = (Number(account.balance) || 0) + delta;
      if (delta < 0 && projected < -0.005) {
        const w = `${account.accountCode} (${account.accountName}) will drop below ₦0.00 after posting (projected balance: -₦${Math.abs(projected).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`;
        liquidityWarnings.push(w);
        warnings.push(w);
      }
    }

    checks.push({
      id: 'bank-liquidity',
      label: 'Bank Liquidity Check',
      status: liquidityWarnings.length > 0 ? 'warning' : 'pass',
      detail:
        liquidityWarnings.length > 0
          ? liquidityWarnings[0]
          : bankNetDeltas.size > 0
          ? 'All affected bank accounts maintain sufficient positive balance.'
          : 'No bank cash accounts affected by this voucher.',
    });

    // 7. MONTHLY EXPENSE BUDGET ADVISORY (V2 Pro / Beta / SuperAdmin — Non-blocking soft warning)
    const hasProBudgetAccess =
      req.user.role === 'superadmin' || req.user.plan === 'pro' || req.user.plan === 'beta';

    if (hasProBudgetAccess && !Number.isNaN(new Date(headerDate).getTime())) {
      const targetDt = new Date(headerDate);
      const bYear = targetDt.getFullYear();
      const bMonth = targetDt.getMonth() + 1;

      // Aggregate net expense impact of this draft voucher by accountCode
      const draftExpenseByCode = new Map();
      for (const l of linesToCheck || []) {
        const debit = Number(l.debit) || 0;
        const credit = Number(l.credit) || 0;
        const pAcc = lookupAcc(l.account, l.accountCode);
        if (pAcc && (pAcc.category === 'Expense' || String(pAcc.accountCode).startsWith('5'))) {
          const code = String(pAcc.accountCode);
          draftExpenseByCode.set(code, (draftExpenseByCode.get(code) || 0) + (debit - credit));
        }
        if (l.offsetAccount || l.offsetAccountCode) {
          const oAcc = lookupAcc(l.offsetAccount, l.offsetAccountCode);
          if (oAcc && (oAcc.category === 'Expense' || String(oAcc.accountCode).startsWith('5'))) {
            const code = String(oAcc.accountCode);
            draftExpenseByCode.set(code, (draftExpenseByCode.get(code) || 0) + (credit - debit));
          }
        }
      }

      if (draftExpenseByCode.size > 0) {
        const monthBudget = await Budget.findOne({
          user: userId,
          fiscalYear: bYear,
          month: bMonth,
          status: 'Approved',
        }).lean();
        if (monthBudget && Array.isArray(monthBudget.lines) && monthBudget.lines.length > 0) {
          const startOfMonth = new Date(Date.UTC(bYear, bMonth - 1, 1, 0, 0, 0, 0));
          const endOfMonth = new Date(Date.UTC(bYear, bMonth, 0, 23, 59, 59, 999));
          const mtdActuals = await computePeriodActuals(userId, startOfMonth, endOfMonth);
          const budgetLineMap = new Map(monthBudget.lines.map((bl) => [String(bl.accountCode), bl]));

          const budgetWarnings = [];
          for (const [code, draftDelta] of draftExpenseByCode.entries()) {
            if (draftDelta <= 0) continue;
            const bLine = budgetLineMap.get(code);
            const cap = Number(bLine?.budgetedAmount) || 0;
            if (cap <= 0) continue;

            const currentMtd = Number(mtdActuals.expenseByCode.get(code)) || 0;
            const projected = Math.round((currentMtd + draftDelta) * 100) / 100;
            if (projected > cap + 0.005) {
              const excess = Math.round((projected - cap) * 100) / 100;
              const accName = bLine.accountName || accByCode.get(code)?.accountName || code;
              const msg = `${accName} (${code}): Approved ₦${cap.toLocaleString('en-NG', { minimumFractionDigits: 2 })} — posting brings spend to ₦${projected.toLocaleString('en-NG', { minimumFractionDigits: 2 })} (+₦${excess.toLocaleString('en-NG', { minimumFractionDigits: 2 })} over budget).`;
              budgetWarnings.push(msg);
              warnings.push(msg);
            }
          }

          checks.push({
            id: 'budget-control',
            label: 'Monthly Budget Control (Advisory)',
            status: budgetWarnings.length > 0 ? 'warning' : 'pass',
            detail:
              budgetWarnings.length > 0
                ? budgetWarnings[0]
                : 'All expense lines stay within your monthly approved budget caps.',
            issues: budgetWarnings.length > 0 ? budgetWarnings : undefined,
          });
        }
      }
    }

    const passed = errors.length === 0;

    res.status(200).json({
      passed,
      checkedAt: new Date().toISOString(),
      summary: passed
        ? 'All pre-posting compliance checks cleared. Voucher is approved for posting to the General Ledger.'
        : `Validation bounced back with ${errors.length} issue${errors.length > 1 ? 's' : ''}. Resolve the errors below before posting.`,
      totals: { effectiveDebit, effectiveCredit, diff },
      checks,
      errors,
      warnings,
    });
  } catch (error) {
    console.error("Validate Voucher Error:", error.message);
    res.status(500).json({ message: "Pre-posting validation engine encountered a server error." });
  }
};

// POST TO GENERAL LEDGER (Dynamics 365 Engine with Offset Account Support)
export const postJournalEntry = async (req, res) => {
  try {
    const userId = req.user._id;
    const entry = await JournalEntry.findOne({ _id: req.params.id, user: userId });

    if (!entry) {
      return res.status(404).json({ message: "Voucher not found." });
    }

    if (entry.status === 'Posted') {
      return res.status(400).json({ message: "Voucher is already posted to the General Ledger." });
    }

    if (!entry.lines || entry.lines.length === 0) {
      return res.status(400).json({ message: "Cannot post an empty voucher. Please enter journal lines." });
    }

    // Check if voucher has enough entries:
    // A single line is valid IF it has an offset account; otherwise, at least 2 lines are required.
    const hasEnoughEntries = entry.lines.length >= 2 || (entry.lines.length === 1 && (entry.lines[0].offsetAccount || entry.lines[0].offsetAccountCode));
    if (!hasEnoughEntries) {
      return res.status(400).json({
        message: "Double-entry rules require at least two lines, or a line with a designated Offset Account.",
      });
    }

    // Compute effective totals (accounting for both primary and offset accounts)
    const { effectiveDebit, effectiveCredit, diff } = computeEffectiveTotals(entry.lines);

    if (diff > 0.01 || effectiveDebit === 0) {
      return res.status(400).json({
        message: `Voucher is out of balance by ₦${diff.toFixed(2)}. Total Debits (₦${effectiveDebit.toLocaleString()}) must equal Total Credits (₦${effectiveCredit.toLocaleString()}).`,
      });
    }

    // Check System Lock
    const user = await User.findById(userId);
    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: "Ledger posting suspended: Node system lock is active." });
    }

    // Check Fiscal Period & General Journal Module Lock for entry date and every line date
    try {
      const headerCoords = await assertPostingAllowed(userId, entry.entryDate || new Date(), 'journal');
      for (const line of entry.lines) {
        if (line.date) {
          await assertPostingAllowed(userId, line.date, 'journal');
        }
      }
      entry.fiscalYear = headerCoords.fiscalYear;
      entry.fiscalPeriod = headerCoords.fiscalPeriod;
    } catch (fiscalErr) {
      return res.status(fiscalErr.status || 403).json({ message: fiscalErr.message });
    }

    // Pre-validate ALL primary & offset accounts BEFORE mutating any balance
    const accountCache = new Map();
    const resolveAccount = async (id, code, label) => {
      const key = id ? String(id) : `code:${code}`;
      if (accountCache.has(key)) return accountCache.get(key);
      const query = id ? { _id: id, user: userId } : { accountCode: code, user: userId };
      const acc = await Account.findOne(query);
      if (!acc) {
        throw new Error(`${label} (${code || id}) not found in Chart of Accounts.`);
      }
      if (acc.isActive === false) {
        throw new Error(`${label} (${acc.accountCode} - ${acc.accountName}) is archived and cannot be posted to.`);
      }
      accountCache.set(String(acc._id), acc);
      accountCache.set(`code:${acc.accountCode}`, acc);
      return acc;
    };

    const postingPlan = [];
    for (let i = 0; i < entry.lines.length; i++) {
      const line = entry.lines[i];
      const debit = Number(line.debit) || 0;
      const credit = Number(line.credit) || 0;
      if (debit <= 0 && credit <= 0) {
        return res.status(400).json({ message: `Line ${i + 1} must have a Debit or Credit amount greater than zero.` });
      }
      if (debit > 0 && credit > 0) {
        return res.status(400).json({ message: `Line ${i + 1} cannot have both Debit and Credit populated.` });
      }

      let primaryAcc;
      try {
        primaryAcc = await resolveAccount(line.account, line.accountCode, `Line ${i + 1} Account`);
      } catch (e) {
        return res.status(404).json({ message: e.message });
      }

      let offsetAcc = null;
      if (line.offsetAccount || line.offsetAccountCode) {
        try {
          offsetAcc = await resolveAccount(line.offsetAccount, line.offsetAccountCode, `Line ${i + 1} Offset Account`);
        } catch (e) {
          return res.status(404).json({ message: e.message });
        }
        if (String(primaryAcc._id) === String(offsetAcc._id)) {
          return res.status(400).json({
            message: `Line ${i + 1}: Account and Offset Account cannot be the same (${primaryAcc.accountCode} - ${primaryAcc.accountName}).`,
          });
        }
      }

      postingPlan.push({ primaryAcc, offsetAcc, debit, credit });
    }

    // ATOMIC CLAIM: Prevents concurrent double-posting race conditions (e.g., rapid double-click / retry)
    const claimed = await JournalEntry.findOneAndUpdate(
      { _id: entry._id, user: userId, status: 'Draft' },
      {
        $set: {
          status: 'Posted',
          postedAt: new Date(),
          totalDebit: effectiveDebit,
          totalCredit: effectiveCredit,
          fiscalYear: entry.fiscalYear,
          fiscalPeriod: entry.fiscalPeriod,
          modifiedBy: req.user.fullName || entry.modifiedBy || 'Admin',
        },
      },
      { new: true }
    );

    if (!claimed) {
      return res.status(409).json({
        message: 'Voucher was already posted by another request. Duplicate posting prevented.',
      });
    }

    // Apply all balance impacts cleanly (handles multiple lines touching the same account via shared cache)
    const modifiedAccounts = new Set();
    for (const step of postingPlan) {
      applyBalanceImpact(step.primaryAcc, step.debit, step.credit);
      modifiedAccounts.add(step.primaryAcc);

      if (step.offsetAcc) {
        // Offset receives the mirror opposite
        applyBalanceImpact(step.offsetAcc, step.credit, step.debit);
        modifiedAccounts.add(step.offsetAcc);
      }
    }

    for (const acc of modifiedAccounts) {
      await acc.save();
    }

    res.status(200).json({
      message: `Voucher ${claimed.batchId || claimed.voucherNumber} successfully posted to General Ledger.`,
      entry: claimed,
    });
  } catch (error) {
    console.error("Posting Engine Error:", error.message);
    res.status(500).json({ message: "Failed to post voucher to General Ledger." });
  }
};

// REVERSE A POSTED VOUCHER (Creates a mirrored Draft reversal batch for audit-safe correction)
export const reverseJournalEntry = async (req, res) => {
  try {
    const userId = req.user._id;
    const original = await JournalEntry.findOne({ _id: req.params.id, user: userId });

    if (!original) {
      return res.status(404).json({ message: "Original voucher not found." });
    }

    if (original.status !== 'Posted') {
      return res.status(400).json({ message: "Only posted vouchers can be reversed. Draft vouchers can be edited or deleted directly." });
    }

    const nextSeq = await getNextSequenceNumber(userId);
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = `TI-${nextSeq}`;

    // Swap debit and credit on every line so posting this reversal cancels the original cleanly
    const reversedLines = (original.lines || []).map((line, idx) => ({
      date: new Date(),
      voucherLineNumber: `${batchId}/${idx + 1}`,
      company: line.company || 'TI',
      accountType: line.accountType || 'Ledger',
      account: extractObjectId(line.account),
      accountCode: line.accountCode,
      accountName: line.accountName,
      category: line.category || 'Asset',
      description: `Reversal of ${original.batchId || original.voucherNumber}: ${line.description || original.description || ''}`.trim(),
      debit: Number(line.credit) || 0,
      credit: Number(line.debit) || 0,
      offsetCompany: line.offsetCompany || 'TI',
      offsetAccountType: line.offsetAccountType || 'Ledger',
      offsetAccount: extractObjectId(line.offsetAccount) || null,
      offsetAccountCode: line.offsetAccountCode || '',
      offsetAccountName: line.offsetAccountName || '',
      offsetCategory: line.offsetCategory || '',
    }));

    const { effectiveDebit, effectiveCredit } = computeEffectiveTotals(reversedLines);

    const reversalEntry = new JournalEntry({
      user: userId,
      batchId,
      voucherNumber,
      journalType: original.journalType || 'GEN',
      description: `Reversal of ${original.batchId || original.voucherNumber} — ${original.description || ''}`.trim(),
      entryDate: new Date(),
      fiscalPeriod: new Date().getMonth() + 1,
      fiscalYear: original.fiscalYear || '2026-2027',
      status: 'Draft',
      reversingEntry: true,
      reversingDate: new Date(),
      modifiedBy: req.user.fullName || 'Admin',
      lines: reversedLines,
      totalDebit: effectiveDebit,
      totalCredit: effectiveCredit,
    });

    await reversalEntry.save();

    res.status(201).json({
      message: `Reversal draft ${batchId} created for ${original.batchId || original.voucherNumber}. Review and post to complete reversal.`,
      entry: reversalEntry,
    });
  } catch (error) {
    console.error("Reverse Voucher Error:", error.message);
    res.status(500).json({ message: "Failed to create reversal voucher." });
  }
};

// EXECUTE INTER-BANK TRANSFER (Dynamics 365 BKR Voucher)
export const executeBankTransfer = async (req, res) => {
  try {
    const userId = req.user._id;
    const { sourceAccountId, destAccountId, amount, description, entryDate, fee } = req.body;

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: "Transfer amount must be greater than zero." });
    }

    if (sourceAccountId === destAccountId) {
      return res.status(400).json({ message: "Source and destination bank accounts cannot be the same." });
    }

    const sourceAccount = await Account.findOne({ _id: sourceAccountId, user: userId });
    const destAccount = await Account.findOne({ _id: destAccountId, user: userId });

    if (!sourceAccount || !destAccount) {
      return res.status(404).json({ message: "One or both bank accounts could not be found." });
    }

    const numFee = parseFloat(fee) || 0;
    const totalRequired = numAmount + numFee;

    if ((sourceAccount.balance || 0) < totalRequired) {
      return res.status(400).json({
        message: `Insufficient funds in ${sourceAccount.accountName}. Available: ₦${(sourceAccount.balance || 0).toLocaleString()}, Required: ₦${totalRequired.toLocaleString()}`,
      });
    }

    // Check System Lock & Cash/Bank Fiscal Period Lock
    const user = await User.findById(userId);
    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: "Ledger posting suspended: Node system lock is active." });
    }
    const txDate = entryDate ? new Date(entryDate) : new Date();
    let coords;
    try {
      coords = await assertPostingAllowed(userId, txDate, 'cashBank');
    } catch (fiscalErr) {
      return res.status(fiscalErr.status || 403).json({ message: fiscalErr.message });
    }

    // Sequence voucher number
    const nextSeq = await getNextSequenceNumber(userId);
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = `TI-${nextSeq}`;

    const lines = [
      {
        date: entryDate ? new Date(entryDate) : new Date(),
        voucherLineNumber: '1.0',
        company: 'TI',
        accountType: 'Bank',
        account: destAccount._id,
        accountCode: destAccount.accountCode,
        accountName: destAccount.accountName,
        category: 'Asset',
        description: description || `Transfer in from ${sourceAccount.accountName}`,
        debit: numAmount,
        credit: 0,
        offsetCompany: 'TI',
        offsetAccountType: 'Bank',
        offsetAccount: sourceAccount._id,
        offsetAccountCode: sourceAccount.accountCode,
        offsetAccountName: sourceAccount.accountName,
        offsetCategory: 'Asset',
      },
    ];

    let totalDebit = numAmount;
    let totalCredit = 0;

    // Optional transfer fee / NIP charge (uses standard system account 510100 first)
    if (numFee > 0) {
      let feeAccount =
        (await Account.findOne({ user: userId, accountCode: '510100' })) ||
        (await Account.findOne({ user: userId, accountName: /Bank Charge/i })) ||
        (await Account.findOne({ user: userId, category: 'Expense' }));

      if (!feeAccount) {
        feeAccount = await Account.create({
          user: userId,
          accountCode: '510100',
          accountName: 'Bank Charges & Transfer Fees',
          category: 'Expense',
          balance: 0,
          isSystemAccount: true,
        });
      }

      if (feeAccount) {
        lines.push({
          date: entryDate ? new Date(entryDate) : new Date(),
          voucherLineNumber: '2.0',
          company: 'TI',
          accountType: 'Ledger',
          account: feeAccount._id,
          accountCode: feeAccount.accountCode,
          accountName: feeAccount.accountName,
          category: 'Expense',
          description: `Bank transfer fee / NIP charge (${sourceAccount.accountName})`,
          debit: numFee,
          credit: 0,
          offsetCompany: 'TI',
          offsetAccountType: 'Bank',
          offsetAccount: sourceAccount._id,
          offsetAccountCode: sourceAccount.accountCode,
          offsetAccountName: sourceAccount.accountName,
          offsetCategory: 'Asset',
        });
        totalDebit += numFee;
      }
    }

    const journalEntry = new JournalEntry({
      user: userId,
      voucherNumber,
      batchId,
      name: 'BKR',
      journalType: 'BKR',
      description: description || `Bank Transfer: ${sourceAccount.accountName} → ${destAccount.accountName}`,
      entryDate: txDate,
      fiscalPeriod: coords.fiscalPeriod,
      fiscalYear: coords.fiscalYear,
      status: 'Posted',
      postedAt: new Date(),
      modifiedBy: req.user.fullName || 'Admin',
      lines,
      totalDebit,
      totalCredit: totalDebit,
    });

    await journalEntry.save();

    // Update balances
    destAccount.balance = (destAccount.balance || 0) + numAmount;
    sourceAccount.balance = (sourceAccount.balance || 0) - totalRequired;
    await destAccount.save();
    await sourceAccount.save();

    if (numFee > 0) {
      let feeAccount = await Account.findOne({
        user: userId,
        $or: [
          { accountName: /Bank Charge/i },
          { accountCode: '500003' },
          { category: 'Expense' },
        ],
      });
      if (feeAccount) {
        feeAccount.balance = (feeAccount.balance || 0) + numFee;
        await feeAccount.save();
      }
    }

    res.status(200).json({
      message: `Bank transfer of ₦${numAmount.toLocaleString()} completed successfully.`,
      voucher: journalEntry,
      sourceAccount,
      destAccount,
    });
  } catch (error) {
    console.error("Bank Transfer Error:", error.message);
    res.status(500).json({ message: "Failed to execute bank transfer." });
  }
};

// EXECUTE CUSTOMER PAYMENT SETTLEMENT (D365 Accounts Receivable / CUST Voucher)
export const executeCustomerPayment = async (req, res) => {
  try {
    const userId = req.user._id;
    const { customerAccountId, bankAccountId, amount, description, entryDate } = req.body;

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: "Receipt amount must be greater than zero." });
    }

    const customerAccount = await Account.findOne({ _id: customerAccountId, user: userId });
    const bankAccount = await Account.findOne({ _id: bankAccountId, user: userId });

    if (!customerAccount || !bankAccount) {
      return res.status(404).json({ message: "Customer or bank account could not be found." });
    }

    // Check System Lock & Customers Fiscal Period Lock
    const user = await User.findById(userId);
    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: "Ledger posting suspended: Node system lock is active." });
    }
    const txDate = entryDate ? new Date(entryDate) : new Date();
    let coords;
    try {
      coords = await assertPostingAllowed(userId, txDate, 'customers');
    } catch (fiscalErr) {
      return res.status(fiscalErr.status || 403).json({ message: fiscalErr.message });
    }

    const nextSeq = await getNextSequenceNumber(userId);
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = `TI-${nextSeq}`;

    const lines = [
      {
        date: txDate,
        voucherLineNumber: '1.0',
        company: 'TI',
        accountType: 'Bank',
        account: bankAccount._id,
        accountCode: bankAccount.accountCode,
        accountName: bankAccount.accountName,
        category: 'Asset',
        description: description || `Payment received from customer: ${customerAccount.accountName}`,
        debit: numAmount,
        credit: 0,
        offsetCompany: 'TI',
        offsetAccountType: 'Customer',
        offsetAccount: customerAccount._id,
        offsetAccountCode: customerAccount.accountCode,
        offsetAccountName: customerAccount.accountName,
        offsetCategory: 'Asset',
      },
    ];

    const journalEntry = new JournalEntry({
      user: userId,
      voucherNumber,
      batchId,
      name: 'CUST',
      journalType: 'CUST',
      description: description || `Customer Settlement: ${customerAccount.accountName} → ${bankAccount.accountName}`,
      entryDate: txDate,
      fiscalPeriod: coords.fiscalPeriod,
      fiscalYear: coords.fiscalYear,
      status: 'Posted',
      postedAt: new Date(),
      modifiedBy: req.user.fullName || 'Admin',
      lines,
      totalDebit: numAmount,
      totalCredit: numAmount,
    });

    await journalEntry.save();

    bankAccount.balance = (bankAccount.balance || 0) + numAmount;
    customerAccount.balance = (customerAccount.balance || 0) - numAmount;
    await bankAccount.save();
    await customerAccount.save();

    res.status(200).json({
      message: `Payment receipt of ₦${numAmount.toLocaleString()} from ${customerAccount.accountName} posted successfully.`,
      voucher: journalEntry,
      customerAccount,
      bankAccount,
    });
  } catch (error) {
    console.error("Customer Payment Error:", error.message);
    res.status(500).json({ message: "Failed to record customer payment." });
  }
};

// EXECUTE VENDOR PAYMENT SETTLEMENT (D365 Accounts Payable / EXPCLM Voucher)
export const executeVendorPayment = async (req, res) => {
  try {
    const userId = req.user._id;
    const { vendorAccountId, bankAccountId, amount, description, entryDate } = req.body;

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: "Payment amount must be greater than zero." });
    }

    const vendorAccount = await Account.findOne({ _id: vendorAccountId, user: userId });
    const bankAccount = await Account.findOne({ _id: bankAccountId, user: userId });

    if (!vendorAccount || !bankAccount) {
      return res.status(404).json({ message: "Vendor or bank account could not be found." });
    }

    if ((bankAccount.balance || 0) < numAmount) {
      return res.status(400).json({
        message: `Insufficient funds in ${bankAccount.accountName}. Available: ₦${(bankAccount.balance || 0).toLocaleString()}, Payment: ₦${numAmount.toLocaleString()}`,
      });
    }

    // Check System Lock & Vendors Fiscal Period Lock
    const user = await User.findById(userId);
    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: "Ledger posting suspended: Node system lock is active." });
    }
    const txDate = entryDate ? new Date(entryDate) : new Date();
    let coords;
    try {
      coords = await assertPostingAllowed(userId, txDate, 'vendors');
    } catch (fiscalErr) {
      return res.status(fiscalErr.status || 403).json({ message: fiscalErr.message });
    }

    const nextSeq = await getNextSequenceNumber(userId);
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = `TI-${nextSeq}`;

    const lines = [
      {
        date: txDate,
        voucherLineNumber: '1.0',
        company: 'TI',
        accountType: 'Vendor',
        account: vendorAccount._id,
        accountCode: vendorAccount.accountCode,
        accountName: vendorAccount.accountName,
        category: 'Liability',
        description: description || `Payment to vendor: ${vendorAccount.accountName}`,
        debit: numAmount,
        credit: 0,
        offsetCompany: 'TI',
        offsetAccountType: 'Bank',
        offsetAccount: bankAccount._id,
        offsetAccountCode: bankAccount.accountCode,
        offsetAccountName: bankAccount.accountName,
        offsetCategory: 'Asset',
      },
    ];

    const journalEntry = new JournalEntry({
      user: userId,
      voucherNumber,
      batchId,
      name: 'EXPCLM',
      journalType: 'EXPCLM',
      description: description || `Vendor Settlement: ${vendorAccount.accountName} via ${bankAccount.accountName}`,
      entryDate: txDate,
      fiscalPeriod: coords.fiscalPeriod,
      fiscalYear: coords.fiscalYear,
      status: 'Posted',
      postedAt: new Date(),
      modifiedBy: req.user.fullName || 'Admin',
      lines,
      totalDebit: numAmount,
      totalCredit: numAmount,
    });

    await journalEntry.save();

    vendorAccount.balance = (vendorAccount.balance || 0) - numAmount;
    bankAccount.balance = (bankAccount.balance || 0) - numAmount;
    await vendorAccount.save();
    await bankAccount.save();

    res.status(200).json({
      message: `Payment of ₦${numAmount.toLocaleString()} to ${vendorAccount.accountName} posted successfully.`,
      voucher: journalEntry,
      vendorAccount,
      bankAccount,
    });
  } catch (error) {
    console.error("Vendor Payment Error:", error.message);
    res.status(500).json({ message: "Failed to record vendor payment." });
  }
};

// RECORD NEW VENDOR BILL (CREDIT PURCHASE: DR Expense / CR Vendor) OR BORROWING (DR Bank / CR Lender)
export const executeVendorBill = async (req, res) => {
  try {
    const userId = req.user._id;
    const { vendorAccountId, counterAccountId, mode = 'expense', amount, description, entryDate } = req.body;

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than zero." });
    }

    if (!['expense', 'borrowing'].includes(mode)) {
      return res.status(400).json({ message: "Invalid bill mode. Use 'expense' or 'borrowing'." });
    }

    const vendorAccount = await Account.findOne({ _id: vendorAccountId, user: userId });
    const counterAccount = await Account.findOne({ _id: counterAccountId, user: userId });

    if (!vendorAccount || !counterAccount) {
      return res.status(404).json({ message: "Vendor/Lender or offsetting account could not be found." });
    }

    if (String(vendorAccount._id) === String(counterAccount._id)) {
      return res.status(400).json({ message: "Vendor account and offsetting account cannot be the same." });
    }

    // Check System Lock & Vendors Fiscal Period Lock
    const user = await User.findById(userId);
    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: "Ledger posting suspended: Node system lock is active." });
    }
    const txDate = entryDate ? new Date(entryDate) : new Date();
    let coords;
    try {
      coords = await assertPostingAllowed(userId, txDate, 'vendors');
    } catch (fiscalErr) {
      return res.status(fiscalErr.status || 403).json({ message: fiscalErr.message });
    }

    const nextSeq = await getNextSequenceNumber(userId);
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = `TI-${nextSeq}`;
    const journalType = mode === 'borrowing' ? 'DEBT' : 'EXPCLM';

    const defaultDesc =
      mode === 'borrowing'
        ? `Loan / Borrowing from ${vendorAccount.accountName} into ${counterAccount.accountName}`
        : `Credit Purchase from ${vendorAccount.accountName} (${counterAccount.accountName})`;

    const lines = [
      {
        date: txDate,
        voucherLineNumber: '1.0',
        company: 'TI',
        accountType: mode === 'borrowing' ? 'Bank' : 'Ledger',
        account: counterAccount._id,
        accountCode: counterAccount.accountCode,
        accountName: counterAccount.accountName,
        category: counterAccount.category,
        description: description || defaultDesc,
        debit: numAmount,
        credit: 0,
        offsetCompany: 'TI',
        offsetAccountType: 'Vendor',
        offsetAccount: vendorAccount._id,
        offsetAccountCode: vendorAccount.accountCode,
        offsetAccountName: vendorAccount.accountName,
        offsetCategory: 'Liability',
      },
    ];

    const journalEntry = new JournalEntry({
      user: userId,
      voucherNumber,
      batchId,
      name: journalType,
      journalType,
      description: description || defaultDesc,
      entryDate: txDate,
      fiscalPeriod: coords.fiscalPeriod,
      fiscalYear: coords.fiscalYear,
      status: 'Posted',
      postedAt: new Date(),
      modifiedBy: req.user.fullName || 'Admin',
      lines,
      totalDebit: numAmount,
      totalCredit: numAmount,
    });

    await journalEntry.save();

    // Debit increases Asset (Bank) or Expense; Credit increases Liability (Vendor/Lender)
    applyBalanceImpact(counterAccount, numAmount, 0);
    applyBalanceImpact(vendorAccount, 0, numAmount);
    await counterAccount.save();
    await vendorAccount.save();

    res.status(200).json({
      message:
        mode === 'borrowing'
          ? `Loan of ₦${numAmount.toLocaleString()} from ${vendorAccount.accountName} into ${counterAccount.accountName} posted.`
          : `Vendor bill of ₦${numAmount.toLocaleString()} from ${vendorAccount.accountName} posted to ${counterAccount.accountName}.`,
      voucher: journalEntry,
      vendorAccount,
      counterAccount,
    });
  } catch (error) {
    console.error("Vendor Bill Error:", error.message);
    res.status(500).json({ message: "Failed to record vendor bill." });
  }
};

// RECORD NEW CUSTOMER INVOICE (DR Customer / CR Revenue) OR CASH ADVANCE/LOAN GIVEN (DR Customer / CR Bank)
export const executeCustomerCharge = async (req, res) => {
  try {
    const userId = req.user._id;
    const { customerAccountId, counterAccountId, mode = 'invoice', amount, description, entryDate } = req.body;

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than zero." });
    }

    if (!['invoice', 'advance'].includes(mode)) {
      return res.status(400).json({ message: "Invalid charge mode. Use 'invoice' or 'advance'." });
    }

    const customerAccount = await Account.findOne({ _id: customerAccountId, user: userId });
    const counterAccount = await Account.findOne({ _id: counterAccountId, user: userId });

    if (!customerAccount || !counterAccount) {
      return res.status(404).json({ message: "Customer or offsetting account could not be found." });
    }

    if (String(customerAccount._id) === String(counterAccount._id)) {
      return res.status(400).json({ message: "Customer account and offsetting account cannot be the same." });
    }

    if (mode === 'advance' && (counterAccount.balance || 0) < numAmount) {
      return res.status(400).json({
        message: `Insufficient funds in ${counterAccount.accountName}. Available: ₦${(counterAccount.balance || 0).toLocaleString()}, Required: ₦${numAmount.toLocaleString()}`,
      });
    }

    // Check System Lock & Customers Fiscal Period Lock
    const user = await User.findById(userId);
    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: "Ledger posting suspended: Node system lock is active." });
    }
    const txDate = entryDate ? new Date(entryDate) : new Date();
    let coords;
    try {
      coords = await assertPostingAllowed(userId, txDate, 'customers');
    } catch (fiscalErr) {
      return res.status(fiscalErr.status || 403).json({ message: fiscalErr.message });
    }

    const nextSeq = await getNextSequenceNumber(userId);
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = `TI-${nextSeq}`;
    const journalType = mode === 'advance' ? 'DEBT' : 'CUST';

    const defaultDesc =
      mode === 'advance'
        ? `Cash Advance / Loan given to ${customerAccount.accountName} via ${counterAccount.accountName}`
        : `Invoice billed to ${customerAccount.accountName} (${counterAccount.accountName})`;

    const lines = [
      {
        date: txDate,
        voucherLineNumber: '1.0',
        company: 'TI',
        accountType: 'Customer',
        account: customerAccount._id,
        accountCode: customerAccount.accountCode,
        accountName: customerAccount.accountName,
        category: 'Asset',
        description: description || defaultDesc,
        debit: numAmount,
        credit: 0,
        offsetCompany: 'TI',
        offsetAccountType: mode === 'advance' ? 'Bank' : 'Ledger',
        offsetAccount: counterAccount._id,
        offsetAccountCode: counterAccount.accountCode,
        offsetAccountName: counterAccount.accountName,
        offsetCategory: counterAccount.category,
      },
    ];

    const journalEntry = new JournalEntry({
      user: userId,
      voucherNumber,
      batchId,
      name: journalType,
      journalType,
      description: description || defaultDesc,
      entryDate: txDate,
      fiscalPeriod: coords.fiscalPeriod,
      fiscalYear: coords.fiscalYear,
      status: 'Posted',
      postedAt: new Date(),
      modifiedBy: req.user.fullName || 'Admin',
      lines,
      totalDebit: numAmount,
      totalCredit: numAmount,
    });

    await journalEntry.save();

    // Debit increases Customer Receivable (Asset); Credit increases Revenue OR decreases Bank (Asset)
    applyBalanceImpact(customerAccount, numAmount, 0);
    applyBalanceImpact(counterAccount, 0, numAmount);
    await customerAccount.save();
    await counterAccount.save();

    res.status(200).json({
      message:
        mode === 'advance'
          ? `Loan / advance of ₦${numAmount.toLocaleString()} to ${customerAccount.accountName} via ${counterAccount.accountName} posted.`
          : `Invoice of ₦${numAmount.toLocaleString()} billed to ${customerAccount.accountName} under ${counterAccount.accountName}.`,
      voucher: journalEntry,
      customerAccount,
      counterAccount,
    });
  } catch (error) {
    console.error("Customer Charge Error:", error.message);
    res.status(500).json({ message: "Failed to record customer invoice or advance." });
  }
};
