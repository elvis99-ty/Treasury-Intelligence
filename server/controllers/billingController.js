import mongoose from 'mongoose';
import Payment from '../models/Payment.js';
import PlatformSetting from '../models/PlatformSetting.js';
import Announcement from '../models/Announcement.js';
import User from '../models/User.js';
import { resolveEffectivePlan } from '../middleware/authMiddleware.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const CYCLE_DURATION_DAYS = {
  monthly: 30,
  quarterly: 90,
  biannual: 180,
  annual: 365,
  lifetime: 0, // null expiry
};

const getOrCreateBillingSettings = async () => {
  let doc = await PlatformSetting.findOne({ key: 'billing' });
  if (!doc) {
    doc = await PlatformSetting.create({ key: 'billing' });
  }
  return doc;
};

const getNextReceiptNumber = async () => {
  const latest = await Payment.findOne({}).sort({ createdAt: -1 }).select('receiptNumber').lean();
  let nextSeq = 1;
  if (latest?.receiptNumber) {
    const match = String(latest.receiptNumber).match(/(\d+)$/);
    if (match) nextSeq = parseInt(match[1], 10) + 1;
  }
  return `VIC-PAY-${String(nextSeq).padStart(4, '0')}`;
};

const computeCoverageDates = (user, billingCycle, customDays) => {
  const now = new Date();
  const days =
    billingCycle === 'lifetime'
      ? 0
      : Number(customDays) > 0
      ? Number(customDays)
      : CYCLE_DURATION_DAYS[billingCycle] || 30;

  if (days <= 0) {
    return { coverageStart: now, coverageEnd: null, durationDays: 0 };
  }

  // If user is renewing an active non-expired plan, extend cleanly from their existing expiry date
  const baseDate =
    user?.planExpiresAt && new Date(user.planExpiresAt) > now ? new Date(user.planExpiresAt) : now;
  const endDate = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);

  return {
    coverageStart: now,
    coverageEnd: endDate,
    durationDays: days,
  };
};

// ============================================================================
// USER-FACING BILLING & ANNOUNCEMENT ENDPOINTS
// ============================================================================

// 1. GET BILLING DETAILS, PRO PRICING & USER'S OWN PAYMENT SUBMISSIONS
export const getBillingInfo = async (req, res) => {
  try {
    const userId = req.user._id;
    const [settings, userDoc, myPayments] = await Promise.all([
      getOrCreateBillingSettings(),
      User.findById(userId).select('fullName email role plan planExpiresAt planUpdatedAt').lean(),
      Payment.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(20)
        .select(
          'receiptNumber targetPlan billingCycle durationDays amount paymentMethod senderName senderBank transferReference status adminNote coverageStart coverageEnd createdAt verifiedAt'
        )
        .lean(),
    ]);

    const effective = resolveEffectivePlan(userDoc);

    res.status(200).json({
      settings: {
        bankName: settings.bankName || '',
        accountName: settings.accountName || 'Victechnologies',
        accountNumber: settings.accountNumber || '',
        monthlyPrice: Number(settings.monthlyPrice) || 5000,
        annualPrice: Number(settings.annualPrice) || 50000,
        whatsappNumber: settings.whatsappNumber || '',
        instructions: settings.instructions || '',
      },
      subscription: {
        plan: effective.plan,
        hasProAccess: effective.hasProAccess,
        isExpired: effective.isExpired,
        planExpiresAt: userDoc?.planExpiresAt || null,
        planUpdatedAt: userDoc?.planUpdatedAt || null,
      },
      payments: myPayments,
    });
  } catch (error) {
    console.error('Get Billing Info Error:', error.message);
    res.status(500).json({ message: 'Failed to load billing details.' });
  }
};

// 2. USER SUBMITS MANUAL BANK TRANSFER PROOF FOR SUPER ADMIN VERIFICATION
export const submitPaymentProof = async (req, res) => {
  try {
    const userId = req.user._id;
    const {
      billingCycle = 'monthly',
      amount,
      senderName,
      senderBank,
      transferReference,
      userNote,
      proofImage,
    } = req.body || {};

    if (!['monthly', 'quarterly', 'biannual', 'annual'].includes(billingCycle)) {
      return res.status(400).json({ message: 'Invalid billing cycle selected.' });
    }

    const numAmount = round2(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: 'Please enter the exact Naira amount transferred.' });
    }

    const cleanSenderName = String(senderName || '').trim();
    if (cleanSenderName.length < 2) {
      return res.status(400).json({
        message: 'Please enter the sender account name used for the transfer so we can confirm your alert.',
      });
    }

    // Validate optional receipt image (must be safe image data URL & <= 2.8MB string)
    let cleanProofImage = '';
    if (typeof proofImage === 'string' && proofImage.trim()) {
      const trimmed = proofImage.trim();
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
        return res.status(400).json({
          message: 'Receipt attachment must be a valid PNG, JPG, or WebP image.',
        });
      }
      if (trimmed.length > 2.9 * 1024 * 1024) {
        return res.status(400).json({
          message: 'Receipt image is too large. Please upload an image smaller than 2 MB.',
        });
      }
      cleanProofImage = trimmed;
    }

    // Prevent flooding multiple identical pending proofs while one is already awaiting verification
    const existingPending = await Payment.countDocuments({ user: userId, status: 'Pending' });
    if (existingPending >= 3) {
      return res.status(400).json({
        message: 'You already have pending payment proofs awaiting verification. Please wait for admin confirmation.',
      });
    }

    const receiptNumber = await getNextReceiptNumber();
    const durationDays = CYCLE_DURATION_DAYS[billingCycle] || 30;

    const payment = await Payment.create({
      receiptNumber,
      user: userId,
      customerName: req.user.fullName || 'Treasury User',
      customerEmail: req.user.email,
      targetPlan: 'pro',
      billingCycle,
      durationDays,
      amount: numAmount,
      currency: 'NGN',
      paymentMethod: 'Bank Transfer',
      senderName: cleanSenderName.slice(0, 120),
      senderBank: String(senderBank || '').trim().slice(0, 100),
      transferReference: String(transferReference || '').trim().slice(0, 140),
      proofImage: cleanProofImage,
      userNote: String(userNote || '').trim().slice(0, 500),
      status: 'Pending',
      source: 'user_proof',
    });

    res.status(201).json({
      message: `Payment proof (${receiptNumber}) submitted! Your V2 Pro plan will activate as soon as Victechnologies confirms your transfer.`,
      payment: {
        _id: payment._id,
        receiptNumber: payment.receiptNumber,
        amount: payment.amount,
        billingCycle: payment.billingCycle,
        status: payment.status,
        createdAt: payment.createdAt,
      },
    });
  } catch (error) {
    console.error('Submit Payment Proof Error:', error.message);
    res.status(500).json({ message: 'Could not submit payment proof. Please try again.' });
  }
};

// 3. USER: GET ACTIVE PLATFORM ANNOUNCEMENTS
export const getActiveAnnouncements = async (req, res) => {
  try {
    const now = new Date();
    const items = await Announcement.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('title message type createdAt expiresAt')
      .lean();

    res.status(200).json({ announcements: items });
  } catch (error) {
    console.error('Get Active Announcements Error:', error.message);
    res.status(500).json({ message: 'Failed to load announcements.' });
  }
};

// ============================================================================
// SUPER ADMIN REVENUE, PAYMENTS & ANNOUNCEMENT ENDPOINTS
// ============================================================================

// 4. SUPER ADMIN: FULL REVENUE OVERVIEW & PAYMENTS LEDGER
export const getAdminRevenueOverview = async (req, res) => {
  try {
    const now = new Date();
    const startOfThisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const startOfLastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [payments, paidUsers, settings] = await Promise.all([
      Payment.find({}).sort({ createdAt: -1 }).limit(500).lean(),
      User.find({ role: { $ne: 'superadmin' }, plan: { $in: ['pro', 'beta'] } })
        .select('fullName email plan planExpiresAt planUpdatedAt')
        .lean(),
      getOrCreateBillingSettings(),
    ]);

    let totalRevenue = 0;
    let thisMonthRevenue = 0;
    let lastMonthRevenue = 0;
    let refundedTotal = 0;
    let pendingCount = 0;
    let paidCount = 0;

    // Latest paid payment per user for MRR calculation
    const latestPaidByUser = new Map();

    for (const p of payments) {
      if (p.status === 'Pending') {
        pendingCount += 1;
      } else if (p.status === 'Refunded') {
        refundedTotal = round2(refundedTotal + (Number(p.amount) || 0));
      } else if (p.status === 'Paid') {
        paidCount += 1;
        const amt = Number(p.amount) || 0;
        totalRevenue = round2(totalRevenue + amt);
        const dt = new Date(p.verifiedAt || p.createdAt);
        if (dt >= startOfThisMonth) {
          thisMonthRevenue = round2(thisMonthRevenue + amt);
        } else if (dt >= startOfLastMonth && dt < startOfThisMonth) {
          lastMonthRevenue = round2(lastMonthRevenue + amt);
        }

        const uid = String(p.user);
        if (!latestPaidByUser.has(uid)) {
          latestPaidByUser.set(uid, p);
        }
      }
    }

    let activePaidUsers = 0;
    let expiringSoonCount = 0;
    let expiredPaidUsers = 0;
    let mrr = 0;

    for (const u of paidUsers) {
      const exp = u.planExpiresAt ? new Date(u.planExpiresAt) : null;
      const isExpired = Boolean(exp && exp < now);
      if (isExpired) {
        expiredPaidUsers += 1;
      } else {
        activePaidUsers += 1;
        if (exp && exp <= sevenDaysAhead) {
          expiringSoonCount += 1;
        }
        // Compute monthly equivalent MRR from user's latest Paid receipt
        const lastPay = latestPaidByUser.get(String(u._id));
        if (lastPay) {
          const amt = Number(lastPay.amount) || 0;
          if (lastPay.billingCycle === 'monthly') mrr = round2(mrr + amt);
          else if (lastPay.billingCycle === 'quarterly') mrr = round2(mrr + amt / 3);
          else if (lastPay.billingCycle === 'biannual') mrr = round2(mrr + amt / 6);
          else if (lastPay.billingCycle === 'annual') mrr = round2(mrr + amt / 12);
        }
      }
    }

    res.status(200).json({
      kpis: {
        totalRevenue,
        thisMonthRevenue,
        lastMonthRevenue,
        mrr,
        refundedTotal,
        paidCount,
        pendingCount,
        activePaidUsers,
        expiringSoonCount,
        expiredPaidUsers,
      },
      settings: {
        bankName: settings.bankName || '',
        accountName: settings.accountName || 'Victechnologies',
        accountNumber: settings.accountNumber || '',
        monthlyPrice: Number(settings.monthlyPrice) || 5000,
        annualPrice: Number(settings.annualPrice) || 50000,
        whatsappNumber: settings.whatsappNumber || '',
        instructions: settings.instructions || '',
      },
      payments,
    });
  } catch (error) {
    console.error('Admin Revenue Overview Error:', error.message);
    res.status(500).json({ message: 'Failed to load revenue & payments data.' });
  }
};

// 5. SUPER ADMIN: UPDATE VICTECHNOLOGIES BANK & PRICING SETTINGS
export const updateBillingSettingsAdmin = async (req, res) => {
  try {
    const {
      bankName,
      accountName,
      accountNumber,
      monthlyPrice,
      annualPrice,
      whatsappNumber,
      instructions,
    } = req.body || {};

    const settings = await getOrCreateBillingSettings();
    if (bankName !== undefined) settings.bankName = String(bankName).trim().slice(0, 100);
    if (accountName !== undefined) settings.accountName = String(accountName).trim().slice(0, 120);
    if (accountNumber !== undefined) settings.accountNumber = String(accountNumber).trim().slice(0, 40);
    if (monthlyPrice !== undefined) settings.monthlyPrice = Math.max(0, round2(monthlyPrice));
    if (annualPrice !== undefined) settings.annualPrice = Math.max(0, round2(annualPrice));
    if (whatsappNumber !== undefined) settings.whatsappNumber = String(whatsappNumber).trim().slice(0, 30);
    if (instructions !== undefined) settings.instructions = String(instructions).trim().slice(0, 600);

    await settings.save();

    res.status(200).json({
      message: 'Victechnologies billing & bank details updated successfully.',
      settings,
    });
  } catch (error) {
    console.error('Update Billing Settings Error:', error.message);
    res.status(500).json({ message: 'Failed to update billing settings.' });
  }
};

// 6. SUPER ADMIN: MANUALLY RECORD CONFIRMED BANK PAYMENT & UPGRADE USER
export const recordManualPaymentAdmin = async (req, res) => {
  try {
    const {
      userId,
      amount,
      targetPlan = 'pro',
      billingCycle = 'monthly',
      transferReference = '',
      senderBank = '',
      adminNote = '',
    } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Please select a valid user.' });
    }
    if (!['pro', 'beta'].includes(targetPlan)) {
      return res.status(400).json({ message: "Target plan must be 'pro' or 'beta'." });
    }
    if (!Object.keys(CYCLE_DURATION_DAYS).includes(billingCycle)) {
      return res.status(400).json({ message: 'Invalid billing cycle.' });
    }

    const numAmount = round2(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than ₦0.00.' });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    const receiptNumber = await getNextReceiptNumber();
    const { coverageStart, coverageEnd, durationDays } = computeCoverageDates(targetUser, billingCycle);

    const payment = await Payment.create({
      receiptNumber,
      user: targetUser._id,
      customerName: targetUser.fullName,
      customerEmail: targetUser.email,
      targetPlan,
      billingCycle,
      durationDays,
      amount: numAmount,
      currency: 'NGN',
      paymentMethod: 'Bank Transfer',
      senderName: targetUser.fullName,
      senderBank: String(senderBank || '').trim().slice(0, 100),
      transferReference: String(transferReference || '').trim().slice(0, 140),
      adminNote: String(adminNote || '').trim().slice(0, 500),
      status: 'Paid',
      source: 'admin_manual',
      coverageStart,
      coverageEnd,
      verifiedBy: req.user.fullName || req.user.email,
      verifiedAt: new Date(),
    });

    if (targetUser.role !== 'superadmin') {
      targetUser.plan = targetPlan;
      targetUser.planUpdatedAt = new Date();
      targetUser.planExpiresAt = coverageEnd;
      await targetUser.save();
    }

    res.status(201).json({
      message: `Recorded ${receiptNumber} (₦${numAmount.toLocaleString()}) and activated ${targetPlan.toUpperCase()} for ${targetUser.fullName}.`,
      payment,
    });
  } catch (error) {
    console.error('Record Manual Payment Error:', error.message);
    res.status(500).json({ message: 'Failed to record payment.' });
  }
};

// 7. SUPER ADMIN: 1-CLICK APPROVE USER PAYMENT PROOF & ACTIVATE PRO (ATOMIC)
export const approvePaymentProofAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { adminNote = '', targetPlan } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid payment identifier.' });
    }

    // Atomic claim so double-clicking Approve can NEVER double-extend a subscription
    const payment = await Payment.findOneAndUpdate(
      { _id: id, status: 'Pending' },
      {
        $set: {
          status: 'Paid',
          verifiedBy: req.user.fullName || req.user.email,
          verifiedAt: new Date(),
          adminNote: String(adminNote || '').trim().slice(0, 500),
        },
      },
      { new: true }
    );

    if (!payment) {
      return res.status(409).json({
        message: 'This payment proof has already been processed or does not exist.',
      });
    }

    const targetUser = await User.findById(payment.user);
    const chosenPlan = ['pro', 'beta'].includes(targetPlan) ? targetPlan : payment.targetPlan || 'pro';

    if (targetUser) {
      const { coverageStart, coverageEnd, durationDays } = computeCoverageDates(
        targetUser,
        payment.billingCycle,
        payment.durationDays
      );
      payment.targetPlan = chosenPlan;
      payment.coverageStart = coverageStart;
      payment.coverageEnd = coverageEnd;
      payment.durationDays = durationDays;
      await payment.save();

      if (targetUser.role !== 'superadmin') {
        targetUser.plan = chosenPlan;
        targetUser.planUpdatedAt = new Date();
        targetUser.planExpiresAt = coverageEnd;
        await targetUser.save();
      }
    }

    res.status(200).json({
      message: `Payment ${payment.receiptNumber} confirmed! ${payment.customerName} is now on V2 ${chosenPlan.toUpperCase()}.`,
      payment,
    });
  } catch (error) {
    console.error('Approve Payment Error:', error.message);
    res.status(500).json({ message: 'Failed to approve payment proof.' });
  }
};

// 8. SUPER ADMIN: DECLINE A PENDING PAYMENT PROOF WITH REASON
export const declinePaymentProofAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const reason = String(req.body?.adminNote || '').trim();

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid payment identifier.' });
    }

    const payment = await Payment.findOneAndUpdate(
      { _id: id, status: 'Pending' },
      {
        $set: {
          status: 'Declined',
          adminNote: reason || 'Payment could not be confirmed in our bank statement. Please contact support.',
          verifiedBy: req.user.fullName || req.user.email,
          verifiedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!payment) {
      return res.status(409).json({ message: 'Payment proof already processed or not found.' });
    }

    res.status(200).json({
      message: `Payment proof ${payment.receiptNumber} declined.`,
      payment,
    });
  } catch (error) {
    console.error('Decline Payment Error:', error.message);
    res.status(500).json({ message: 'Failed to decline payment proof.' });
  }
};

// 9. SUPER ADMIN: AUDIT-SAFE REFUND / VOID A PAID RECORD
export const refundPaymentAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason = '', downgradeUser = true } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid payment identifier.' });
    }

    const payment = await Payment.findOneAndUpdate(
      { _id: id, status: 'Paid' },
      {
        $set: {
          status: 'Refunded',
          refundedAt: new Date(),
          adminNote: String(reason || 'Marked refunded by Super Admin').trim().slice(0, 500),
        },
      },
      { new: true }
    );

    if (!payment) {
      return res.status(409).json({ message: 'Only Paid records can be refunded.' });
    }

    if (downgradeUser) {
      const targetUser = await User.findById(payment.user);
      if (targetUser && targetUser.role !== 'superadmin') {
        targetUser.plan = 'free';
        targetUser.planExpiresAt = null;
        targetUser.planUpdatedAt = new Date();
        await targetUser.save();
      }
    }

    res.status(200).json({
      message: `Receipt ${payment.receiptNumber} marked as Refunded.`,
      payment,
    });
  } catch (error) {
    console.error('Refund Payment Error:', error.message);
    res.status(500).json({ message: 'Failed to refund payment.' });
  }
};

// 10. SUPER ADMIN: PLATFORM ANNOUNCEMENTS CRUD
export const getAllAnnouncementsAdmin = async (req, res) => {
  try {
    const items = await Announcement.find({}).sort({ createdAt: -1 }).limit(100).lean();
    res.status(200).json({ announcements: items });
  } catch (error) {
    console.error('Admin Get Announcements Error:', error.message);
    res.status(500).json({ message: 'Failed to load announcements.' });
  }
};

export const createAnnouncementAdmin = async (req, res) => {
  try {
    const { title, message, type = 'info', expiresAt = null } = req.body || {};
    const cleanTitle = String(title || '').trim();
    const cleanMessage = String(message || '').trim();

    if (cleanTitle.length < 3 || cleanMessage.length < 5) {
      return res.status(400).json({ message: 'Please enter both a title and announcement message.' });
    }

    const item = await Announcement.create({
      title: cleanTitle.slice(0, 140),
      message: cleanMessage.slice(0, 800),
      type: ['info', 'feature', 'warning'].includes(type) ? type : 'info',
      isActive: true,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      createdBy: req.user.fullName || req.user.email,
    });

    res.status(201).json({
      message: 'Announcement published to all logged-in users.',
      announcement: item,
    });
  } catch (error) {
    console.error('Create Announcement Error:', error.message);
    res.status(500).json({ message: 'Failed to publish announcement.' });
  }
};

export const updateAnnouncementAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive, title, message, type } = req.body || {};

    const item = await Announcement.findById(id);
    if (!item) return res.status(404).json({ message: 'Announcement not found.' });

    if (typeof isActive === 'boolean') item.isActive = isActive;
    if (typeof title === 'string' && title.trim()) item.title = title.trim().slice(0, 140);
    if (typeof message === 'string' && message.trim()) item.message = message.trim().slice(0, 800);
    if (['info', 'feature', 'warning'].includes(type)) item.type = type;

    await item.save();
    res.status(200).json({
      message: item.isActive ? 'Announcement activated.' : 'Announcement paused.',
      announcement: item,
    });
  } catch (error) {
    console.error('Update Announcement Error:', error.message);
    res.status(500).json({ message: 'Failed to update announcement.' });
  }
};

export const deleteAnnouncementAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const resDel = await Announcement.deleteOne({ _id: id });
    if (!resDel.deletedCount) return res.status(404).json({ message: 'Announcement not found.' });
    res.status(200).json({ message: 'Announcement deleted.' });
  } catch (error) {
    console.error('Delete Announcement Error:', error.message);
    res.status(500).json({ message: 'Failed to delete announcement.' });
  }
};
