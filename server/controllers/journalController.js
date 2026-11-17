import JournalEntry from '../models/JournalEntry.js';
import Account from '../models/Account.js';
import User from '../models/User.js';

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

// Helper to format line object
const formatLineObject = (line) => {
  const debit = parseFloat(line.debit) || 0;
  const credit = parseFloat(line.credit) || 0;
  return {
    date: line.date ? new Date(line.date) : new Date(),
    voucherLineNumber: line.voucherLineNumber || '',
    company: line.company || 'TI',
    accountType: line.accountType || 'Ledger',
    account: line.accountId || line.account,
    accountCode: line.accountCode,
    accountName: line.accountName,
    category: line.category || 'Asset',
    description: line.description || '',
    debit,
    credit,
    offsetCompany: line.offsetCompany || 'TI',
    offsetAccountType: line.offsetAccountType || 'Ledger',
    offsetAccount: line.offsetAccountId || line.offsetAccount || null,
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

    const count = await JournalEntry.countDocuments({ user: userId });
    const nextSeq = (count + 1).toString().padStart(7, '0');
    const voucherNumber = `TI-V-${nextSeq}`;
    const batchId = userBatchId || `TI-${nextSeq}`;

    let totalDebit = 0;
    let totalCredit = 0;

    const formattedLines = [];
    if (Array.isArray(lines)) {
      for (const line of lines) {
        const fmt = formatLineObject(line);
        totalDebit += fmt.debit;
        totalCredit += fmt.credit;
        formattedLines.push(fmt);
      }
    }

    const newEntry = new JournalEntry({
      user: userId,
      batchId,
      voucherNumber,
      journalType: name || journalType || 'GEN',
      description: description || '',
      entryDate: entryDate ? new Date(entryDate) : new Date(),
      fiscalPeriod: fiscalPeriod || 1,
      fiscalYear: fiscalYear || '2026-2027',
      status: 'Draft',
      modifiedBy: req.user.fullName || 'Admin',
      lines: formattedLines,
      totalDebit,
      totalCredit,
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

    if (Array.isArray(lines)) {
      let totalDebit = 0;
      let totalCredit = 0;
      const formattedLines = lines.map((line) => {
        const fmt = formatLineObject(line);
        totalDebit += fmt.debit;
        totalCredit += fmt.credit;
        return fmt;
      });

      entry.lines = formattedLines;
      entry.totalDebit = totalDebit;
      entry.totalCredit = totalCredit;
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

    // Apply balance impact for all lines and offset accounts
    for (const line of entry.lines) {
      // 1. Primary Account Impact
      const account = await Account.findOne({ _id: line.account, user: userId });
      if (!account) {
        return res.status(404).json({ message: `Account code ${line.accountCode} not found in Chart of Accounts.` });
      }
      const debit = Number(line.debit) || 0;
      const credit = Number(line.credit) || 0;
      applyBalanceImpact(account, debit, credit);
      await account.save();

      // 2. Offset Account Impact (if configured)
      if (line.offsetAccount || line.offsetAccountCode) {
        const offsetAccQuery = line.offsetAccount
          ? { _id: line.offsetAccount, user: userId }
          : { accountCode: line.offsetAccountCode, user: userId };

        const offsetAccount = await Account.findOne(offsetAccQuery);
        if (offsetAccount) {
          // Offset receives the mirror opposite: if primary has debit, offset has credit; and vice versa
          const offsetDebit = credit;
          const offsetCredit = debit;
          applyBalanceImpact(offsetAccount, offsetDebit, offsetCredit);
          await offsetAccount.save();
        }
      }
    }

    // Mark as posted and seal the record
    entry.status = 'Posted';
    entry.postedAt = new Date();
    await entry.save();

    res.status(200).json({
      message: `Voucher ${entry.voucherNumber} successfully posted to General Ledger.`,
      entry,
    });
  } catch (error) {
    console.error("Posting Engine Error:", error.message);
    res.status(500).json({ message: "Failed to post voucher to General Ledger." });
  }
};
