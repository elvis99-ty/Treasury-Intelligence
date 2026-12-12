import JournalEntry from '../models/JournalEntry.js';
import Account from '../models/Account.js';

// 1. MONTHLY PROFIT & LOSS (INCOME STATEMENT)
export const getProfitAndLoss = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();

    const selectedYear = parseInt(req.query.year, 10) || now.getFullYear();
    const selectedMonth = parseInt(req.query.month, 10) || (now.getMonth() + 1); // 1-12

    // Date boundary for selected month
    const startOfMonth = new Date(Date.UTC(selectedYear, selectedMonth - 1, 1, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(selectedYear, selectedMonth, 0, 23, 59, 59, 999));

    // Fetch all posted vouchers within this date window
    const postedEntries = await JournalEntry.find({
      user: userId,
      status: 'Posted',
      entryDate: { $gte: startOfMonth, $lte: endOfMonth },
    });

    // Also get all Revenue and Expense accounts from COA to display complete categories
    const coaAccounts = await Account.find({
      user: userId,
      category: { $in: ['Revenue', 'Expense'] },
    });

    const revenueMap = {};
    const expenseMap = {};

    // Initialize map from COA
    for (const acc of coaAccounts) {
      if (acc.category === 'Revenue') {
        revenueMap[acc.accountCode] = {
          code: acc.accountCode,
          name: acc.accountName,
          category: 'Revenue',
          total: 0,
        };
      } else if (acc.category === 'Expense') {
        expenseMap[acc.accountCode] = {
          code: acc.accountCode,
          name: acc.accountName,
          category: 'Expense',
          total: 0,
        };
      }
    }

    let totalRevenue = 0;
    let totalExpense = 0;

    const processMovement = (code, name, category, debit, credit) => {
      const netCredit = credit - debit;
      const netDebit = debit - credit;

      if (category === 'Revenue' || (code && code.startsWith('4'))) {
        if (!revenueMap[code]) {
          revenueMap[code] = {
            code,
            name: name || code,
            category: 'Revenue',
            total: 0,
          };
        }
        revenueMap[code].total += netCredit;
        totalRevenue += netCredit;
      } else if (category === 'Expense' || (code && code.startsWith('5'))) {
        if (!expenseMap[code]) {
          expenseMap[code] = {
            code,
            name: name || code,
            category: 'Expense',
            total: 0,
          };
        }
        expenseMap[code].total += netDebit;
        totalExpense += netDebit;
      }
    };

    // Aggregate from posted voucher lines (both primary and offset)
    for (const entry of postedEntries) {
      for (const line of entry.lines) {
        const d = Number(line.debit) || 0;
        const c = Number(line.credit) || 0;

        // 1. Primary side
        processMovement(line.accountCode, line.accountName, line.category, d, c);

        // 2. Offset side (opposite amount)
        if (line.offsetAccountCode) {
          processMovement(line.offsetAccountCode, line.offsetAccountName, line.offsetCategory, c, d);
        }
      }
    }

    const revenueList = Object.values(revenueMap).filter(r => r.total !== 0);
    const expenseList = Object.values(expenseMap).sort((a, b) => b.total - a.total);

    const netProfitOrLoss = totalRevenue - totalExpense;
    const isProfitable = netProfitOrLoss >= 0;
    const margin = totalRevenue > 0 ? ((netProfitOrLoss / totalRevenue) * 100).toFixed(1) : '0.0';

    res.status(200).json({
      period: {
        month: selectedMonth,
        year: selectedYear,
        startDate: startOfMonth,
        endDate: endOfMonth,
      },
      summary: {
        totalRevenue,
        totalExpense,
        netProfitOrLoss,
        isProfitable,
        margin: `${margin}%`,
        vouchersPosted: postedEntries.length,
      },
      revenueBreakdown: revenueList,
      expenseBreakdown: expenseList,
    });
  } catch (error) {
    console.error("Profit & Loss Report Error:", error.message);
    res.status(500).json({ message: "Failed to generate monthly Profit & Loss report." });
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

// 4. GET CHART OF ACCOUNTS (FOR DROPDOWNS & SELECTORS)
export const getAccounts = async (req, res) => {
  try {
    const userId = req.user._id;
    const accounts = await Account.find({ user: userId }).sort({ accountCode: 1 });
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

    // --- 3. Recent transactions (last 7 posted vouchers) ---
    const recentEntries = await JournalEntry.find({ user: userId, status: 'Posted' })
      .sort({ postedAt: -1 })
      .limit(7)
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
