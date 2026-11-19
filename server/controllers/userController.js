import User from '../models/User.js';
import Account from '../models/Account.js';
import pool from '../db.js';

export const getDashboardData = async (req, res) => {
  try {
    const userId = req.user._id;
    const userEmail = req.user.email;

    // 1. Fetch REAL status from PostgreSQL
    const pgResult = await pool.query(
      "SELECT is_onboarded, treasury_data FROM users WHERE LOWER(email) = LOWER($1)",
      [userEmail]
    );

    const userRow = pgResult.rows[0];
    const vault = userRow?.treasury_data || {};

    // 2. Fetch Account Count from MongoDB
    const mongoAccountCount = await Account.countDocuments({ user: userId });

    res.status(200).json({
      fullName: req.user.fullName,
      email: userEmail,
      // CRITICAL: Use the DB value, not a hardcoded 'true'
      isOnboarded: userRow?.is_onboarded || false, 
      banks: vault.balances || [],
      assets: vault.assets || [],
      vendors: vault.vendors || [],
      customers: vault.customers || [],
      liabilities: vault.liabilities || [],
      revenue : vault.revenue || [],
      expense : vault.expense || [],
      mongoAccountCount: mongoAccountCount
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
      balances, // These are your Banks
      vendors, 
      customers, 
      liabilities, 
      assets, 
      revenue, 
      expenses 
    } = req.body;

    const checkUser = await User.findById(userId);
    if (checkUser.isOnboarded) {
      return res.status(400).json({ message: "Node is already activated." });
    }

    // --- 1. PREPARE THE DATA MAP ---
    // We combine all the specific fund arrays into one list so we can find balances easily
    const allStartingFunds = [
      ...(balances || []),
      ...(vendors || []),
      ...(customers || []),
      ...(liabilities || []),
      ...(assets || []),
      ...(revenue || []),
      ...(expenses || [])
    ];

    // --- 2. FORMAT ACCOUNTS WITH THEIR INITIAL BALANCES ---
    const formattedAccounts = (accounts || []).map(acc => {
      // Look for a match in the starting funds based on the name or account field
      const fundMatch = allStartingFunds.find(f => (f.name === acc.name || f.account === acc.name));
      
      return {
        user: userId,
        accountName: acc.name,
        accountCode: acc.code,
        // CRITICAL: We inject the actual starting balance here
        balance: fundMatch ? parseFloat(fundMatch.balance) : 0, 
        category:
          acc.code.startsWith('1') ? 'Asset' :      // Banks, Customers, Fixed Assets
          acc.code.startsWith('2') ? 'Liability' :  // Vendors, Loans
          acc.code.startsWith('3') ? 'Equity' :     // Owners Equity
          acc.code.startsWith('4') ? 'Revenue' :    // Salary, Sales
          acc.code.startsWith('5') ? 'Expense' :    // Rent, Food, Clothes
          'Other',
        isSystemAccount: false 
      };
    });

    // Save to MongoDB (Your Live Ledger)
    // Compute Starting Equity to balance opening Trial Balance
    let totalStartingAssets = 0;
    let totalStartingLiabilities = 0;

    for (const a of formattedAccounts) {
      if (a.category === 'Asset') totalStartingAssets += a.balance;
      if (a.category === 'Liability') totalStartingLiabilities += a.balance;
    }

    const startingNetWorth = totalStartingAssets - totalStartingLiabilities;

    // Automatically seed core Equity accounts if not present
    const hasEquity = formattedAccounts.some(a => a.category === 'Equity' || a.accountCode.startsWith('3'));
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

    await Account.insertMany(formattedAccounts);

    // --- 3. SYNC TO POSTGRES (Your Security Vault) ---
    const treasuryData = {
      balances: balances || [],
      vendors: vendors || [],
      customers: customers || [],
      liabilities: liabilities || [],
      assets: assets || [],
      revenue: revenue || [],
      expenses: expenses || [],
      currency: reportingCurrency || 'NGN'
    };

    const pgQuery = `
      UPDATE users
      SET treasury_data = $1, is_onboarded = true
      WHERE LOWER(email) = LOWER($2)
      RETURNING *;
    `;
    await pool.query(pgQuery, [JSON.stringify(treasuryData), userEmail]);

    // --- 4. FINALIZE USER STATE ---
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { 
        isOnboarded: true, 
        'nodeConfiguration.reportingCurrency': reportingCurrency || 'NGN',
        'nodeConfiguration.fiscalYearStartMonth': 4 
      },
      { new: true }
    ).select("-password");

    res.status(200).json({ 
      message: "Node activated. Ledger and Vault synchronized.", 
      user: updatedUser 
    });

  } catch (error) {
    console.error("Onboarding Error:", error);
    res.status(500).json({ message: "Failed to initialize node configuration." });
  }
};