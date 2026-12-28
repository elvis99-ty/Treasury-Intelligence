import User from '../models/User.js';
import Account from '../models/Account.js';
import pool from '../db.js';
import { resolveEffectivePlan } from '../middleware/authMiddleware.js';

export const getDashboardData = async (req, res) => {
  try {
    const userId = req.user._id;
    const userEmail = req.user.email;

    // 1. Primary Source of Truth: MongoDB Atlas (User + Live Chart of Accounts)
    const [mongoUser, accounts] = await Promise.all([
      User.findById(userId).select('fullName email role plan planExpiresAt isOnboarded nodeConfiguration').lean(),
      Account.find({ user: userId }).sort({ accountCode: 1 }).lean(),
    ]);

    let isOnboarded = Boolean(mongoUser?.isOnboarded);
    let vault = null;

    // 2. Optional PostgreSQL Vault Sync (local dev or when DATABASE_URL is configured)
    if (pool) {
      try {
        const pgResult = await pool.query(
          "SELECT is_onboarded, treasury_data FROM users WHERE LOWER(email) = LOWER($1)",
          [userEmail]
        );
        const userRow = pgResult.rows[0];
        if (userRow) {
          isOnboarded = isOnboarded || Boolean(userRow.is_onboarded);
          vault = userRow.treasury_data || null;
        }
      } catch (pgErr) {
        console.warn("⚠️ PostgreSQL read skipped (using MongoDB primary):", pgErr.message);
      }
    }

    // Build structured live lists directly from MongoDB Chart of Accounts
    const formatAcc = (a) => ({
      _id: a._id,
      name: a.accountName,
      account: a.accountName,
      code: a.accountCode,
      balance: Number(a.balance) || 0,
      category: a.category,
    });

    const banks = accounts.filter((a) => String(a.accountCode).startsWith('14')).map(formatAcc);
    const assets = accounts.filter((a) => String(a.accountCode).startsWith('13')).map(formatAcc);
    const customers = accounts.filter((a) => String(a.accountCode).startsWith('17')).map(formatAcc);
    const vendors = accounts.filter((a) => String(a.accountCode).startsWith('21')).map(formatAcc);
    const liabilities = accounts.filter((a) => String(a.accountCode).startsWith('23')).map(formatAcc);
    const revenue = accounts.filter((a) => a.category === 'Revenue' || String(a.accountCode).startsWith('4')).map(formatAcc);
    const expense = accounts.filter((a) => a.category === 'Expense' || String(a.accountCode).startsWith('5')).map(formatAcc);

    const resolvedRole = mongoUser?.role || 'user';
    const { plan: resolvedPlan, hasProAccess, isExpired: isPlanExpired } = resolveEffectivePlan(mongoUser);

    res.status(200).json({
      _id: userId,
      fullName: mongoUser?.fullName || req.user.fullName,
      email: userEmail,
      role: resolvedRole,
      plan: resolvedPlan,
      planExpiresAt: mongoUser?.planExpiresAt || null,
      isPlanExpired,
      hasProAccess,
      isOnboarded,
      nodeConfiguration: mongoUser?.nodeConfiguration || {
        reportingCurrency: 'NGN',
        fiscalYearStartMonth: 1,
        systemLock: false,
      },
      banks: banks.length > 0 ? banks : vault?.balances || [],
      assets: assets.length > 0 ? assets : vault?.assets || [],
      vendors: vendors.length > 0 ? vendors : vault?.vendors || [],
      customers: customers.length > 0 ? customers : vault?.customers || [],
      liabilities: liabilities.length > 0 ? liabilities : vault?.liabilities || [],
      revenue: revenue.length > 0 ? revenue : vault?.revenue || [],
      expense: expense.length > 0 ? expense : vault?.expenses || vault?.expense || [],
      mongoAccountCount: accounts.length,
    });
  } catch (error) {
    console.error("Dashboard Fetch Error:", error);
    res.status(500).json({ message: "Failed to fetch live database data." });
  }
};

export const completeOnboarding = async (req, res) => {
  try {
    const userId = req.user._id;
    const userEmail = req.user.email;
    const {
      accounts,
      reportingCurrency,
      balances, // Banks
      vendors,
      customers,
      liabilities,
      assets,
      revenue,
      expenses,
    } = req.body;

    const checkUser = await User.findById(userId);
    if (checkUser?.isOnboarded) {
      return res.status(400).json({ message: "Node is already activated." });
    }

    // --- 1. PREPARE THE DATA MAP ---
    const allStartingFunds = [
      ...(balances || []),
      ...(vendors || []),
      ...(customers || []),
      ...(liabilities || []),
      ...(assets || []),
      ...(revenue || []),
      ...(expenses || []),
    ];

    // --- 2. FORMAT ACCOUNTS WITH THEIR INITIAL BALANCES ---
    const formattedAccounts = (accounts || []).map((acc) => {
      const fundMatch = allStartingFunds.find((f) => f.name === acc.name || f.account === acc.name);

      return {
        user: userId,
        accountName: acc.name,
        accountCode: acc.code,
        balance: fundMatch ? parseFloat(fundMatch.balance) || 0 : 0,
        category:
          acc.code.startsWith('1') ? 'Asset' :
          acc.code.startsWith('2') ? 'Liability' :
          acc.code.startsWith('3') ? 'Equity' :
          acc.code.startsWith('4') ? 'Revenue' :
          acc.code.startsWith('5') ? 'Expense' :
          'Other',
        isSystemAccount: false,
      };
    });

    // Compute Starting Equity to balance opening Trial Balance
    let totalStartingAssets = 0;
    let totalStartingLiabilities = 0;

    for (const a of formattedAccounts) {
      if (a.category === 'Asset') totalStartingAssets += a.balance;
      if (a.category === 'Liability') totalStartingLiabilities += a.balance;
    }

    const startingNetWorth = totalStartingAssets - totalStartingLiabilities;

    const hasEquity = formattedAccounts.some((a) => a.category === 'Equity' || a.accountCode.startsWith('3'));
    if (!hasEquity) {
      formattedAccounts.push({
        user: userId,
        accountName: 'Opening Net Worth Base',
        accountCode: '310100',
        balance: startingNetWorth,
        category: 'Equity',
        isSystemAccount: true,
      });
      formattedAccounts.push({
        user: userId,
        accountName: 'Accumulated Savings / Retained Earnings',
        accountCode: '320100',
        balance: 0,
        category: 'Equity',
        isSystemAccount: true,
      });
    }

    // Standard IFRS/GAAP System Expense Account for Bank Fees, NIP Charges, Stamp Duties & SMS Alerts
    const hasBankCharges = formattedAccounts.some(
      (a) => a.accountCode === '510100' || /bank charge/i.test(a.accountName || '')
    );
    if (!hasBankCharges) {
      formattedAccounts.push({
        user: userId,
        accountName: 'Bank Charges & Transfer Fees',
        accountCode: '510100',
        balance: 0,
        category: 'Expense',
        isSystemAccount: true,
      });
    }

    await Account.insertMany(formattedAccounts);

    // --- 3. FINALIZE USER STATE IN MONGODB (PRIMARY) ---
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
        isOnboarded: true,
        'nodeConfiguration.reportingCurrency': reportingCurrency || 'NGN',
        'nodeConfiguration.fiscalYearStartMonth': 1,
      },
      { new: true }
    );

    // --- 4. OPTIONAL SYNC TO POSTGRES VAULT ---
    if (pool) {
      try {
        const treasuryData = {
          balances: balances || [],
          vendors: vendors || [],
          customers: customers || [],
          liabilities: liabilities || [],
          assets: assets || [],
          revenue: revenue || [],
          expenses: expenses || [],
          currency: reportingCurrency || 'NGN',
        };

        const pgQuery = `
          UPDATE users
          SET treasury_data = $1, is_onboarded = true
          WHERE LOWER(email) = LOWER($2)
          RETURNING *;
        `;
        await pool.query(pgQuery, [JSON.stringify(treasuryData), userEmail]);
      } catch (pgErr) {
        console.warn("⚠️ Optional PostgreSQL onboarding sync skipped:", pgErr.message);
      }
    }

    res.status(200).json({
      message: "Vault activated and opening balances calibrated.",
      isOnboarded: updatedUser.isOnboarded,
      accountCount: formattedAccounts.length,
    });
  } catch (error) {
    console.error("Onboarding Engine Error:", error);
    res.status(500).json({ message: "Database synchronization failed." });
  }
};

// GET USER PROFILE & LEDGER NODE SETTINGS
export const getUserSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('fullName email role plan planUpdatedAt planExpiresAt isVerified isOnboarded nodeConfiguration createdAt')
      .lean();

    if (!user) {
      return res.status(404).json({ message: "User node not found." });
    }

    const resolvedRole = user.role || 'user';
    const { plan: resolvedPlan, hasProAccess, isExpired: isPlanExpired } = resolveEffectivePlan(user);

    res.status(200).json({
      fullName: user.fullName,
      email: user.email,
      role: resolvedRole,
      plan: resolvedPlan,
      hasProAccess,
      isPlanExpired,
      planUpdatedAt: user.planUpdatedAt || null,
      planExpiresAt: user.planExpiresAt || null,
      isVerified: Boolean(user.isVerified),
      isOnboarded: Boolean(user.isOnboarded),
      createdAt: user.createdAt,
      nodeConfiguration: {
        reportingCurrency: user.nodeConfiguration?.reportingCurrency || 'NGN',
        fiscalYearStartMonth: user.nodeConfiguration?.fiscalYearStartMonth || 1,
        systemLock: Boolean(user.nodeConfiguration?.systemLock),
      },
    });
  } catch (error) {
    console.error("Get Settings Error:", error.message);
    res.status(500).json({ message: "Failed to load node settings." });
  }
};

// UPDATE USER PROFILE & LEDGER NODE SETTINGS
export const updateUserSettings = async (req, res) => {
  try {
    const { fullName, reportingCurrency, fiscalYearStartMonth, systemLock } = req.body;
    const update = {};

    if (fullName !== undefined) {
      const trimmed = String(fullName).trim();
      if (!trimmed) {
        return res.status(400).json({ message: "Display name cannot be empty." });
      }
      update.fullName = trimmed;
    }

    if (reportingCurrency !== undefined) {
      const allowed = ['NGN', 'USD', 'GBP', 'EUR'];
      if (!allowed.includes(reportingCurrency)) {
        return res.status(400).json({ message: "Unsupported reporting currency." });
      }
      update['nodeConfiguration.reportingCurrency'] = reportingCurrency;
    }

    if (fiscalYearStartMonth !== undefined) {
      const monthNum = parseInt(fiscalYearStartMonth, 10);
      if (isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
        return res.status(400).json({ message: "Fiscal year start month must be between 1 and 12." });
      }
      update['nodeConfiguration.fiscalYearStartMonth'] = monthNum;
    }

    if (typeof systemLock === 'boolean') {
      update['nodeConfiguration.systemLock'] = systemLock;
    }

    const updated = await User.findByIdAndUpdate(req.user._id, { $set: update }, { new: true })
      .select('fullName email isVerified isOnboarded nodeConfiguration createdAt')
      .lean();

    if (!updated) {
      return res.status(404).json({ message: "User node not found." });
    }

    res.status(200).json({
      message: "Node settings saved successfully.",
      settings: {
        fullName: updated.fullName,
        email: updated.email,
        isVerified: Boolean(updated.isVerified),
        isOnboarded: Boolean(updated.isOnboarded),
        createdAt: updated.createdAt,
        nodeConfiguration: {
          reportingCurrency: updated.nodeConfiguration?.reportingCurrency || 'NGN',
          fiscalYearStartMonth: updated.nodeConfiguration?.fiscalYearStartMonth || 1,
          systemLock: Boolean(updated.nodeConfiguration?.systemLock),
        },
      },
    });
  } catch (error) {
    console.error("Update Settings Error:", error.message);
    res.status(500).json({ message: "Failed to update node settings." });
  }
};
