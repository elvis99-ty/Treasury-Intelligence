import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const secret = process.env.JWT_SECRET || 'super_something_very_special';
      const decoded = jwt.verify(token, secret);

      // Never expose password hash or OTP verification secrets on req.user
      req.user = await User.findById(decoded.id).select(
        '-password -otp -otpExpires -otpAttempts -otpLockUntil'
      );

      if (!req.user) {
        return res.status(401).json({
          message: 'Session expired or account no longer exists. Please sign in again.',
          code: 'AUTH_INVALID',
        });
      }

      if (req.user.isSuspended) {
        return res.status(403).json({
          message: 'Your account has been suspended. Please contact the platform administrator.',
          code: 'ACCOUNT_SUSPENDED',
        });
      }

      // Invalidate any JWT issued prior to a password reset
      if (req.user.passwordChangedAt && decoded.iat) {
        const changedTs = Math.floor(new Date(req.user.passwordChangedAt).getTime() / 1000);
        if (decoded.iat < changedTs) {
          return res.status(401).json({
            message: 'Your password was recently changed. Please sign in again.',
            code: 'SESSION_INVALIDATED',
          });
        }
      }

      return next();
    } catch (error) {
      return res.status(401).json({
        message: 'Your session is invalid or expired. Please sign in again.',
        code: 'AUTH_EXPIRED',
      });
    }
  }

  return res.status(401).json({
    message: 'Authentication required. Please sign in.',
    code: 'AUTH_MISSING',
  });
};

export const requireSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'superadmin') {
    return res.status(403).json({
      message: 'Super Admin access required.',
    });
  }
  return next();
};

/**
 * Resolves a user's effective plan tier, automatically downgrading expired paid plans to 'free'.
 * Super Admin accounts never expire and always have 'pro' access.
 */
export const resolveEffectivePlan = (user) => {
  if (!user) return { plan: 'free', isExpired: false, hasProAccess: false };
  if (user.role === 'superadmin') {
    return { plan: 'pro', isExpired: false, hasProAccess: true };
  }
  const rawPlan = user.plan || 'free';
  if (rawPlan === 'free') {
    return { plan: 'free', isExpired: false, hasProAccess: false };
  }
  if (user.planExpiresAt && new Date(user.planExpiresAt) < new Date()) {
    return { plan: 'free', isExpired: true, hasProAccess: false };
  }
  return {
    plan: rawPlan,
    isExpired: false,
    hasProAccess: rawPlan === 'pro' || rawPlan === 'beta',
  };
};

/**
 * Plan-tier access guard for V2 Pro / Beta features.
 * Super Admin accounts are never restricted; expired plans are automatically gated.
 */
export const requirePlan = (...allowedPlans) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required.' });
  }
  if (req.user.role === 'superadmin') {
    return next();
  }
  const { plan: currentPlan, isExpired } = resolveEffectivePlan(req.user);
  if (allowedPlans.includes(currentPlan)) {
    return next();
  }
  return res.status(403).json({
    message: isExpired
      ? 'Your Treasury Intelligence Pro subscription has expired. Renew to restore V2 Pro access.'
      : 'This feature requires a Treasury Intelligence Pro or Beta plan.',
    code: isExpired ? 'PLAN_EXPIRED' : 'PLAN_UPGRADE_REQUIRED',
    currentPlan,
    isExpired,
    requiredPlans: allowedPlans,
  });
};
