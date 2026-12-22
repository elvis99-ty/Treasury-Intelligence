import mongoose from 'mongoose';
import Account from '../models/Account.js';
import JournalEntry from '../models/JournalEntry.js';
import BankReconciliation from '../models/BankReconciliation.js';
import User from '../models/User.js';
import { assertPostingAllowed } from '../utils/fiscalService.js';

const round2 = (n) => {
  const val = Math.round((Number(n) || 0) * 100) / 100;
  return Object.is(val, -0) ? 0 : val;
};

/**
 * Extracts every posted debit/credit leg affecting a specific bank account.
 * Each leg gets a deterministic key `${entryId}:${lineIdx}:${side}` so multi-line
 * vouchers and inter-bank transfers reconcile independently per bank.
 */
const extractBankLegs = async (userId, bankAccount) => {
  const entries = await JournalEntry.find({
    user: userId,
    status: 'Posted',
    $or: [
      { 'lines.account': bankAccount._id },
      { 'lines.offsetAccount': bankAccount._id },
      { 'lines.accountCode': bankAccount.accountCode },
      { 'lines.offsetAccountCode': bankAccount.accountCode },
    ],
  })
    .sort({ entryDate: 1, createdAt: 1 })
    .lean();

  const legs = [];
  let totalAllPostedNet = 0;

  for (const entry of entries) {
    const lines = entry.lines || [];
    lines.forEach((line, lineIdx) => {
      const isPrimary =
        (line.account && String(line.account) === String(bankAccount._id)) ||
        line.accountCode === bankAccount.accountCode;
      const isOffset =
        (line.offsetAccount && String(line.offsetAccount) === String(bankAccount._id)) ||
        line.offsetAccountCode === bankAccount.accountCode;

      if (isPrimary) {
        const debit = round2(line.debit);
        const credit = round2(line.credit);
        const net = round2(debit - credit);
        totalAllPostedNet = round2(totalAllPostedNet + net);

        legs.push({
          itemKey: `${entry._id}:${lineIdx}:P`,
          entryId: entry._id,
          voucherNumber: entry.batchId || entry.voucherNumber,
          journalType: entry.journalType || 'GEN',
          date: line.date || entry.entryDate,
          description: line.description || entry.description || 'Bank Entry',
          counterpartyCode: line.offsetAccountCode || '',
          counterpartyName: line.offsetAccountName || 'Multi-line Ledger',
          debit,
          credit,
          net,
        });
      }

      if (isOffset) {
        const debit = round2(line.credit); // Mirror opposite for offset leg
        const credit = round2(line.debit);
        const net = round2(debit - credit);
        totalAllPostedNet = round2(totalAllPostedNet + net);

        legs.push({
          itemKey: `${entry._id}:${lineIdx}:O`,
          entryId: entry._id,
          voucherNumber: entry.batchId || entry.voucherNumber,
          journalType: entry.journalType || 'GEN',
          date: line.date || entry.entryDate,
          description: line.description || entry.description || 'Bank Entry',
          counterpartyCode: line.accountCode || '',
          counterpartyName: line.accountName || 'Ledger',
          debit,
          credit,
          net,
        });
      }
    });
  }

  const currentBookBalance = round2(bankAccount.balance);
  const ledgerOpeningBalance = round2(currentBookBalance - totalAllPostedNet);

  return { legs, currentBookBalance, ledgerOpeningBalance };
};

// GET RECONCILIATION WORKSPACE FOR A SPECIFIC BANK ACCOUNT
export const getBankReconciliationWorkspace = async (req, res) => {
  try {
    const userId = req.user._id;
    const { bankAccountId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
      return res.status(400).json({ message: 'Invalid bank account identifier.' });
    }

    const bankAccount = await Account.findOne({ _id: bankAccountId, user: userId }).lean();
    if (!bankAccount) {
      return res.status(404).json({ message: 'Bank account not found.' });
    }

    const [history, extracted] = await Promise.all([
      BankReconciliation.find({ user: userId, bankAccount: bankAccount._id })
        .sort({ createdAt: -1 })
        .lean(),
      extractBankLegs(userId, bankAccount),
    ]);

    const reconciledKeySet = new Set();
    for (const rec of history) {
      for (const k of rec.reconciledItemKeys || []) {
        reconciledKeySet.add(k);
      }
    }

    const unreconciledItems = extracted.legs.filter((l) => !reconciledKeySet.has(l.itemKey));
    const lastReconciliation = history[0] || null;
    const openingReconciledBalance = lastReconciliation
      ? round2(lastReconciliation.statementEndingBalance)
      : extracted.ledgerOpeningBalance;

    res.status(200).json({
      bankAccount: {
        _id: bankAccount._id,
        accountCode: bankAccount.accountCode,
        accountName: bankAccount.accountName,
        balance: extracted.currentBookBalance,
      },
      openingReconciledBalance,
      bookBalance: extracted.currentBookBalance,
      lastReconciliationDate: lastReconciliation?.statementDate || null,
      unreconciledItems,
      history,
    });
  } catch (error) {
    console.error('Get Bank Reconciliation Error:', error.message);
    res.status(500).json({ message: 'Failed to load bank reconciliation workspace.' });
  }
};

// FINALIZE BANK RECONCILIATION (STRICT ₦0.00 DIFFERENCE RULE)
export const finalizeBankReconciliation = async (req, res) => {
  try {
    const userId = req.user._id;
    const { bankAccountId } = req.params;
    const { statementDate, statementEndingBalance, selectedItemKeys = [], notes = '' } = req.body;

    if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
      return res.status(400).json({ message: 'Invalid bank account identifier.' });
    }

    const parsedStmtBal = Number(statementEndingBalance);
    if (statementEndingBalance === '' || statementEndingBalance === undefined || Number.isNaN(parsedStmtBal)) {
      return res.status(400).json({ message: 'Please enter a valid bank statement ending balance.' });
    }

    const stmtDate = statementDate ? new Date(statementDate) : new Date();
    if (Number.isNaN(stmtDate.getTime())) {
      return res.status(400).json({ message: 'Invalid statement date.' });
    }

    const bankAccount = await Account.findOne({ _id: bankAccountId, user: userId }).lean();
    if (!bankAccount) {
      return res.status(404).json({ message: 'Bank account not found.' });
    }

    const [history, extracted] = await Promise.all([
      BankReconciliation.find({ user: userId, bankAccount: bankAccount._id })
        .sort({ createdAt: -1 })
        .lean(),
      extractBankLegs(userId, bankAccount),
    ]);

    const alreadyReconciled = new Set();
    for (const rec of history) {
      for (const k of rec.reconciledItemKeys || []) {
        alreadyReconciled.add(k);
      }
    }

    const unreconciledItems = extracted.legs.filter((l) => !alreadyReconciled.has(l.itemKey));
    const selectedSet = new Set(Array.isArray(selectedItemKeys) ? selectedItemKeys : []);

    let clearedDeposits = 0;
    let clearedPayments = 0;
    let unclearedNet = 0;
    const validSelectedKeys = [];
    let unclearedCount = 0;

    for (const item of unreconciledItems) {
      if (selectedSet.has(item.itemKey)) {
        clearedDeposits = round2(clearedDeposits + item.debit);
        clearedPayments = round2(clearedPayments + item.credit);
        validSelectedKeys.push(item.itemKey);
      } else {
        unclearedCount += 1;
        unclearedNet = round2(unclearedNet + item.net);
      }
    }

    const openingReconciledBalance = history[0]
      ? round2(history[0].statementEndingBalance)
      : extracted.ledgerOpeningBalance;

    const clearedEndingBalance = round2(openingReconciledBalance + clearedDeposits - clearedPayments);
    const difference = round2(round2(parsedStmtBal) - clearedEndingBalance);

    if (Math.abs(difference) >= 0.01) {
      return res.status(400).json({
        message: `Reconciliation cannot be finalized while Difference is ₦${difference.toLocaleString('en-NG', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}. Match missing transactions or post a Bank Adjustment until Difference equals ₦0.00.`,
        difference,
        clearedEndingBalance,
        statementEndingBalance: round2(parsedStmtBal),
      });
    }

    const record = await BankReconciliation.create({
      user: userId,
      bankAccount: bankAccount._id,
      bankAccountCode: bankAccount.accountCode,
      bankAccountName: bankAccount.accountName,
      statementDate: stmtDate,
      openingReconciledBalance,
      statementEndingBalance: round2(parsedStmtBal),
      clearedDeposits,
      clearedPayments,
      clearedEndingBalance,
      bookBalanceAtReconcile: extracted.currentBookBalance,
      clearedCount: validSelectedKeys.length,
      unclearedCount,
      unclearedNet,
      reconciledItemKeys: validSelectedKeys,
      notes: String(notes || '').trim(),
      reconciledBy: req.user.fullName || 'Admin',
    });

    res.status(201).json({
      message: `${bankAccount.accountName} reconciled cleanly as of ${stmtDate.toLocaleDateString('en-NG', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })} (${validSelectedKeys.length} item(s) cleared).`,
      reconciliation: record,
    });
  } catch (error) {
    console.error('Finalize Bank Reconciliation Error:', error.message);
    res.status(500).json({ message: 'Failed to finalize bank reconciliation.' });
  }
};

// UNDO ONLY THE MOST RECENT RECONCILIATION CHECKPOINT (CHRONOLOGICAL AUDIT SAFE)
export const undoLastReconciliation = async (req, res) => {
  try {
    const userId = req.user._id;
    const { bankAccountId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
      return res.status(400).json({ message: 'Invalid bank account identifier.' });
    }

    const latest = await BankReconciliation.findOne({
      user: userId,
      bankAccount: bankAccountId,
    }).sort({ createdAt: -1 });

    if (!latest) {
      return res.status(404).json({ message: 'No finalized reconciliation exists for this bank account.' });
    }

    await BankReconciliation.deleteOne({ _id: latest._id });

    res.status(200).json({
      message: `Reopened last reconciliation for ${latest.bankAccountName}. ${latest.clearedCount} transaction(s) returned to unreconciled queue.`,
    });
  } catch (error) {
    console.error('Undo Reconciliation Error:', error.message);
    res.status(500).json({ message: 'Failed to undo last bank reconciliation.' });
  }
};

// POST QUICK BANK RECONCILIATION ADJUSTMENT (BANK FEE/CHARGE OR BANK INTEREST)
export const postBankReconciliationAdjustment = async (req, res) => {
  try {
    const userId = req.user._id;
    const { bankAccountId } = req.params;
    const { type, offsetAccountId, amount, description, entryDate } = req.body;

    if (!mongoose.Types.ObjectId.isValid(bankAccountId)) {
      return res.status(400).json({ message: 'Invalid bank account identifier.' });
    }

    const numAmount = round2(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: 'Adjustment amount must be greater than zero.' });
    }

    if (!['charge', 'interest'].includes(type)) {
      return res.status(400).json({ message: 'Adjustment type must be charge (bank fee) or interest (bank credit).' });
    }

    const [bankAccount, offsetAccount, user] = await Promise.all([
      Account.findOne({ _id: bankAccountId, user: userId }),
      Account.findOne({ _id: offsetAccountId, user: userId }),
      User.findById(userId),
    ]);

    if (!bankAccount) {
      return res.status(404).json({ message: 'Bank account not found.' });
    }
    if (!offsetAccount) {
      return res.status(404).json({ message: 'Selected Expense or Revenue account not found.' });
    }

    if (user?.nodeConfiguration?.systemLock) {
      return res.status(403).json({ message: 'Ledger posting suspended: Global system lock is active.' });
    }

    const txDate = entryDate ? new Date(entryDate) : new Date();
    let coords;
    try {
      coords = await assertPostingAllowed(userId, txDate, 'cashBank');
    } catch (fiscalErr) {
      return res.status(fiscalErr.status || 403).json({ message: fiscalErr.message });
    }

    // Determine next strictly increasing sequence number for this user
    const existingVouchers = await JournalEntry.find({ user: userId }).select('batchId voucherNumber').lean();
    let maxSeq = 0;
    for (const v of existingVouchers) {
      for (const raw of [v.batchId, v.voucherNumber]) {
        const m = String(raw || '').match(/(\d+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxSeq) maxSeq = n;
        }
      }
    }
    const nextSeq = String(maxSeq + 1).padStart(5, '0');
    const batchId = `TI-${nextSeq}`;
    const voucherNumber = `TI-V-${nextSeq}`;

    const isCharge = type === 'charge';
    const cleanDesc =
      String(description || '').trim() ||
      (isCharge
        ? `Bank charges & stamp duty — ${bankAccount.accountName}`
        : `Bank interest / credit adjustment — ${bankAccount.accountName}`);

    // Charge: Dr Expense (primary) / Cr Bank (offset)
    // Interest: Dr Bank (primary) / Cr Revenue (offset)
    const line = isCharge
      ? {
          date: txDate,
          voucherLineNumber: '1.0',
          company: 'TI',
          accountType: 'Ledger',
          account: offsetAccount._id,
          accountCode: offsetAccount.accountCode,
          accountName: offsetAccount.accountName,
          category: offsetAccount.category,
          description: cleanDesc,
          debit: numAmount,
          credit: 0,
          offsetCompany: 'TI',
          offsetAccountType: 'Bank',
          offsetAccount: bankAccount._id,
          offsetAccountCode: bankAccount.accountCode,
          offsetAccountName: bankAccount.accountName,
          offsetCategory: bankAccount.category,
        }
      : {
          date: txDate,
          voucherLineNumber: '1.0',
          company: 'TI',
          accountType: 'Bank',
          account: bankAccount._id,
          accountCode: bankAccount.accountCode,
          accountName: bankAccount.accountName,
          category: bankAccount.category,
          description: cleanDesc,
          debit: numAmount,
          credit: 0,
          offsetCompany: 'TI',
          offsetAccountType: 'Ledger',
          offsetAccount: offsetAccount._id,
          offsetAccountCode: offsetAccount.accountCode,
          offsetAccountName: offsetAccount.accountName,
          offsetCategory: offsetAccount.category,
        };

    const entry = await JournalEntry.create({
      user: userId,
      batchId,
      voucherNumber,
      journalType: 'BKR',
      description: cleanDesc,
      entryDate: txDate,
      fiscalPeriod: coords.periodNumber,
      fiscalYear: coords.fiscalYearLabel,
      status: 'Posted',
      postedAt: new Date(),
      modifiedBy: req.user.fullName || 'Admin',
      lines: [line],
      totalDebit: numAmount,
      totalCredit: numAmount,
    });

    // Update live ledger balances (Bank is Debit-normal Asset; Expense is Debit-normal; Revenue is Credit-normal)
    if (isCharge) {
      bankAccount.balance = round2((Number(bankAccount.balance) || 0) - numAmount);
      offsetAccount.balance = round2((Number(offsetAccount.balance) || 0) + numAmount);
    } else {
      bankAccount.balance = round2((Number(bankAccount.balance) || 0) + numAmount);
      offsetAccount.balance = round2((Number(offsetAccount.balance) || 0) + numAmount);
    }

    await Promise.all([bankAccount.save(), offsetAccount.save()]);

    res.status(201).json({
      message: `Posted ${batchId}: ${cleanDesc} (₦${numAmount.toLocaleString('en-NG', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}).`,
      entry,
      newItemKey: `${entry._id}:0:${isCharge ? 'O' : 'P'}`,
    });
  } catch (error) {
    console.error('Bank Adjustment Error:', error.message);
    res.status(500).json({ message: 'Failed to post bank reconciliation adjustment.' });
  }
};
