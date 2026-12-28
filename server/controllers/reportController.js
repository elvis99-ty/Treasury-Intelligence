import JournalEntry from '../models/JournalEntry.js';
import Account from '../models/Account.js';
import FiscalYear from '../models/FiscalYear.js';
import Budget from '../models/Budget.js';
import Feedback from '../models/Feedback.js';
import Payment from '../models/Payment.js';
import { computePeriodActuals } from './budgetController.js';

// 1. MONTHLY & YEAR-TO-DATE PROFIT & LOSS (INCOME STATEMENT) + 12-MONTH TREND
export const getProfitAndLoss = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const round2 = (n) => {
      const val = Math.round((Number(n) || 0) * 100) / 100;
      return Object.is(val, -0) ? 0 : val;
    };

    const selectedYear = parseInt(req.query.year, 10) || now.getFullYear();
    const selectedMonth = Math.min(12, Math.max(1, parseInt(req.query.month, 10) || (now.getMonth() + 1)));
    const scope = req.query.scope === 'ytd' ? 'ytd' : 'monthly';

    const MONTH_NAMES = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Selected window boundary
    const startDate =
      scope === 'ytd'
        ? new Date(Date.UTC(selectedYear, 0, 1, 0, 0, 0))
        : new Date(Date.UTC(selectedYear, selectedMonth - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(selectedYear, selectedMonth, 0, 23, 59, 59, 999));

    // Comparison window boundary
    let prevStartDate;
    let prevEndDate;
    let comparisonLabel;

    if (scope === 'ytd') {
      const prevYear = selectedYear - 1;
      prevStartDate = new Date(Date.UTC(prevYear, 0, 1, 0, 0, 0));
      prevEndDate = new Date(Date.UTC(prevYear, selectedMonth, 0, 23, 59, 59, 999));
      comparisonLabel = selectedMonth === 1 ? `Jan ${prevYear}` : `Jan–${MONTH_SHORT[selectedMonth - 1]} ${prevYear}`;
    } else {
      const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
      const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
      prevStartDate = new Date(Date.UTC(prevYear, prevMonth - 1, 1, 0, 0, 0));
      prevEndDate = new Date(Date.UTC(prevYear, prevMonth, 0, 23, 59, 59, 999));
      comparisonLabel = `${MONTH_SHORT[prevMonth - 1]} ${prevYear}`;
    }

    // Full year window for 12-month Jan–Dec trend
    const yearStart = new Date(Date.UTC(selectedYear, 0, 1, 0, 0, 0));
    const yearEnd = new Date(Date.UTC(selectedYear, 11, 31, 23, 59, 59, 999));

    const [yearEntries, prevEntries, coaAccounts] = await Promise.all([
      JournalEntry.find({
        user: userId,
        status: 'Posted',
        entryDate: { $gte: yearStart, $lte: yearEnd },
      }).lean(),
      JournalEntry.find({
        user: userId,
        status: 'Posted',
        entryDate: { $gte: prevStartDate, $lte: prevEndDate },
      }).lean(),
      Account.find({
        user: userId,
        category: { $in: ['Revenue', 'Expense'] },
      }).lean(),
    ]);

    const extractEntryPnL = (entry) => {
      let rev = 0;
      let exp = 0;
      const revItems = [];
      const expItems = [];

      const handleLeg = (code, name, category, debit, credit) => {
        if (!code) return;
        const netCredit = credit - debit;
        const netDebit = debit - credit;
        if (category === 'Revenue' || String(code).startsWith('4')) {
          rev += netCredit;
          revItems.push({ code, name: name || code, amount: netCredit });
        } else if (category === 'Expense' || String(code).startsWith('5')) {
          exp += netDebit;
          expItems.push({ code, name: name || code, amount: netDebit });
        }
      };

      for (const line of entry.lines || []) {
        const d = Number(line.debit) || 0;
        const c = Number(line.credit) || 0;
        handleLeg(line.accountCode, line.accountName, line.category, d, c);
        if (line.offsetAccountCode) {
          handleLeg(line.offsetAccountCode, line.offsetAccountName, line.offsetCategory, c, d);
        }
      }

      return { rev, exp, revItems, expItems };
    };

    const revenueMap = {};
    const expenseMap = {};
    for (const acc of coaAccounts) {
      if (acc.category === 'Revenue') {
        revenueMap[acc.accountCode] = { code: acc.accountCode, name: acc.accountName, category: 'Revenue', total: 0 };
      } else if (acc.category === 'Expense') {
        expenseMap[acc.accountCode] = { code: acc.accountCode, name: acc.accountName, category: 'Expense', total: 0 };
      }
    }

    // Initialize 12-month trend buckets
    const monthlyTrend = MONTH_NAMES.map((label, idx) => ({
      month: idx + 1,
      label,
      shortLabel: MONTH_SHORT[idx],
      revenue: 0,
      expense: 0,
      net: 0,
    }));

    let totalRevenue = 0;
    let totalExpense = 0;
    let vouchersPosted = 0;

    for (const entry of yearEntries) {
      const dt = new Date(entry.entryDate);
      const mIdx = dt.getUTCMonth();
      const { rev, exp, revItems, expItems } = extractEntryPnL(entry);

      if (mIdx >= 0 && mIdx < 12) {
        monthlyTrend[mIdx].revenue = round2(monthlyTrend[mIdx].revenue + rev);
        monthlyTrend[mIdx].expense = round2(monthlyTrend[mIdx].expense + exp);
        monthlyTrend[mIdx].net = round2(monthlyTrend[mIdx].revenue - monthlyTrend[mIdx].expense);
      }

      if (dt >= startDate && dt <= endDate) {
        vouchersPosted += 1;
        totalRevenue = round2(totalRevenue + rev);
        totalExpense = round2(totalExpense + exp);

        for (const r of revItems) {
          if (!revenueMap[r.code]) {
            revenueMap[r.code] = { code: r.code, name: r.name, category: 'Revenue', total: 0 };
          }
          revenueMap[r.code].total = round2(revenueMap[r.code].total + r.amount);
        }
        for (const e of expItems) {
          if (!expenseMap[e.code]) {
            expenseMap[e.code] = { code: e.code, name: e.name, category: 'Expense', total: 0 };
          }
          expenseMap[e.code].total = round2(expenseMap[e.code].total + e.amount);
        }
      }
    }

    // Previous period totals for MoM / YoY delta
    let prevRevenue = 0;
    let prevExpense = 0;
    for (const entry of prevEntries) {
      const { rev, exp } = extractEntryPnL(entry);
      prevRevenue = round2(prevRevenue + rev);
      prevExpense = round2(prevExpense + exp);
    }
    const prevNet = round2(prevRevenue - prevExpense);

    const calcPct = (curr, prev) => {
      if (Math.abs(prev) < 0.01) return curr === 0 ? 0 : null;
      return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
    };

    const revenueList = Object.values(revenueMap)
      .filter((r) => Math.abs(r.total) >= 0.01)
      .sort((a, b) => b.total - a.total);
    const expenseList = Object.values(expenseMap).sort((a, b) => b.total - a.total);

    const netProfitOrLoss = round2(totalRevenue - totalExpense);
    const isProfitable = netProfitOrLoss >= 0;
    const margin = totalRevenue > 0 ? ((netProfitOrLoss / totalRevenue) * 100).toFixed(1) : '0.0';

    const periodLabel =
      scope === 'ytd'
        ? selectedMonth === 1
          ? `January ${selectedYear} (YTD)`
          : `Jan – ${MONTH_SHORT[selectedMonth - 1]} ${selectedYear} (YTD)`
        : `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;

    res.status(200).json({
      period: {
        scope,
        month: selectedMonth,
        year: selectedYear,
        label: periodLabel,
        startDate,
        endDate,
      },
      summary: {
        totalRevenue,
        totalExpense,
        netProfitOrLoss,
        isProfitable,
        margin: `${margin}%`,
        vouchersPosted,
      },
      comparison: {
        label: comparisonLabel,
        totalRevenue: prevRevenue,
        totalExpense: prevExpense,
        netProfitOrLoss: prevNet,
        revenueChangePct: calcPct(totalRevenue, prevRevenue),
        expenseChangePct: calcPct(totalExpense, prevExpense),
        netDelta: round2(netProfitOrLoss - prevNet),
      },
      monthlyTrend,
      revenueBreakdown: revenueList,
      expenseBreakdown: expenseList,
    });
  } catch (error) {
    console.error("Profit & Loss Report Error:", error.message);
    res.status(500).json({ message: "Failed to generate Profit & Loss report." });
  }
};

// 2. NET GENERAL LEDGER TRIAL BALANCE
export const getTrialBalance = async (req, res) => {
  try {
    const userId = req.user._id;
    const round2 = (n) => {
      const val = Math.round((Number(n) || 0) * 100) / 100;
      return Object.is(val, -0) ? 0 : val;
    };

    // Fetch all accounts
    const accounts = await Account.find({ user: userId }).sort({ accountCode: 1 });

    // Fetch all posted vouchers for debit/credit movements
    const postedEntries = await JournalEntry.find({
      user: userId,
      status: 'Posted',
    });

    const movements = {};
    const addMovement = (code, d, c) => {
      if (!movements[code]) {
        movements[code] = { debit: 0, credit: 0 };
      }
      movements[code].debit += d;
      movements[code].credit += c;
    };

    for (const entry of postedEntries) {
      for (const line of entry.lines) {
        const d = Number(line.debit) || 0;
        const c = Number(line.credit) || 0;
        if (line.accountCode) {
          addMovement(line.accountCode, d, c);
        }
        if (line.offsetAccountCode) {
          // Offset receives mirror opposite
          addMovement(line.offsetAccountCode, c, d);
        }
      }
    }

    let grandTotalDebit = 0;
    let grandTotalCredit = 0;
    let totalOpening = 0;
    let totalPeriodDebit = 0;
    let totalPeriodCredit = 0;

    const trialBalanceRows = accounts.map((acc) => {
      const mov = movements[acc.accountCode] || { debit: 0, credit: 0 };
      const currentBalance = round2(acc.balance);
      const periodDebit = round2(mov.debit);
      const periodCredit = round2(mov.credit);
      const periodNet = round2(periodDebit - periodCredit);

      let debitBalance = 0;
      let creditBalance = 0;

      // Normal balance side:
      // Asset & Expense -> Debit balance
      // Liability, Equity & Revenue -> Credit balance
      if (['Asset', 'Expense'].includes(acc.category)) {
        if (currentBalance >= 0) {
          debitBalance = currentBalance;
        } else {
          creditBalance = Math.abs(currentBalance);
        }
      } else {
        if (currentBalance >= 0) {
          creditBalance = currentBalance;
        } else {
          debitBalance = Math.abs(currentBalance);
        }
      }

      const closingNet = round2(debitBalance - creditBalance);
      const openingBalance = round2(closingNet - periodNet);

      grandTotalDebit += debitBalance;
      grandTotalCredit += creditBalance;
      totalOpening += openingBalance;
      totalPeriodDebit += periodDebit;
      totalPeriodCredit += periodCredit;

      return {
        id: acc._id,
        accountCode: acc.accountCode,
        accountName: acc.accountName,
        category: acc.category,
        openingBalance,
        periodDebit,
        periodCredit,
        periodNet,
        debitBalance: round2(debitBalance),
        creditBalance: round2(creditBalance),
        closingNet,
        netBalance: currentBalance,
      };
    });

    grandTotalDebit = round2(grandTotalDebit);
    grandTotalCredit = round2(grandTotalCredit);
    totalOpening = round2(totalOpening);
    totalPeriodDebit = round2(totalPeriodDebit);
    totalPeriodCredit = round2(totalPeriodCredit);

    const totalNet = round2(grandTotalDebit - grandTotalCredit);
    const totalPeriodNet = round2(totalPeriodDebit - totalPeriodCredit);
    const difference = round2(Math.abs(totalNet));
    const isBalanced = difference < 0.01;

    res.status(200).json({
      rows: trialBalanceRows,
      totals: {
        totalOpening,
        totalPeriodDebit,
        totalPeriodCredit,
        totalPeriodNet,
        totalDebit: grandTotalDebit,
        totalCredit: grandTotalCredit,
        totalNet,
        difference,
        isBalanced,
      },
    });
  } catch (error) {
    console.error("Trial Balance Error:", error.message);
    res.status(500).json({ message: "Failed to generate Trial Balance." });
  }
};

// 3. ACCOUNT LEDGER STATEMENT (DRILL-DOWN INQUIRY)
export const getAccountStatement = async (req, res) => {
  try {
    const userId = req.user._id;
    const { accountId } = req.params;

    const account = await Account.findOne({ _id: accountId, user: userId });
    if (!account) {
      return res.status(404).json({ message: "Account not found." });
    }

    // Find all posted journal entries containing this account as primary or offset
    const entries = await JournalEntry.find({
      user: userId,
      status: 'Posted',
      $or: [
        { 'lines.account': account._id },
        { 'lines.offsetAccount': account._id },
        { 'lines.accountCode': account.accountCode },
        { 'lines.offsetAccountCode': account.accountCode },
      ],
    }).sort({ entryDate: 1 });

    // First collect raw lines and compute total net movement so we can derive accurate opening balance
    const rawLines = [];
    let totalMovementImpact = 0;
    const isDebitNormal = ['Asset', 'Expense'].includes(account.category);

    for (const entry of entries) {
      for (const line of entry.lines) {
        const isPrimary = (line.account && line.account.toString() === account._id.toString()) || line.accountCode === account.accountCode;
        const isOffset = (line.offsetAccount && line.offsetAccount.toString() === account._id.toString()) || line.offsetAccountCode === account.accountCode;

        if (isPrimary) {
          const debit = Number(line.debit) || 0;
          const credit = Number(line.credit) || 0;
          const impact = isDebitNormal ? (debit - credit) : (credit - debit);
          totalMovementImpact += impact;

          rawLines.push({
            entryId: entry._id,
            voucherNumber: line.voucherLineNumber || entry.voucherNumber,
            batchId: entry.batchId,
            journalType: entry.journalType,
            date: line.date || entry.entryDate,
            description: line.description || entry.description,
            counterparty: line.offsetAccountName
              ? `${line.offsetAccountCode} — ${line.offsetAccountName}`
              : 'Multi-line Journal',
            debit,
            credit,
            impact,
          });
        } else if (isOffset) {
          const debit = Number(line.credit) || 0;
          const credit = Number(line.debit) || 0;
          const impact = isDebitNormal ? (debit - credit) : (credit - debit);
          totalMovementImpact += impact;

          rawLines.push({
            entryId: entry._id,
            voucherNumber: line.voucherLineNumber || entry.voucherNumber,
            batchId: entry.batchId,
            journalType: entry.journalType,
            date: line.date || entry.entryDate,
            description: line.description || entry.description,
            counterparty: line.accountName
              ? `${line.accountCode} — ${line.accountName}`
              : 'General Ledger',
            debit,
            credit,
            impact,
          });
        }
      }
    }

    const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const openingBalance = round2((Number(account.balance) || 0) - totalMovementImpact);
    let runningBalance = openingBalance;

    const statementLines = rawLines.map(({ impact, ...rest }) => {
      runningBalance = round2(runningBalance + impact);
      return {
        ...rest,
        runningBalance,
      };
    });

    res.status(200).json({
      account: {
        id: account._id,
        code: account.accountCode,
        name: account.accountName,
        category: account.category,
        openingBalance,
        currentBalance: round2(account.balance),
      },
      transactions: statementLines,
    });
  } catch (error) {
    console.error("Ledger Statement Error:", error.message);
    res.status(500).json({ message: "Failed to retrieve account statement." });
  }
};

// 4. GET CHART OF ACCOUNTS (FOR DROPDOWNS & COA MANAGER)
export const getAccounts = async (req, res) => {
  try {
    const userId = req.user._id;
    const includeArchived = req.query.includeArchived === 'true';
    const filter = includeArchived
      ? { user: userId }
      : { user: userId, isActive: { $ne: false } };

    const accounts = await Account.find(filter).sort({ accountCode: 1 });
    res.status(200).json(accounts);
  } catch (error) {
    res.status(500).json({ message: "Failed to retrieve Chart of Accounts." });
  }
};

// CREATE A NEW LEDGER / BANK ACCOUNT ON THE FLY
export const createAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const { accountName, category, initialBalance, accountCode, isBank, accountPrefix } = req.body;

    if (!accountName || !accountName.trim()) {
      return res.status(400).json({ message: "Account name is required." });
    }

    const targetCategory = category || (isBank ? 'Asset' : 'Asset');

    let code = accountCode?.trim();
    if (!code) {
      // Auto-assign next code in series
      let prefix = accountPrefix?.trim() || '14'; // Default bank
      if (!accountPrefix) {
        if (targetCategory === 'Asset' && !isBank) prefix = '13';
        if (targetCategory === 'Liability') prefix = '23';
        if (targetCategory === 'Equity') prefix = '30';
        if (targetCategory === 'Revenue') prefix = '40';
        if (targetCategory === 'Expense') prefix = '50';
      }

      const existingInSeries = await Account.find({
        user: userId,
        accountCode: new RegExp(`^${prefix}`),
      }).sort({ accountCode: -1 });

      if (existingInSeries.length > 0) {
        const highest = parseInt(existingInSeries[0].accountCode, 10);
        code = (highest + 1).toString();
      } else {
        code = `${prefix}0001`;
      }
    }

    const existing = await Account.findOne({ user: userId, accountCode: code });
    if (existing) {
      return res.status(400).json({ message: `Account code ${code} already exists.` });
    }

    const numBal = parseFloat(initialBalance) || 0;
    const isBankAccount = Boolean(isBank) || (targetCategory === 'Asset' && String(code).startsWith('14'));
    if (isBankAccount && numBal <= 0) {
      return res.status(400).json({
        message: "A bank account must have an opening balance greater than ₦0.00.",
      });
    }
    const newAcc = new Account({
      user: userId,
      accountName: accountName.trim(),
      accountCode: code,
      category: targetCategory,
      balance: numBal,
      isSystemAccount: false,
    });

    await newAcc.save();

    // If initial balance > 0, balance Equity so Trial Balance stays balanced
    if (numBal > 0) {
      const equityAcc = await Account.findOne({
        user: userId,
        accountCode: '310100',
      });
      if (equityAcc) {
        if (targetCategory === 'Asset') {
          equityAcc.balance = (equityAcc.balance || 0) + numBal;
        } else if (targetCategory === 'Liability') {
          equityAcc.balance = (equityAcc.balance || 0) - numBal;
        }
        await equityAcc.save();
      }
    }

    res.status(201).json({
      message: `Account ${newAcc.accountName} (${newAcc.accountCode}) created successfully.`,
      account: newAcc,
    });
  } catch (error) {
    console.error("Create Account Error:", error.message);
    res.status(500).json({ message: "Failed to create account." });
  }
};

// UPDATE ACCOUNT NAME OR ARCHIVE STATUS (Audit-Safe: Never mutates balance directly)
export const updateAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { accountName, isActive } = req.body;

    const account = await Account.findOne({ _id: id, user: userId });
    if (!account) {
      return res.status(404).json({ message: "Account not found in Chart of Accounts." });
    }

    if (accountName !== undefined) {
      const trimmed = String(accountName).trim();
      if (!trimmed) {
        return res.status(400).json({ message: "Account name cannot be empty." });
      }
      account.accountName = trimmed;
    }

    if (typeof isActive === 'boolean' && isActive !== (account.isActive !== false)) {
      if (!isActive) {
        if (account.isSystemAccount) {
          return res.status(400).json({ message: "System equity accounts cannot be archived." });
        }
        if (Math.abs(Number(account.balance) || 0) >= 0.01) {
          return res.status(400).json({
            message: `Cannot archive ${account.accountCode} (${account.accountName}) while balance is ₦${Number(account.balance).toLocaleString()}. Settle or transfer balance to ₦0.00 first.`,
          });
        }
      }
      account.isActive = isActive;
    }

    await account.save();

    res.status(200).json({
      message: `Account ${account.accountCode} (${account.accountName}) updated.`,
      account,
    });
  } catch (error) {
    console.error("Update Account Error:", error.message);
    res.status(500).json({ message: "Failed to update account." });
  }
};

// DELETE ACCOUNT (Strict Audit Rule: Allowed ONLY if ₦0 balance, non-system, and zero journal history)
export const deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const account = await Account.findOne({ _id: id, user: userId });
    if (!account) {
      return res.status(404).json({ message: "Account not found." });
    }

    if (account.isSystemAccount) {
      return res.status(400).json({ message: "System equity accounts cannot be deleted." });
    }

    if (Math.abs(Number(account.balance) || 0) >= 0.01) {
      return res.status(400).json({
        message: `Cannot delete ${account.accountCode} while balance is non-zero (₦${Number(account.balance).toLocaleString()}).`,
      });
    }

    // Check if any journal entry references this account
    const referencedCount = await JournalEntry.countDocuments({
      user: userId,
      $or: [
        { 'lines.account': account._id },
        { 'lines.offsetAccount': account._id },
        { 'lines.accountCode': account.accountCode },
        { 'lines.offsetAccountCode': account.accountCode },
      ],
    });

    if (referencedCount > 0) {
      return res.status(400).json({
        message: `Audit Trail Rule: ${account.accountCode} (${account.accountName}) appears in ${referencedCount} journal voucher(s) and cannot be permanently deleted. Use Archive instead.`,
      });
    }

    await Account.deleteOne({ _id: account._id });

    res.status(200).json({
      message: `Account ${account.accountCode} (${account.accountName}) permanently deleted.`,
    });
  } catch (error) {
    console.error("Delete Account Error:", error.message);
    res.status(500).json({ message: "Failed to delete account." });
  }
};

// 5. DASHBOARD OVERVIEW COCKPIT (live ledger)
export const getOverviewData = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const month = now.getMonth() + 1;
    const year  = now.getFullYear();

    const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const endOfMonth   = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    // --- 1. All accounts grouped by category ---
    const accounts = await Account.find({ user: userId });

    let liquidCapital = 0;
    let totalAssets   = 0;
    let totalLiabilities = 0;

    for (const acc of accounts) {
      const bal = Number(acc.balance) || 0;
      if (acc.category === 'Asset') {
        totalAssets += bal;
        // Liquid = only bank/cash accounts (14xxxx, 10xxxx, 11xxxx)
        if (acc.accountCode.startsWith('14') || acc.accountCode.startsWith('10') || acc.accountCode.startsWith('11')) {
          liquidCapital += bal;
        }
      } else if (acc.category === 'Liability') {
        totalLiabilities += bal;
      }
    }
    const netWorth = totalAssets - totalLiabilities;

    // --- 2. Current Month P&L summary ---
    const monthlyEntries = await JournalEntry.find({
      user: userId,
      status: 'Posted',
      entryDate: { $gte: startOfMonth, $lte: endOfMonth },
    });

    let monthlyRevenue = 0;
    let monthlyExpense = 0;

    for (const entry of monthlyEntries) {
      for (const line of entry.lines) {
        // Primary side
        const credit = Number(line.credit) || 0;
        const debit  = Number(line.debit)  || 0;
        if (line.category === 'Revenue' || line.accountCode?.startsWith('4')) {
          monthlyRevenue += (credit - debit);
        } else if (line.category === 'Expense' || line.accountCode?.startsWith('5')) {
          monthlyExpense += (debit - credit);
        }

        // Offset side
        if (line.offsetAccountCode) {
          if (line.offsetCategory === 'Revenue' || line.offsetAccountCode.startsWith('4')) {
            monthlyRevenue += (debit - credit); // mirror opposite
          } else if (line.offsetCategory === 'Expense' || line.offsetAccountCode.startsWith('5')) {
            monthlyExpense += (credit - debit); // mirror opposite
          }
        }
      }
    }
    const monthlyNet = monthlyRevenue - monthlyExpense;

    // --- 3. Recent transactions (top 5 posted vouchers for Overview cockpit) ---
    const recentEntries = await JournalEntry.find({ user: userId, status: 'Posted' })
      .sort({ postedAt: -1 })
      .limit(5)
      .select('voucherNumber batchId journalType description entryDate totalDebit postedAt lines');

    const recentTransactions = recentEntries.map(e => {
      const firstLine = e.lines[0];
      const summary = firstLine ? {
        accountName: firstLine.accountName,
        accountCode: firstLine.accountCode,
        category: firstLine.category,
        debit: Number(firstLine.debit) || 0,
        credit: Number(firstLine.credit) || 0,
        offsetAccountCode: firstLine.offsetAccountCode,
        offsetAccountName: firstLine.offsetAccountName,
      } : null;

      return {
        _id: e._id,
        voucherNumber: e.batchId || e.voucherNumber,
        journalType: e.journalType,
        description: e.description,
        date: e.entryDate,
        amount: e.totalDebit,
        summary,
      };
    });

    res.status(200).json({
      liquidCapital,
      totalAssets,
      totalLiabilities,
      netWorth,
      monthly: {
        month,
        year,
        revenue: monthlyRevenue,
        expense: monthlyExpense,
        net: monthlyNet,
        isProfitable: monthlyNet >= 0,
        margin: monthlyRevenue > 0
          ? ((monthlyNet / monthlyRevenue) * 100).toFixed(1)
          : '0.0',
      },
      recentTransactions,
      accountCount: accounts.length,
    });
  } catch (error) {
    console.error("Overview Data Error:", error.message);
    res.status(500).json({ message: "Failed to load dashboard overview." });
  }
};

// 6. BALANCE SHEET (STATEMENT OF FINANCIAL POSITION: ASSETS = LIABILITIES + EQUITY)
export const getBalanceSheet = async (req, res) => {
  try {
    const userId = req.user._id;
    const round2 = (n) => {
      const val = Math.round((Number(n) || 0) * 100) / 100;
      return Object.is(val, -0) ? 0 : val;
    };

    const accounts = await Account.find({ user: userId }).sort({ accountCode: 1 }).lean();

    const cashAndBanks = [];
    const receivables = [];
    const investmentsAndFixed = [];
    const tradeVendors = [];
    const loansAndPayables = [];
    const equityAccounts = [];

    let totalRevenue = 0;
    let totalExpense = 0;

    for (const acc of accounts) {
      const bal = round2(acc.balance);
      const code = String(acc.accountCode || '');
      const item = {
        id: acc._id,
        code,
        name: acc.accountName,
        category: acc.category,
        balance: bal,
      };

      if (acc.category === 'Asset') {
        if (code.startsWith('14') || code.startsWith('10') || code.startsWith('11')) {
          cashAndBanks.push(item);
        } else if (code.startsWith('17') || code.startsWith('15')) {
          receivables.push(item);
        } else {
          investmentsAndFixed.push(item);
        }
      } else if (acc.category === 'Liability') {
        if (code.startsWith('21')) {
          tradeVendors.push(item);
        } else {
          loansAndPayables.push(item);
        }
      } else if (acc.category === 'Equity') {
        equityAccounts.push(item);
      } else if (acc.category === 'Revenue') {
        totalRevenue += bal;
      } else if (acc.category === 'Expense') {
        totalExpense += bal;
      }
    }

    const sumList = (list) => round2(list.reduce((s, a) => s + a.balance, 0));

    const totalCashAndBanks = sumList(cashAndBanks);
    const totalReceivables = sumList(receivables);
    const totalCurrentAssets = round2(totalCashAndBanks + totalReceivables);
    const totalInvestmentsAndFixed = sumList(investmentsAndFixed);
    const totalAssets = round2(totalCurrentAssets + totalInvestmentsAndFixed);

    const totalTradeVendors = sumList(tradeVendors);
    const totalLoansAndPayables = sumList(loansAndPayables);
    const totalLiabilities = round2(totalTradeVendors + totalLoansAndPayables);

    const baseEquityTotal = sumList(equityAccounts);
    const currentPeriodNetIncome = round2(totalRevenue - totalExpense);
    const totalEquity = round2(baseEquityTotal + currentPeriodNetIncome);

    const totalLiabilitiesAndEquity = round2(totalLiabilities + totalEquity);
    const variance = round2(Math.abs(totalAssets - totalLiabilitiesAndEquity));
    const isBalanced = variance < 0.01;

    const debtToAssetRatio = totalAssets > 0 ? ((totalLiabilities / totalAssets) * 100).toFixed(1) : '0.0';
    const liquidityCoverage =
      totalLiabilities > 0 ? (totalCashAndBanks / totalLiabilities).toFixed(2) : null;

    res.status(200).json({
      asOf: new Date().toISOString(),
      assets: {
        cashAndBanks,
        totalCashAndBanks,
        receivables,
        totalReceivables,
        totalCurrentAssets,
        investmentsAndFixed,
        totalInvestmentsAndFixed,
        totalAssets,
      },
      liabilities: {
        tradeVendors,
        totalTradeVendors,
        loansAndPayables,
        totalLoansAndPayables,
        totalLiabilities,
      },
      equity: {
        accounts: equityAccounts,
        baseEquityTotal,
        currentPeriodNetIncome,
        totalRevenue: round2(totalRevenue),
        totalExpense: round2(totalExpense),
        totalEquity,
      },
      proof: {
        totalAssets,
        totalLiabilities,
        totalEquity,
        totalLiabilitiesAndEquity,
        variance,
        isBalanced,
        debtToAssetRatio: `${debtToAssetRatio}%`,
        liquidityCoverage,
      },
    });
  } catch (error) {
    console.error("Balance Sheet Error:", error.message);
    res.status(500).json({ message: "Failed to compile Balance Sheet." });
  }
};

// 7. CASH FLOW STATEMENT (IAS 7 — DIRECT METHOD: OPERATING · INVESTING · FINANCING)
export const getCashFlowStatement = async (req, res) => {
  try {
    const userId = req.user._id;
    const round2 = (n) => {
      const val = Math.round((Number(n) || 0) * 100) / 100;
      return Object.is(val, -0) ? 0 : val;
    };

    const now = new Date();
    const scope = req.query.scope || 'all'; // 'all' | 'year' | 'month'
    const selectedYear = parseInt(req.query.year, 10) || now.getUTCFullYear();
    const selectedMonth = parseInt(req.query.month, 10) || (now.getUTCMonth() + 1);

    let startDate = null;
    let endDate = null;
    let periodLabel = 'All Time (Inception to Date)';

    if (scope === 'year') {
      startDate = new Date(Date.UTC(selectedYear, 0, 1, 0, 0, 0, 0));
      endDate = new Date(Date.UTC(selectedYear, 11, 31, 23, 59, 59, 999));
      periodLabel = `FY ${selectedYear} (Jan 1 – Dec 31, ${selectedYear})`;
    } else if (scope === 'month') {
      startDate = new Date(Date.UTC(selectedYear, selectedMonth - 1, 1, 0, 0, 0, 0));
      endDate = new Date(Date.UTC(selectedYear, selectedMonth, 0, 23, 59, 59, 999));
      const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ];
      periodLabel = `${monthNames[selectedMonth - 1]} ${selectedYear}`;
    }

    const accounts = await Account.find({ user: userId }).lean();
    const isCashAccount = (code, category) => {
      const c = String(code || '');
      return (category === 'Asset' || !category) && (c.startsWith('14') || c.startsWith('10') || c.startsWith('11'));
    };

    const cashAccountCodes = new Set(
      accounts.filter((a) => isCashAccount(a.accountCode, a.category)).map((a) => a.accountCode)
    );
    const currentTotalCash = round2(
      accounts
        .filter((a) => cashAccountCodes.has(a.accountCode))
        .reduce((s, a) => s + (Number(a.balance) || 0), 0)
    );

    // Fetch ALL posted vouchers so we can reconcile exact Opening & Closing Cash for any period
    const allPosted = await JournalEntry.find({ user: userId, status: 'Posted' })
      .sort({ entryDate: 1 })
      .lean();

    const classifySection = (code, category) => {
      const c = String(code || '');
      if (c.startsWith('13')) return 'investing';
      if (c.startsWith('23') || category === 'Equity' || c.startsWith('3')) return 'financing';
      return 'operating'; // Revenue (4), Expense (5), Customers (17), Trade Vendors (21)
    };

    // Helper: net cash impact of a posted journal voucher
    const getVoucherCashImpact = (entry) => {
      let net = 0;
      for (const line of entry.lines || []) {
        const d = Number(line.debit) || 0;
        const c = Number(line.credit) || 0;
        if (cashAccountCodes.has(line.accountCode)) {
          net += d - c;
        }
        if (line.offsetAccountCode && cashAccountCodes.has(line.offsetAccountCode)) {
          net += c - d;
        }
      }
      return round2(net);
    };

    // Aggregate sections inside selected window
    const sectionMaps = { operating: {}, investing: {}, financing: {} };
    const addFlowItem = (section, code, name, category, amount, txMeta) => {
      if (Math.abs(amount) < 0.005) return;
      const key = code || name || 'OTHER';
      if (!sectionMaps[section][key]) {
        sectionMaps[section][key] = {
          code: code || '',
          name: name || code || 'Unclassified',
          category: category || '',
          amount: 0,
          transactions: [],
        };
      }
      sectionMaps[section][key].amount = round2(sectionMaps[section][key].amount + amount);
      sectionMaps[section][key].transactions.push({
        batchId: txMeta.batchId,
        date: txMeta.date,
        description: txMeta.description,
        amount: round2(amount),
      });
    };

    let cashAfterWindow = 0;
    let internalTransfersCount = 0;
    let internalTransfersVolume = 0;

    for (const entry of allPosted) {
      const entryDate = new Date(entry.entryDate || entry.postedAt || entry.createdAt);

      // Track cash movements AFTER endDate to back-calculate historical Closing Cash
      if (endDate && entryDate > endDate) {
        cashAfterWindow = round2(cashAfterWindow + getVoucherCashImpact(entry));
        continue;
      }

      // Skip entries BEFORE startDate (already baked into Opening Cash)
      if (startDate && entryDate < startDate) {
        continue;
      }

      const lines = entry.lines || [];
      const hasAnyOffset = lines.some((l) => Boolean(l.offsetAccountCode));

      if (hasAnyOffset) {
        for (const line of lines) {
          const d = Number(line.debit) || 0;
          const c = Number(line.credit) || 0;
          const primaryCash = cashAccountCodes.has(line.accountCode);
          const offsetCash = Boolean(line.offsetAccountCode) && cashAccountCodes.has(line.offsetAccountCode);

          if (primaryCash && offsetCash) {
            internalTransfersCount += 1;
            internalTransfersVolume = round2(internalTransfersVolume + Math.max(d, c));
            continue;
          }

          const meta = {
            batchId: entry.batchId || entry.voucherNumber,
            date: line.date || entry.entryDate,
            description: line.description || entry.description,
          };

          if (primaryCash && line.offsetAccountCode) {
            const cashDelta = d - c;
            const sec = classifySection(line.offsetAccountCode, line.offsetCategory);
            addFlowItem(sec, line.offsetAccountCode, line.offsetAccountName, line.offsetCategory, cashDelta, meta);
          } else if (offsetCash) {
            const cashDelta = c - d;
            const sec = classifySection(line.accountCode, line.category);
            addFlowItem(sec, line.accountCode, line.accountName, line.category, cashDelta, meta);
          }
        }
      } else {
        // Multi-line voucher without offset accounts
        const voucherCash = getVoucherCashImpact(entry);
        const nonCashLines = lines.filter((l) => !cashAccountCodes.has(l.accountCode));
        const cashLines = lines.filter((l) => cashAccountCodes.has(l.accountCode));

        if (cashLines.length > 0 && Math.abs(voucherCash) < 0.01 && nonCashLines.length === 0) {
          const transferAmt = cashLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
          internalTransfersCount += 1;
          internalTransfersVolume = round2(internalTransfersVolume + transferAmt);
          continue;
        }

        if (Math.abs(voucherCash) >= 0.01 && nonCashLines.length > 0) {
          // Each non-cash line's mirror cash effect is (credit - debit)
          const nonCashSum = nonCashLines.reduce(
            (s, l) => s + ((Number(l.credit) || 0) - (Number(l.debit) || 0)),
            0
          );
          const scale = Math.abs(nonCashSum) >= 0.01 ? voucherCash / nonCashSum : 1;

          for (const nl of nonCashLines) {
            const lineEffect = ((Number(nl.credit) || 0) - (Number(nl.debit) || 0)) * scale;
            const sec = classifySection(nl.accountCode, nl.category);
            addFlowItem(sec, nl.accountCode, nl.accountName, nl.category, lineEffect, {
              batchId: entry.batchId || entry.voucherNumber,
              date: nl.date || entry.entryDate,
              description: nl.description || entry.description,
            });
          }
        }
      }
    }

    const toSortedList = (map) =>
      Object.values(map)
        .filter((item) => Math.abs(item.amount) >= 0.01)
        .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

    const operatingItems = toSortedList(sectionMaps.operating);
    const investingItems = toSortedList(sectionMaps.investing);
    const financingItems = toSortedList(sectionMaps.financing);

    const netOperating = round2(operatingItems.reduce((s, i) => s + i.amount, 0));
    const netInvesting = round2(investingItems.reduce((s, i) => s + i.amount, 0));
    const netFinancing = round2(financingItems.reduce((s, i) => s + i.amount, 0));
    const netCashChange = round2(netOperating + netInvesting + netFinancing);

    const closingCash = round2(currentTotalCash - cashAfterWindow);
    const openingCash = round2(closingCash - netCashChange);
    const reconciledClosing = round2(openingCash + netCashChange);
    const isReconciled = Math.abs(reconciledClosing - closingCash) < 0.01;

    res.status(200).json({
      period: {
        scope,
        year: selectedYear,
        month: selectedMonth,
        label: periodLabel,
      },
      sections: {
        operating: { items: operatingItems, net: netOperating },
        investing: { items: investingItems, net: netInvesting },
        financing: { items: financingItems, net: netFinancing },
      },
      reconciliation: {
        openingCash,
        netOperating,
        netInvesting,
        netFinancing,
        netCashChange,
        closingCash,
        isReconciled,
      },
      internalTransfers: {
        count: internalTransfersCount,
        volume: internalTransfersVolume,
      },
    });
  } catch (error) {
    console.error("Cash Flow Error:", error.message);
    res.status(500).json({ message: "Failed to compile Cash Flow Statement." });
  }
};

// 8. GLOBAL LEDGER SEARCH (Accounts + Vouchers across the authenticated user's ledger)
const escapeRegex = (str = '') => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const globalLedgerSearch = async (req, res) => {
  try {
    const userId = req.user._id;
    const rawQuery = String(req.query.q || '').trim();

    if (rawQuery.length < 2) {
      return res.status(200).json({ query: rawQuery, accounts: [], vouchers: [] });
    }

    const regex = new RegExp(escapeRegex(rawQuery), 'i');

    const [matchedAccounts, matchedVouchers] = await Promise.all([
      Account.find({
        user: userId,
        $or: [
          { accountCode: regex },
          { accountName: regex },
          { category: regex },
        ],
      })
        .sort({ accountCode: 1 })
        .limit(8)
        .select('accountCode accountName category balance isActive')
        .lean(),
      JournalEntry.find({
        user: userId,
        $or: [
          { voucherNumber: regex },
          { batchId: regex },
          { description: regex },
          { journalType: regex },
          { 'lines.description': regex },
          { 'lines.accountName': regex },
          { 'lines.accountCode': regex },
          { 'lines.offsetAccountName': regex },
          { 'lines.offsetAccountCode': regex },
        ],
      })
        .sort({ entryDate: -1, createdAt: -1 })
        .limit(8)
        .select('voucherNumber batchId journalType description status entryDate postedAt totalDebit')
        .lean(),
    ]);

    const resolveAccountTab = (code, category) => {
      const c = String(code || '');
      if (c.startsWith('14') || c.startsWith('10') || c.startsWith('11')) return 'CashBank';
      if (c.startsWith('17')) return 'Customers';
      if (c.startsWith('21')) return 'Vendors';
      if (category === 'Revenue' || category === 'Expense' || c.startsWith('4') || c.startsWith('5')) return 'Analytics';
      return 'TrialBalance';
    };

    const accounts = matchedAccounts.map((a) => ({
      _id: a._id,
      accountCode: a.accountCode,
      accountName: a.accountName,
      category: a.category,
      balance: Number(a.balance) || 0,
      isActive: a.isActive !== false,
      targetTab: resolveAccountTab(a.accountCode, a.category),
    }));

    const vouchers = matchedVouchers.map((v) => ({
      _id: v._id,
      voucherNumber: v.batchId || v.voucherNumber,
      journalType: v.journalType,
      description: v.description || 'Journal Voucher',
      status: v.status,
      entryDate: v.entryDate,
      totalDebit: Number(v.totalDebit) || 0,
    }));

    res.status(200).json({
      query: rawQuery,
      accounts,
      vouchers,
    });
  } catch (error) {
    console.error("Global Search Error:", error.message);
    res.status(500).json({ message: "Global ledger search failed." });
  }
};

// 9. LIVE HEADER ACCOUNTING ALERTS
export const getHeaderAlerts = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    const [draftCount, accounts, fiscalYear] = await Promise.all([
      JournalEntry.countDocuments({ user: userId, status: 'Draft' }),
      Account.find({ user: userId, isActive: { $ne: false } })
        .select('accountCode accountName category balance')
        .lean(),
      FiscalYear.findOne({ user: userId, year: currentYear }).lean(),
    ]);

    const alerts = [];

    // 1. Global System Lock active
    if (req.user.nodeConfiguration?.systemLock) {
      alerts.push({
        id: 'system-lock',
        severity: 'warning',
        title: 'Global System Lock Enabled',
        message: 'All new journal postings are currently paused in COA & Settings.',
        targetTab: 'Settings',
        actionLabel: 'Manage Lock',
      });
    }

    // 2. Unposted Draft Vouchers
    if (draftCount > 0) {
      alerts.push({
        id: 'draft-vouchers',
        severity: 'info',
        title: `${draftCount} Unposted Draft Voucher${draftCount > 1 ? 's' : ''}`,
        message: 'Draft entries do not affect balances or reports until posted.',
        targetTab: 'Journal',
        actionLabel: 'Open Journal',
      });
    }

    // 3. Unpaid Vendor Payables (21xxxx)
    const unpaidVendors = accounts.filter(
      (a) => String(a.accountCode).startsWith('21') && (Number(a.balance) || 0) >= 0.01
    );
    if (unpaidVendors.length > 0) {
      const totalAP = unpaidVendors.reduce((s, v) => s + (Number(v.balance) || 0), 0);
      alerts.push({
        id: 'vendor-payables',
        severity: 'warning',
        title: `Outstanding Payables (${unpaidVendors.length} Vendor${unpaidVendors.length > 1 ? 's' : ''})`,
        message: `You have pending vendor bills/loans totaling`,
        amount: Math.round(totalAP * 100) / 100,
        targetTab: 'Vendors',
        actionLabel: 'View Vendors',
      });
    }

    // 4. Uncollected Customer Receivables (17xxxx)
    const unpaidCustomers = accounts.filter(
      (a) => String(a.accountCode).startsWith('17') && (Number(a.balance) || 0) >= 0.01
    );
    if (unpaidCustomers.length > 0) {
      const totalAR = unpaidCustomers.reduce((s, c) => s + (Number(c.balance) || 0), 0);
      alerts.push({
        id: 'customer-receivables',
        severity: 'info',
        title: `Uncollected Receivables (${unpaidCustomers.length} Customer${unpaidCustomers.length > 1 ? 's' : ''})`,
        message: `Customers currently owe you`,
        amount: Math.round(totalAR * 100) / 100,
        targetTab: 'Customers',
        actionLabel: 'View Customers',
      });
    }

    // 5. Current Fiscal Period On Hold / Closed
    if (fiscalYear) {
      const activePeriod = (fiscalYear.periods || []).find((p) => p.monthIndex === currentMonth);
      if (fiscalYear.isYearClosed) {
        alerts.push({
          id: 'fiscal-year-closed',
          severity: 'warning',
          title: `FY ${currentYear} Is Closed`,
          message: 'Year-end close has been finalized; postings for this year are locked.',
          targetTab: 'Fiscal',
          actionLabel: 'Fiscal Periods',
        });
      } else if (activePeriod && activePeriod.status !== 'Open') {
        alerts.push({
          id: 'fiscal-period-locked',
          severity: 'warning',
          title: `Current Period (${activePeriod.monthName}) Is ${activePeriod.status}`,
          message: 'Postings for the current month are restricted until reopened.',
          targetTab: 'Fiscal',
          actionLabel: 'Fiscal Periods',
        });
      }
    }

    // 6. Depleted Bank Accounts (<= ₦0)
    const emptyBanks = accounts.filter(
      (a) => String(a.accountCode).startsWith('14') && (Number(a.balance) || 0) <= 0
    );
    if (emptyBanks.length > 0) {
      alerts.push({
        id: 'depleted-banks',
        severity: 'danger',
        title: `${emptyBanks.length} Bank Account${emptyBanks.length > 1 ? 's' : ''} at ₦0 or Overdrawn`,
        message: emptyBanks.map((b) => b.accountName).slice(0, 3).join(', '),
        targetTab: 'CashBank',
        actionLabel: 'Check Banks',
      });
    }

    // 7. V2 Pro Monthly Expense Budget Overspend / Near-Limit Alerts
    const hasProBudgetAccess =
      req.user.role === 'superadmin' || req.user.plan === 'pro' || req.user.plan === 'beta';
    if (hasProBudgetAccess) {
      const currentBudget = await Budget.findOne({
        user: userId,
        fiscalYear: currentYear,
        month: currentMonth,
        status: 'Approved',
      }).lean();

      if (currentBudget && Array.isArray(currentBudget.lines) && currentBudget.lines.length > 0) {
        const startOfMonth = new Date(Date.UTC(currentYear, currentMonth - 1, 1, 0, 0, 0, 0));
        const endOfMonth = new Date(Date.UTC(currentYear, currentMonth, 0, 23, 59, 59, 999));
        const mtdActuals = await computePeriodActuals(userId, startOfMonth, endOfMonth);

        let overCount = 0;
        let totalExcess = 0;
        let nearCount = 0;
        const overNames = [];

        for (const l of currentBudget.lines) {
          const cap = Number(l.budgetedAmount) || 0;
          if (cap <= 0) continue;
          const spent = Number(mtdActuals.expenseByCode.get(String(l.accountCode))) || 0;
          const pct = (spent / cap) * 100;
          if (spent > cap + 0.005) {
            overCount++;
            totalExcess += spent - cap;
            overNames.push(l.accountName);
          } else if (pct >= 80) {
            nearCount++;
          }
        }

        if (overCount > 0) {
          alerts.push({
            id: 'budget-overspend',
            severity: 'warning',
            title: `${overCount} Expense Categor${overCount > 1 ? 'ies' : 'y'} Over Monthly Budget`,
            message: `${overNames.slice(0, 2).join(', ')}${overNames.length > 2 ? ` +${overNames.length - 2} more` : ''} — excess overspend of`,
            amount: Math.round(totalExcess * 100) / 100,
            targetTab: 'Budget',
            actionLabel: 'Review Budget',
          });
        } else if (nearCount > 0) {
          alerts.push({
            id: 'budget-near-limit',
            severity: 'info',
            title: `${nearCount} Budget Categor${nearCount > 1 ? 'ies' : 'y'} Near Monthly Limit (≥ 80%)`,
            message: 'Review your monthly expense pacing before the period closes.',
            targetTab: 'Budget',
            actionLabel: 'Open Budget',
          });
        }
      }
    }

    // 8. Super Admin: Open User Feedback / Complaints & Pending Payment Proofs
    if (req.user.role === 'superadmin') {
      const [openFeedbackCount, pendingPaymentCount] = await Promise.all([
        Feedback.countDocuments({ status: 'Open' }),
        Payment.countDocuments({ status: 'Pending' }),
      ]);
      if (pendingPaymentCount > 0) {
        alerts.push({
          id: 'admin-pending-payments',
          severity: 'warning',
          title: `${pendingPaymentCount} Pro Upgrade Payment${pendingPaymentCount > 1 ? 's' : ''} Awaiting Verification`,
          message: 'Verify bank credit alerts in Super Admin → Revenue & Payments to activate Pro.',
          targetTab: 'SuperAdmin',
          actionLabel: 'Verify Payments',
        });
      }
      if (openFeedbackCount > 0) {
        alerts.push({
          id: 'admin-open-feedback',
          severity: 'info',
          title: `${openFeedbackCount} New User Feedback / Complaint${openFeedbackCount > 1 ? 's' : ''}`,
          message: 'Users have submitted suggestions or issues waiting in your Super Admin inbox.',
          targetTab: 'SuperAdmin',
          actionLabel: 'Open Inbox',
        });
      }
    }

    res.status(200).json({
      alerts,
      count: alerts.length,
      generatedAt: now.toISOString(),
    });
  } catch (error) {
    console.error("Header Alerts Error:", error.message);
    res.status(500).json({ message: "Failed to load ledger alerts." });
  }
};
