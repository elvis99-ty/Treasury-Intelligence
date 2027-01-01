import FiscalYear from '../models/FiscalYear.js';
import JournalEntry from '../models/JournalEntry.js';
import Account from '../models/Account.js';
import { ensureFiscalYear, resolveFiscalCoordinates } from '../utils/fiscalService.js';

const round2 = (n) => {
  const val = Math.round((Number(n) || 0) * 100) / 100;
  return Object.is(val, -0) ? 0 : val;
};

// GET ALL FISCAL YEARS & PERIODS WITH LIVE VOUCHER METRICS
export const getFiscalYears = async (req, res) => {
  try {
    const userId = req.user._id;
    const currentYear = new Date().getUTCFullYear();

    // Ensure current year (e.g. 2026) and upcoming year (e.g. 2027) exist cleanly
    await Promise.all([
      ensureFiscalYear(userId, currentYear),
      ensureFiscalYear(userId, currentYear + 1),
    ]);

    const fiscalYears = await FiscalYear.find({ user: userId }).sort({ year: -1 }).lean();

    // Fetch all user journal entries to compute live posted/draft counts per period
    const allJournals = await JournalEntry.find({ user: userId })
      .select('status entryDate fiscalYear fiscalPeriod totalDebit lines')
      .lean();

    const statsByYearPeriod = {};
    for (const j of allJournals) {
      const coords = resolveFiscalCoordinates(j.entryDate || new Date());
      const key = `${coords.year}-${coords.fiscalPeriod}`;
      if (!statsByYearPeriod[key]) {
        statsByYearPeriod[key] = { postedCount: 0, draftCount: 0, volume: 0 };
      }
      if (j.status === 'Posted') {
        statsByYearPeriod[key].postedCount += 1;
        statsByYearPeriod[key].volume += Number(j.totalDebit) || 0;
      } else {
        statsByYearPeriod[key].draftCount += 1;
      }
    }

    const enriched = fiscalYears.map((fy) => ({
      ...fy,
      periods: (fy.periods || []).map((p) => {
        const st = statsByYearPeriod[`${fy.year}-${p.periodNumber}`] || {
          postedCount: 0,
          draftCount: 0,
          volume: 0,
        };
        return {
          ...p,
          postedCount: st.postedCount,
          draftCount: st.draftCount,
          postedVolume: round2(st.volume),
        };
      }),
    }));

    res.status(200).json({
      currentYear,
      currentPeriod: new Date().getUTCMonth() + 1,
      fiscalYears: enriched,
    });
  } catch (error) {
    console.error('Get Fiscal Years Error:', error.message);
    res.status(500).json({ message: 'Failed to retrieve fiscal periods.' });
  }
};

// CREATE A NEW FISCAL YEAR (e.g. 2028)
export const createFiscalYear = async (req, res) => {
  try {
    const userId = req.user._id;
    const numericYear = parseInt(req.body.year, 10);

    if (isNaN(numericYear) || numericYear < 2020 || numericYear > 2050) {
      return res.status(400).json({ message: 'Please enter a valid fiscal year between 2020 and 2050.' });
    }

    const existing = await FiscalYear.findOne({ user: userId, year: numericYear });
    if (existing) {
      return res.status(400).json({ message: `Fiscal Year ${numericYear} already exists.` });
    }

    const fy = await ensureFiscalYear(userId, numericYear);
    res.status(201).json({
      message: `Fiscal Year ${fy.year} (Period 1 January – Period 12 December) initialized.`,
      fiscalYear: fy,
    });
  } catch (error) {
    console.error('Create Fiscal Year Error:', error.message);
    res.status(500).json({ message: 'Failed to create fiscal year.' });
  }
};

// UPDATE PERIOD STATUS (Open / On Hold / Closed) OR MODULE LOCKS
export const updateFiscalPeriod = async (req, res) => {
  try {
    const userId = req.user._id;
    const year = parseInt(req.params.year, 10);
    const periodNumber = parseInt(req.params.periodNumber, 10);
    const { status, modules } = req.body;

    const fy = await FiscalYear.findOne({ user: userId, year });
    if (!fy) {
      return res.status(404).json({ message: `Fiscal Year ${year} not found.` });
    }

    if (fy.isYearClosed) {
      return res.status(400).json({ message: `Fiscal Year ${year} is permanently closed and cannot be modified.` });
    }

    const period = fy.periods.find((p) => p.periodNumber === periodNumber);
    if (!period) {
      return res.status(404).json({ message: `Period ${periodNumber} not found in FY ${year}.` });
    }

    if (status !== undefined) {
      if (!['Open', 'On Hold', 'Closed'].includes(status)) {
        return res.status(400).json({ message: 'Invalid period status. Allowed: Open, On Hold, Closed.' });
      }

      // Guard: Cannot Close a future period that has not started yet (use 'On Hold' for future months)
      if (status === 'Closed') {
        const now = new Date();
        const currentYear = now.getUTCFullYear();
        const currentMonth = now.getUTCMonth() + 1;
        if (year > currentYear || (year === currentYear && period.periodNumber > currentMonth)) {
          return res.status(400).json({
            message: `Cannot close Period ${period.periodNumber} (${period.monthName} ${year}) because that month has not started yet. Use "On Hold" to pause future periods.`,
          });
        }

        // Guard: Cannot Close a period while unposted Drafts exist inside it
        const draftCount = await JournalEntry.countDocuments({
          user: userId,
          status: 'Draft',
          entryDate: { $gte: period.startDate, $lte: period.endDate },
        });
        if (draftCount > 0) {
          return res.status(400).json({
            message: `Cannot close Period ${period.periodNumber} (${period.monthName} ${year}): ${draftCount} unposted Draft voucher(s) remain in this period. Post or delete them first.`,
          });
        }
        period.closedAt = new Date();
        period.closedBy = req.user.fullName || 'Admin';
        period.modules = { journal: false, cashBank: false, customers: false, vendors: false };
      } else if (status === 'On Hold') {
        period.modules = { journal: false, cashBank: false, customers: false, vendors: false };
      } else if (status === 'Open' && period.status !== 'Open') {
        // Reopening from On Hold or Closed restores module switches cleanly
        period.closedAt = null;
        period.closedBy = '';
        period.modules = { journal: true, cashBank: true, customers: true, vendors: true };
      }

      period.status = status;
    }

    // Allow toggling individual module switches when period is Open
    if (modules && typeof modules === 'object' && period.status === 'Open') {
      for (const key of ['journal', 'cashBank', 'customers', 'vendors']) {
        if (typeof modules[key] === 'boolean') {
          period.modules[key] = modules[key];
        }
      }
    }

    await fy.save();

    res.status(200).json({
      message: `Period ${period.periodNumber} (${period.monthName} ${year}) updated to ${period.status}.`,
      period,
      fiscalYear: fy,
    });
  } catch (error) {
    console.error('Update Fiscal Period Error:', error.message);
    res.status(500).json({ message: 'Failed to update fiscal period.' });
  }
};

// PREVIEW YEAR-END CLOSING (Shows all Revenue & Expense balances to sweep into 320100 Retained Earnings)
export const getYearEndPreview = async (req, res) => {
  try {
    const userId = req.user._id;
    const year = parseInt(req.params.year, 10);

    const fy = await FiscalYear.findOne({ user: userId, year }).lean();
    if (!fy) {
      return res.status(404).json({ message: `Fiscal Year ${year} not found.` });
    }

    const draftCount = await JournalEntry.countDocuments({
      user: userId,
      status: 'Draft',
      entryDate: { $gte: fy.startDate, $lte: fy.endDate },
    });

    const accounts = await Account.find({
      user: userId,
      category: { $in: ['Revenue', 'Expense'] },
    })
      .sort({ accountCode: 1 })
      .lean();

    const revenueAccounts = accounts
      .filter((a) => a.category === 'Revenue' && Math.abs(Number(a.balance) || 0) >= 0.01)
      .map((a) => ({
        _id: a._id,
        accountCode: a.accountCode,
        accountName: a.accountName,
        balance: round2(a.balance),
      }));

    const expenseAccounts = accounts
      .filter((a) => a.category === 'Expense' && Math.abs(Number(a.balance) || 0) >= 0.01)
      .map((a) => ({
        _id: a._id,
        accountCode: a.accountCode,
        accountName: a.accountName,
        balance: round2(a.balance),
      }));

    const totalRevenue = round2(revenueAccounts.reduce((s, a) => s + a.balance, 0));
    const totalExpense = round2(expenseAccounts.reduce((s, a) => s + a.balance, 0));
    const netProfit = round2(totalRevenue - totalExpense);

    const retainedEarningsAcc = await Account.findOne({
      user: userId,
      accountCode: '320100',
    }).lean();

    res.status(200).json({
      year,
      label: fy.label,
      isYearClosed: Boolean(fy.isYearClosed),
      blockingDraftCount: draftCount,
      revenueAccounts,
      expenseAccounts,
      totalRevenue,
      totalExpense,
      netProfit,
      retainedEarningsAccount: retainedEarningsAcc
        ? {
            code: retainedEarningsAcc.accountCode,
            name: retainedEarningsAcc.accountName,
            currentBalance: round2(retainedEarningsAcc.balance),
            projectedBalance: round2((Number(retainedEarningsAcc.balance) || 0) + netProfit),
          }
        : null,
    });
  } catch (error) {
    console.error('Year-End Preview Error:', error.message);
    res.status(500).json({ message: 'Failed to generate Year-End Closing preview.' });
  }
};

// EXECUTE STANDARD ACCOUNTING YEAR-END CLOSE
export const executeYearEndClose = async (req, res) => {
  try {
    const userId = req.user._id;
    const year = parseInt(req.params.year, 10);

    const fy = await FiscalYear.findOne({ user: userId, year });
    if (!fy) {
      return res.status(404).json({ message: `Fiscal Year ${year} not found.` });
    }

    if (fy.isYearClosed) {
      return res.status(400).json({ message: `Fiscal Year ${year} is already closed.` });
    }

    // 1. Ensure no unposted Draft journals remain in this fiscal year
    const draftCount = await JournalEntry.countDocuments({
      user: userId,
      status: 'Draft',
      entryDate: { $gte: fy.startDate, $lte: fy.endDate },
    });
    if (draftCount > 0) {
      return res.status(400).json({
        message: `Cannot close FY ${year}: ${draftCount} unposted Draft journal(s) remain. Post or delete all drafts first.`,
      });
    }

    // 2. Ensure Retained Earnings (320100) exists
    let retainedEarnings = await Account.findOne({ user: userId, accountCode: '320100' });
    if (!retainedEarnings) {
      retainedEarnings = await Account.create({
        user: userId,
        accountCode: '320100',
        accountName: 'Accumulated Savings / Retained Earnings',
        category: 'Equity',
        balance: 0,
        isSystemAccount: true,
      });
    }

    // 3. Gather all non-zero temporary P&L accounts (Revenue & Expense)
    const tempAccounts = await Account.find({
      user: userId,
      category: { $in: ['Revenue', 'Expense'] },
    }).sort({ accountCode: 1 });

    const closingLines = [];
    const closingDate = new Date(Date.UTC(year, 11, 31, 23, 59, 0));
    let totalRevenue = 0;
    let totalExpense = 0;
    let lineSeq = 1;

    for (const acc of tempAccounts) {
      const bal = round2(acc.balance);
      if (Math.abs(bal) < 0.01) continue;

      if (acc.category === 'Revenue') {
        totalRevenue += bal;
        // Close Revenue (Credit-normal) by Debiting if positive, Crediting if negative
        closingLines.push({
          date: closingDate,
          voucherLineNumber: `YE-${year}/${lineSeq++}`,
          company: 'TI',
          accountType: 'Ledger',
          account: acc._id,
          accountCode: acc.accountCode,
          accountName: acc.accountName,
          category: 'Revenue',
          description: `FY ${year} Year-End Closing — Zero out ${acc.accountName}`,
          debit: bal > 0 ? bal : 0,
          credit: bal < 0 ? Math.abs(bal) : 0,
        });
        acc.balance = 0;
      } else if (acc.category === 'Expense') {
        totalExpense += bal;
        // Close Expense (Debit-normal) by Crediting if positive, Debiting if negative
        closingLines.push({
          date: closingDate,
          voucherLineNumber: `YE-${year}/${lineSeq++}`,
          company: 'TI',
          accountType: 'Ledger',
          account: acc._id,
          accountCode: acc.accountCode,
          accountName: acc.accountName,
          category: 'Expense',
          description: `FY ${year} Year-End Closing — Zero out ${acc.accountName}`,
          debit: bal < 0 ? Math.abs(bal) : 0,
          credit: bal > 0 ? bal : 0,
        });
        acc.balance = 0;
      }
    }

    const netProfit = round2(totalRevenue - totalExpense);
    let closingVoucher = null;

    if (closingLines.length > 0) {
      // Sweep Net Profit / (Loss) into 320100 Accumulated Savings / Retained Earnings
      if (Math.abs(netProfit) >= 0.01) {
        closingLines.push({
          date: closingDate,
          voucherLineNumber: `YE-${year}/${lineSeq++}`,
          company: 'TI',
          accountType: 'Ledger',
          account: retainedEarnings._id,
          accountCode: retainedEarnings.accountCode,
          accountName: retainedEarnings.accountName,
          category: 'Equity',
          description: `FY ${year} Net ${netProfit >= 0 ? 'Surplus' : 'Deficit'} transferred to Retained Earnings`,
          debit: netProfit < 0 ? Math.abs(netProfit) : 0,
          credit: netProfit > 0 ? netProfit : 0,
        });
        retainedEarnings.balance = round2((Number(retainedEarnings.balance) || 0) + netProfit);
      }

      // Compute strictly next sequence number
      const existingEntries = await JournalEntry.find({ user: userId }).select('batchId voucherNumber').lean();
      let maxSeq = existingEntries.length;
      for (const e of existingEntries) {
        const m = String(e.batchId || e.voucherNumber || '').match(/(\d+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxSeq) maxSeq = n;
        }
      }
      const nextSeq = (maxSeq + 1).toString().padStart(7, '0');
      const totalDr = round2(closingLines.reduce((s, l) => s + (l.debit || 0), 0));
      const totalCr = round2(closingLines.reduce((s, l) => s + (l.credit || 0), 0));

      closingVoucher = await JournalEntry.create({
        user: userId,
        batchId: `TI-${nextSeq}`,
        voucherNumber: `TI-V-${nextSeq}`,
        journalType: 'YE-CLOSE',
        description: `FY ${year} Year-End Closing Entry — Net ${netProfit >= 0 ? 'Profit' : 'Loss'} ₦${Math.abs(netProfit).toLocaleString()} to Retained Earnings`,
        entryDate: closingDate,
        fiscalPeriod: 12,
        fiscalYear: String(year),
        status: 'Posted',
        postedAt: new Date(),
        modifiedBy: req.user.fullName || 'Admin',
        lines: closingLines,
        totalDebit: totalDr,
        totalCredit: totalCr,
      });

      // Persist all zeroed temporary accounts and updated Retained Earnings
      for (const acc of tempAccounts) {
        if (acc.isModified('balance')) {
          await acc.save();
        }
      }
      await retainedEarnings.save();
    }

    // 4. Permanently seal all 12 periods & close the Fiscal Year
    const now = new Date();
    for (const p of fy.periods) {
      p.status = 'Closed';
      p.modules = { journal: false, cashBank: false, customers: false, vendors: false };
      if (!p.closedAt) p.closedAt = now;
      if (!p.closedBy) p.closedBy = req.user.fullName || 'Admin';
    }
    fy.isYearClosed = true;
    fy.closedAt = now;
    fy.closedBy = req.user.fullName || 'Admin';
    fy.closingVoucherId = closingVoucher ? closingVoucher._id : null;
    fy.closingNetProfit = netProfit;
    await fy.save();

    // 5. Ensure next Fiscal Year (e.g. FY 2027) is ready & Open
    await ensureFiscalYear(userId, year + 1);

    res.status(200).json({
      message: `Fiscal Year ${year} closed cleanly! Net ${netProfit >= 0 ? 'Surplus' : 'Deficit'} of ₦${Math.abs(netProfit).toLocaleString()} transferred to Retained Earnings. FY ${year + 1} (Period 1: January) is open.`,
      fiscalYear: fy,
      closingVoucher,
    });
  } catch (error) {
    console.error('Year-End Close Error:', error.message);
    res.status(500).json({ message: 'Failed to execute Year-End Close.' });
  }
};
