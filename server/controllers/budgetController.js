import Budget from '../models/Budget.js';
import Account from '../models/Account.js';
import JournalEntry from '../models/JournalEntry.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const getMonthBounds = (year, month) => ({
  start: new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0)),
  end: new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)),
});

const getPrevYearMonth = (year, month) => {
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
};

/**
 * Shared helper: calculates net posted Expense & Revenue actuals per accountCode
 * within [startDate, endDate] (excluding year-end closing entries).
 */
export const computePeriodActuals = async (userId, startDate, endDate) => {
  const entries = await JournalEntry.find({
    user: userId,
    status: 'Posted',
    journalType: { $ne: 'CLOSE' },
    entryDate: { $gte: startDate, $lte: endDate },
  })
    .select('lines')
    .lean();

  const expenseByCode = new Map();
  const revenueByCode = new Map();

  const addVal = (map, code, delta) => {
    if (!code || Math.abs(delta) < 0.0001) return;
    map.set(code, round2((map.get(code) || 0) + delta));
  };

  for (const entry of entries) {
    for (const line of entry.lines || []) {
      const debit = Number(line.debit) || 0;
      const credit = Number(line.credit) || 0;
      const primaryCode = String(line.accountCode || '');

      if (line.category === 'Expense' || primaryCode.startsWith('5')) {
        addVal(expenseByCode, primaryCode, debit - credit);
      } else if (line.category === 'Revenue' || primaryCode.startsWith('4')) {
        addVal(revenueByCode, primaryCode, credit - debit);
      }

      if (line.offsetAccountCode) {
        const offsetCode = String(line.offsetAccountCode);
        if (line.offsetCategory === 'Expense' || offsetCode.startsWith('5')) {
          addVal(expenseByCode, offsetCode, credit - debit);
        } else if (line.offsetCategory === 'Revenue' || offsetCode.startsWith('4')) {
          addVal(revenueByCode, offsetCode, debit - credit);
        }
      }
    }
  }

  let totalExpense = 0;
  for (const v of expenseByCode.values()) totalExpense = round2(totalExpense + v);

  let totalRevenue = 0;
  for (const v of revenueByCode.values()) totalRevenue = round2(totalRevenue + v);

  return {
    expenseByCode,
    revenueByCode,
    totalExpense,
    totalRevenue,
  };
};

// 1. GET MONTHLY BUDGET + LIVE BUDGET VS ACTUALS + PREVIOUS MONTH CONTEXT
export const getMonthlyBudget = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const fiscalYear = parseInt(req.query.year, 10) || now.getFullYear();
    const month = Math.min(12, Math.max(1, parseInt(req.query.month, 10) || now.getMonth() + 1));

    const prev = getPrevYearMonth(fiscalYear, month);
    const currBounds = getMonthBounds(fiscalYear, month);
    const prevBounds = getMonthBounds(prev.year, prev.month);

    const [expenseAccounts, currentBudget, prevBudget, currActuals, prevActuals] = await Promise.all([
      Account.find({
        user: userId,
        isActive: { $ne: false },
        $or: [{ category: 'Expense' }, { accountCode: /^5/ }],
      })
        .sort({ accountCode: 1 })
        .select('accountCode accountName category')
        .lean(),
      Budget.findOne({ user: userId, fiscalYear, month }).lean(),
      Budget.findOne({ user: userId, fiscalYear: prev.year, month: prev.month }).lean(),
      computePeriodActuals(userId, currBounds.start, currBounds.end),
      computePeriodActuals(userId, prevBounds.start, prevBounds.end),
    ]);

    const isApproved = currentBudget?.status === 'Approved';

    const currLineMap = new Map(
      (currentBudget?.lines || []).map((l) => [String(l.accountCode), l])
    );
    const prevLineMap = new Map(
      (prevBudget?.lines || []).map((l) => [String(l.accountCode), l])
    );

    const rows = expenseAccounts.map((acc) => {
      const code = String(acc.accountCode);
      const savedLine = currLineMap.get(code);
      const prevLine = prevLineMap.get(code);

      const budgetedAmount = round2(savedLine?.budgetedAmount || 0);
      const actualAmount = round2(currActuals.expenseByCode.get(code) || 0);
      const prevBudgetAmount = round2(prevLine?.budgetedAmount || 0);
      const prevActualAmount = round2(prevActuals.expenseByCode.get(code) || 0);
      const prevExcessAmount =
        prevBudgetAmount > 0 && prevActualAmount > prevBudgetAmount
          ? round2(prevActualAmount - prevBudgetAmount)
          : 0;

      // Positive variance = Remaining under cap (Favorable); Negative = Over Budget (Excess)
      const variance = round2(budgetedAmount - actualAmount);
      const excessAmount =
        budgetedAmount > 0 && actualAmount > budgetedAmount
          ? round2(actualAmount - budgetedAmount)
          : 0;
      const percentUsed =
        budgetedAmount > 0
          ? round2((actualAmount / budgetedAmount) * 100)
          : actualAmount > 0
          ? null
          : 0;

      let status = 'Unbudgeted';
      if (budgetedAmount > 0) {
        if (actualAmount > budgetedAmount + 0.005) status = 'Over Budget';
        else if (percentUsed >= 80) status = 'Near Limit';
        else status = 'On Track';
      } else if (actualAmount > 0) {
        status = 'Unbudgeted Spend';
      }

      return {
        accountId: acc._id,
        accountCode: code,
        accountName: acc.accountName,
        category: 'Expense',
        budgetedAmount,
        actualAmount,
        variance,
        excessAmount,
        percentUsed,
        status,
        note: savedLine?.note || '',
        prevBudgetAmount,
        prevActualAmount,
        prevExcessAmount,
      };
    });

    // Summary KPIs
    const totalBudgeted = round2(rows.reduce((s, r) => s + r.budgetedAmount, 0));
    const totalActual = round2(rows.reduce((s, r) => s + r.actualAmount, 0));
    const totalRemaining = round2(totalBudgeted - totalActual);
    const totalExcessOverspend = round2(rows.reduce((s, r) => s + r.excessAmount, 0));
    const overallPercentUsed = totalBudgeted > 0 ? round2((totalActual / totalBudgeted) * 100) : 0;

    const overBudgetItems = rows
      .filter((r) => r.status === 'Over Budget')
      .sort((a, b) => b.excessAmount - a.excessAmount);

    const nearLimitItems = rows
      .filter((r) => r.status === 'Near Limit')
      .sort((a, b) => (b.percentUsed || 0) - (a.percentUsed || 0));

    const expectedIncome = round2(currentBudget?.expectedIncome || 0);
    const prevExpectedIncome = round2(prevBudget?.expectedIncome || 0);
    const actualRevenue = round2(currActuals.totalRevenue || 0);

    res.status(200).json({
      period: {
        fiscalYear,
        month,
        monthName: MONTH_NAMES[month - 1],
        label: `${MONTH_NAMES[month - 1]} ${fiscalYear}`,
        prevLabel: `${MONTH_NAMES[prev.month - 1]} ${prev.year}`,
        prevYear: prev.year,
        prevMonth: prev.month,
      },
      budget: {
        _id: currentBudget?._id || null,
        exists: Boolean(currentBudget),
        isLocked: isApproved,
        status: isApproved ? 'Approved' : 'Not Set',
        approvedAt: currentBudget?.approvedAt || null,
        expectedIncome,
        prevExpectedIncome,
        notes: currentBudget?.notes || '',
        updatedAt: currentBudget?.updatedAt || null,
      },
      summary: {
        totalBudgeted,
        totalActual,
        totalRemaining,
        totalExcessOverspend,
        overallPercentUsed,
        overBudgetCount: overBudgetItems.length,
        nearLimitCount: nearLimitItems.length,
        actualRevenue,
        expectedIncome,
        prevTotalBudgeted: round2(rows.reduce((s, r) => s + r.prevBudgetAmount, 0)),
        prevTotalActual: round2(rows.reduce((s, r) => s + r.prevActualAmount, 0)),
        prevTotalExcess: round2(rows.reduce((s, r) => s + r.prevExcessAmount, 0)),
      },
      insights: {
        overBudgetItems,
        nearLimitItems,
      },
      rows,
    });
  } catch (error) {
    console.error("Get Monthly Budget Error:", error.message);
    res.status(500).json({ message: "Failed to load monthly budget data." });
  }
};

// 2. APPROVE & PERMANENTLY LOCK MONTHLY BUDGET (SINGLE-STEP, IMMUTABLE ONCE APPROVED)
// Expected Income is strictly optional (defaults to 0).
export const approveMonthlyBudget = async (req, res) => {
  try {
    const userId = req.user._id;
    const fiscalYear = parseInt(req.body.fiscalYear, 10);
    const month = parseInt(req.body.month, 10);
    const rawIncome = req.body.expectedIncome;
    const expectedIncome =
      rawIncome === undefined || rawIncome === null || rawIncome === ''
        ? 0
        : Math.max(0, round2(rawIncome));
    const notes = String(req.body.notes || '').trim();
    const rawLines = Array.isArray(req.body.lines) ? req.body.lines : [];

    if (!fiscalYear || !month || month < 1 || month > 12) {
      return res.status(400).json({ message: "Valid fiscal year and month (1–12) are required." });
    }

    const existing = await Budget.findOne({ user: userId, fiscalYear, month });
    if (existing && existing.status === 'Approved') {
      return res.status(403).json({
        message: `${MONTH_NAMES[month - 1]} ${fiscalYear} budget is permanently Approved & Locked and cannot be edited.`,
      });
    }

    // Validate accounts belong to user
    const userAccounts = await Account.find({
      user: userId,
      isActive: { $ne: false },
    })
      .select('accountCode accountName category')
      .lean();
    const accByCode = new Map(userAccounts.map((a) => [String(a.accountCode), a]));

    const cleanLines = [];
    let totalBudgeted = 0;

    for (const item of rawLines) {
      const acc = accByCode.get(String(item.accountCode));
      if (!acc) continue;
      const amt = Math.max(0, round2(item.budgetedAmount || 0));
      totalBudgeted = round2(totalBudgeted + amt);
      cleanLines.push({
        account: acc._id,
        accountCode: acc.accountCode,
        accountName: acc.accountName,
        category: acc.category === 'Revenue' ? 'Revenue' : 'Expense',
        budgetedAmount: amt,
        note: String(item.note || '').trim().slice(0, 140),
      });
    }

    if (totalBudgeted <= 0) {
      return res.status(400).json({
        message: "Enter at least one expense budget cap greater than ₦0.00 before approving.",
      });
    }

    const saved = await Budget.findOneAndUpdate(
      { user: userId, fiscalYear, month },
      {
        $set: {
          expectedIncome,
          notes,
          lines: cleanLines,
          status: 'Approved',
          approvedAt: new Date(),
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({
      message: `${MONTH_NAMES[month - 1]} ${fiscalYear} budget approved & permanently locked.`,
      budget: saved,
    });
  } catch (error) {
    console.error("Approve Monthly Budget Error:", error.message);
    res.status(500).json({ message: "Failed to approve and lock monthly budget." });
  }
};

// 3. YEAR-TO-DATE (YTD) BUDGET VS ACTUALS SUMMARY
export const getYtdBudgetReport = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const fiscalYear = parseInt(req.query.year, 10) || now.getFullYear();

    const startOfYear = new Date(Date.UTC(fiscalYear, 0, 1, 0, 0, 0, 0));
    const endOfYear = new Date(Date.UTC(fiscalYear, 11, 31, 23, 59, 59, 999));

    const [expenseAccounts, yearBudgets, ytdActuals] = await Promise.all([
      Account.find({
        user: userId,
        isActive: { $ne: false },
        $or: [{ category: 'Expense' }, { accountCode: /^5/ }],
      })
        .sort({ accountCode: 1 })
        .select('accountCode accountName category')
        .lean(),
      Budget.find({ user: userId, fiscalYear, status: 'Approved' }).sort({ month: 1 }).lean(),
      computePeriodActuals(userId, startOfYear, endOfYear),
    ]);

    const budgetByCode = new Map();
    for (const b of yearBudgets) {
      for (const l of b.lines || []) {
        const code = String(l.accountCode);
        budgetByCode.set(code, round2((budgetByCode.get(code) || 0) + (Number(l.budgetedAmount) || 0)));
      }
    }

    const rows = expenseAccounts.map((acc) => {
      const code = String(acc.accountCode);
      const budgetedAmount = round2(budgetByCode.get(code) || 0);
      const actualAmount = round2(ytdActuals.expenseByCode.get(code) || 0);
      const variance = round2(budgetedAmount - actualAmount);
      const excessAmount =
        budgetedAmount > 0 && actualAmount > budgetedAmount
          ? round2(actualAmount - budgetedAmount)
          : 0;
      const percentUsed =
        budgetedAmount > 0
          ? round2((actualAmount / budgetedAmount) * 100)
          : actualAmount > 0
          ? null
          : 0;

      let status = 'Unbudgeted';
      if (budgetedAmount > 0) {
        if (actualAmount > budgetedAmount + 0.005) status = 'Over Budget';
        else if (percentUsed >= 80) status = 'Near Limit';
        else status = 'On Track';
      } else if (actualAmount > 0) {
        status = 'Unbudgeted Spend';
      }

      return {
        accountId: acc._id,
        accountCode: code,
        accountName: acc.accountName,
        budgetedAmount,
        actualAmount,
        variance,
        excessAmount,
        percentUsed,
        status,
      };
    });

    const totalBudgeted = round2(rows.reduce((s, r) => s + r.budgetedAmount, 0));
    const totalActual = round2(rows.reduce((s, r) => s + r.actualAmount, 0));
    const totalRemaining = round2(totalBudgeted - totalActual);
    const totalExcessOverspend = round2(rows.reduce((s, r) => s + r.excessAmount, 0));
    const overallPercentUsed = totalBudgeted > 0 ? round2((totalActual / totalBudgeted) * 100) : 0;

    res.status(200).json({
      fiscalYear,
      monthsBudgeted: yearBudgets.length,
      summary: {
        totalBudgeted,
        totalActual,
        totalRemaining,
        totalExcessOverspend,
        overallPercentUsed,
        overBudgetCount: rows.filter((r) => r.status === 'Over Budget').length,
        nearLimitCount: rows.filter((r) => r.status === 'Near Limit').length,
      },
      rows,
    });
  } catch (error) {
    console.error("YTD Budget Error:", error.message);
    res.status(500).json({ message: "Failed to load Year-to-Date budget report." });
  }
};
