import mongoose from 'mongoose';
import User from '../models/User.js';
import Account from '../models/Account.js';
import JournalEntry from '../models/JournalEntry.js';
import FiscalYear from '../models/FiscalYear.js';
import BankReconciliation from '../models/BankReconciliation.js';
import Budget from '../models/Budget.js';
import Feedback from '../models/Feedback.js';
import pool from '../db.js';

/**
 * Privacy-First Super Admin Overview
 * Returns ONLY platform health, aggregate counts, and user account metadata.
 * NEVER returns user account balances, transaction amounts, or ledger narrations.
 */
export const getAdminOverview = async (req, res) => {
  try {
    const [users, accountStats, journalStats, fiscalStats] = await Promise.all([
      User.find({})
        .select('fullName email role plan planUpdatedAt planExpiresAt isVerified isOnboarded isSuspended lastLoginAt nodeConfiguration createdAt updatedAt')
        .sort({ createdAt: -1 })
        .lean(),
      Account.aggregate([
        {
          $group: {
            _id: '$user',
            total: { $sum: 1 },
            active: {
              $sum: {
                $cond: [{ $eq: ['$isActive', false] }, 0, 1],
              },
            },
          },
        },
      ]),
      JournalEntry.aggregate([
        {
          $group: {
            _id: '$user',
            total: { $sum: 1 },
            posted: {
              $sum: {
                $cond: [{ $eq: ['$status', 'Posted'] }, 1, 0],
              },
            },
            draft: {
              $sum: {
                $cond: [{ $eq: ['$status', 'Draft'] }, 1, 0],
              },
            },
            lastActivityAt: { $max: '$updatedAt' },
          },
        },
      ]),
      FiscalYear.aggregate([
        {
          $group: {
            _id: '$user',
            total: { $sum: 1 },
            closedYears: {
              $sum: {
                $cond: ['$isYearClosed', 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const accMap = new Map(accountStats.map((s) => [String(s._id), s]));
    const jrMap = new Map(journalStats.map((s) => [String(s._id), s]));
    const fyMap = new Map(fiscalStats.map((s) => [String(s._id), s]));

    let verifiedUsers = 0;
    let onboardedUsers = 0;
    let suspendedUsers = 0;
    let lockedLedgers = 0;
    let superAdminCount = 0;
    let freeUsers = 0;
    let betaUsers = 0;
    let proUsers = 0;
    let totalAccounts = 0;
    let totalVouchers = 0;
    let postedVouchers = 0;
    let draftVouchers = 0;

    const directory = users.map((u) => {
      const idStr = String(u._id);
      const aStat = accMap.get(idStr);
      const jStat = jrMap.get(idStr);
      const fStat = fyMap.get(idStr);

      const isVerified = Boolean(u.isVerified);
      const isOnboarded = Boolean(u.isOnboarded);
      const isSuspended = Boolean(u.isSuspended);
      const systemLock = Boolean(u.nodeConfiguration?.systemLock);
      const role = u.role || 'user';
      const plan = role === 'superadmin' ? 'pro' : (u.plan || 'free');

      if (isVerified) verifiedUsers += 1;
      if (isOnboarded) onboardedUsers += 1;
      if (isSuspended) suspendedUsers += 1;
      if (systemLock) lockedLedgers += 1;
      if (role === 'superadmin') superAdminCount += 1;
      if (plan === 'pro') proUsers += 1;
      else if (plan === 'beta') betaUsers += 1;
      else freeUsers += 1;

      const accountCount = aStat?.total || 0;
      const activeAccountCount = aStat?.active || 0;
      const userTotalVouchers = jStat?.total || 0;
      const userPostedVouchers = jStat?.posted || 0;
      const userDraftVouchers = jStat?.draft || 0;

      totalAccounts += accountCount;
      totalVouchers += userTotalVouchers;
      postedVouchers += userPostedVouchers;
      draftVouchers += userDraftVouchers;

      return {
        _id: u._id,
        fullName: u.fullName,
        email: u.email,
        role,
        plan,
        hasProAccess: role === 'superadmin' || plan === 'pro' || plan === 'beta',
        planUpdatedAt: u.planUpdatedAt || null,
        planExpiresAt: u.planExpiresAt || null,
        isVerified,
        isOnboarded,
        isSuspended,
        systemLock,
        reportingCurrency: u.nodeConfiguration?.reportingCurrency || 'NGN',
        fiscalYearStartMonth: u.nodeConfiguration?.fiscalYearStartMonth || 1,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt || null,
        lastActivityAt: jStat?.lastActivityAt || u.lastLoginAt || u.updatedAt || u.createdAt,
        accountCount,
        activeAccountCount,
        totalVoucherCount: userTotalVouchers,
        postedVoucherCount: userPostedVouchers,
        draftVoucherCount: userDraftVouchers,
        fiscalYearCount: fStat?.total || 0,
        closedFiscalYearCount: fStat?.closedYears || 0,
      };
    });

    const totalUsers = users.length;

    res.status(200).json({
      privacyMode: 'METADATA_ONLY',
      kpis: {
        totalUsers,
        superAdminCount,
        freeUsers,
        betaUsers,
        proUsers,
        verifiedUsers,
        pendingVerification: totalUsers - verifiedUsers,
        onboardedUsers,
        pendingOnboarding: Math.max(0, verifiedUsers - onboardedUsers),
        suspendedUsers,
        lockedLedgers,
        totalAccounts,
        totalVouchers,
        postedVouchers,
        draftVouchers,
      },
      systemHealth: {
        mongoConnected: mongoose.connection.readyState === 1,
        mongoState: mongoose.connection.readyState === 1 ? 'Connected' : 'Reconnecting',
        smtpConfigured: Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS),
        postgresAvailable: Boolean(pool),
        uptimeSeconds: Math.floor(process.uptime()),
        nodeEnv: process.env.NODE_ENV || 'development',
        timestamp: new Date().toISOString(),
      },
      users: directory,
    });
  } catch (error) {
    console.error('Admin Overview Error:', error.message);
    res.status(500).json({ message: 'Failed to load platform oversight metrics.' });
  }
};

/**
 * 1-Click Manual OTP Verification
 * Helps verify legitimate users if email delivery is delayed or blocked.
 */
export const manualVerifyUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid user identifier.' });
    }

    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    if (target.isVerified) {
      return res.status(200).json({
        message: `${target.fullName} is already verified.`,
        user: { _id: target._id, email: target.email, isVerified: true },
      });
    }

    target.isVerified = true;
    target.otp = undefined;
    target.otpExpires = undefined;
    target.otpAttempts = 0;
    target.otpLockUntil = undefined;
    await target.save();

    // Optional PostgreSQL vault sync (matches verifyOtp behavior)
    if (pool) {
      try {
        await pool.query(
          `INSERT INTO users (full_name, email, password) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING`,
          [target.fullName, target.email, target.password]
        );
      } catch (pgErr) {
        console.warn('Admin manualVerify Postgres sync notice:', pgErr.message);
      }
    }

    res.status(200).json({
      message: `${target.fullName} (${target.email}) has been manually verified.`,
      user: { _id: target._id, email: target.email, isVerified: true },
    });
  } catch (error) {
    console.error('Admin Verify User Error:', error.message);
    res.status(500).json({ message: 'Failed to verify user account.' });
  }
};

/**
 * Update User Status (Suspend / Reactivate Account or Lock / Unlock Ledger Postings)
 */
export const updateUserAdminStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isSuspended, systemLock } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid user identifier.' });
    }

    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    const isSelf = String(target._id) === String(req.user._id);

    if (typeof isSuspended === 'boolean') {
      if (isSuspended && (isSelf || target.role === 'superadmin')) {
        return res.status(403).json({
          message: 'Super Admin accounts cannot be suspended.',
        });
      }
      target.isSuspended = isSuspended;
    }

    if (typeof systemLock === 'boolean') {
      if (!target.nodeConfiguration) {
        target.nodeConfiguration = {};
      }
      target.nodeConfiguration.systemLock = systemLock;
    }

    await target.save();

    const actions = [];
    if (typeof isSuspended === 'boolean') {
      actions.push(isSuspended ? 'account suspended' : 'account reactivated');
    }
    if (typeof systemLock === 'boolean') {
      actions.push(systemLock ? 'ledger postings locked' : 'ledger postings unlocked');
    }

    res.status(200).json({
      message: `${target.fullName}: ${actions.join(' & ') || 'status updated'}.`,
      user: {
        _id: target._id,
        email: target.email,
        isSuspended: Boolean(target.isSuspended),
        systemLock: Boolean(target.nodeConfiguration?.systemLock),
      },
    });
  } catch (error) {
    console.error('Admin Update Status Error:', error.message);
    res.status(500).json({ message: 'Failed to update user account status.' });
  }
};

/**
 * Permanently Delete a Non-Admin User and All Their Ledger Data
 * Strictly blocks deleting self or any Super Admin account.
 */
export const deleteUserAndData = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid user identifier.' });
    }

    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    if (String(target._id) === String(req.user._id) || target.role === 'superadmin') {
      return res.status(403).json({
        message: 'Super Admin accounts are protected and cannot be deleted.',
      });
    }

    const [accRes, jrRes, fyRes] = await Promise.all([
      Account.deleteMany({ user: target._id }),
      JournalEntry.deleteMany({ user: target._id }),
      FiscalYear.deleteMany({ user: target._id }),
      BankReconciliation.deleteMany({ user: target._id }),
      Budget.deleteMany({ user: target._id }),
      Feedback.deleteMany({ user: target._id }),
    ]);

    await User.deleteOne({ _id: target._id });

    // Optional PostgreSQL cleanup if present
    if (pool) {
      try {
        await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [target.email]);
      } catch (pgErr) {
        console.warn('Admin delete Postgres cleanup notice:', pgErr.message);
      }
    }

    res.status(200).json({
      message: `Removed ${target.fullName} (${target.email}) and wiped all associated ledger records.`,
      removed: {
        accounts: accRes.deletedCount || 0,
        journals: jrRes.deletedCount || 0,
        fiscalYears: fyRes.deletedCount || 0,
      },
    });
  } catch (error) {
    console.error('Admin Delete User Error:', error.message);
    res.status(500).json({ message: 'Failed to remove user account.' });
  }
};

/**
 * Promote or Demote a User's Plan Tier (Free | Beta | Pro)
 * Super Admin accounts always retain unrestricted full access.
 */
export const updateUserPlan = async (req, res) => {
  try {
    const { id } = req.params;
    const { plan } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid user identifier.' });
    }

    const allowed = ['free', 'beta', 'pro'];
    if (!allowed.includes(plan)) {
      return res.status(400).json({ message: 'Plan must be free, beta, or pro.' });
    }

    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    if (target.role === 'superadmin' && plan !== 'pro') {
      return res.status(403).json({
        message: 'Super Admin accounts have permanent unrestricted access to all features.',
      });
    }

    target.plan = plan;
    target.planUpdatedAt = new Date();
    await target.save();

    const LABELS = {
      free: 'V1 Free',
      beta: 'V2 Beta (Early Access)',
      pro: 'V2 Pro',
    };

    res.status(200).json({
      message: `${target.fullName} switched to ${LABELS[plan]}.`,
      user: {
        _id: target._id,
        email: target.email,
        plan: target.plan,
        planUpdatedAt: target.planUpdatedAt,
      },
    });
  } catch (error) {
    console.error('Admin Update Plan Error:', error.message);
    res.status(500).json({ message: 'Failed to update user plan tier.' });
  }
};
