import JournalEntry from '../models/JournalEntry.js';
import Account from '../models/Account.js';
import User from '../models/User.js';

// Get all journal entries / batches for current user
export const getJournalEntries = async (req, res) => {
  try {
    const userId = req.user._id;
    const entries = await JournalEntry.find({ user: userId })
      .sort({ createdAt: -1 })
      .populate('lines.account', 'accountName accountCode category');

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
      .populate('lines.account', 'accountName accountCode category balance');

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
    const voucherNumber = `VCH-${nextSeq}`;
    const batchId = userBatchId || `RS-E-${nextSeq}`;

    let totalDebit = 0;
    let totalCredit = 0;

    const formattedLines = [];
    if (Array.isArray(lines)) {
      for (const line of lines) {
        const debit = parseFloat(line.debit) || 0;
        const credit = parseFloat(line.credit) || 0;
        totalDebit += debit;
        totalCredit += credit;

        formattedLines.push({
          account: line.accountId || line.account,
          accountCode: line.accountCode,
          accountName: line.accountName,
          category: line.category,
          description: line.description || '',
          debit,
          credit,
        });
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

    const { journalType, description, entryDate, fiscalPeriod, fiscalYear, lines } = req.body;

    if (journalType) entry.journalType = journalType;
    if (description !== undefined) entry.description = description;
    if (entryDate) entry.entryDate = new Date(entryDate);
    if (fiscalPeriod) entry.fiscalPeriod = fiscalPeriod;
    if (fiscalYear) entry.fiscalYear = fiscalYear;

    if (Array.isArray(lines)) {
      let totalDebit = 0;
      let totalCredit = 0;
      const formattedLines = lines.map((line) => {
        const debit = parseFloat(line.debit) || 0;
        const credit = parseFloat(line.credit) || 0;
        totalDebit += debit;
        totalCredit += credit;
        return {
          account: line.accountId || line.account,
          accountCode: line.accountCode,
          accountName: line.accountName,
          category: line.category,
          description: line.description || '',
          debit,
          credit,
        };
      });

      entry.lines = formattedLines;
      entry.totalDebit = totalDebit;
      entry.totalCredit = totalCredit;
    }

    await entry.save();
    res.status(200).json(entry);
  } catch (error) {
    console.error("Update Journal Error:", error.message);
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

// POST TO GENERAL LEDGER (Dynamics 365 Engine)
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

    if (!entry.lines || entry.lines.length < 2) {
      return res.status(400).json({ message: "Double-entry rules require at least two lines (Debit and Credit)." });
    }

    // Mathematical balance check: Total Debit must equal Total Credit
    const diff = Math.abs(entry.totalDebit - entry.totalCredit);
    if (diff > 0.01) {
      return res.status(400).json({
        message: `Voucher is out of balance by ₦${diff.toFixed(2)}. Debits (₦${entry.totalDebit}) must equal Credits (₦${entry.totalCredit}).`,
      });
    }

    // Check System Lock or Fiscal Restrictions
    const user = await User.findById(userId);
    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: "Ledger posting suspended: Node system lock is active." });
    }

    // Apply double-entry posting rules to each account balance
    for (const line of entry.lines) {
      const account = await Account.findOne({ _id: line.account, user: userId });
      if (!account) {
        return res.status(404).json({ message: `Account code ${line.accountCode} not found in Chart of Accounts.` });
      }

      const debit = Number(line.debit) || 0;
      const credit = Number(line.credit) || 0;

      // Dynamics 365 Standard Balance Impact
      switch (account.category) {
        case 'Asset': // Debits increase Assets (e.g. cash received), Credits decrease
          account.balance = (account.balance || 0) + (debit - credit);
          break;
        case 'Liability': // Credits increase Liabilities (e.g. debt incurred), Debits decrease
          account.balance = (account.balance || 0) + (credit - debit);
          break;
        case 'Equity': // Credits increase Equity, Debits decrease
          account.balance = (account.balance || 0) + (credit - debit);
          break;
        case 'Revenue': // Credits increase Revenue (Income earned), Debits decrease
          account.balance = (account.balance || 0) + (credit - debit);
          break;
        case 'Expense': // Debits increase Expense (Money spent), Credits decrease
          account.balance = (account.balance || 0) + (debit - credit);
          break;
        default:
          account.balance = (account.balance || 0) + (debit - credit);
      }

      await account.save();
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
