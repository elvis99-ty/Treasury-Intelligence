import crypto from 'crypto';
import pool from '../db.js';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import { sendOtpEmail } from '../utils/emailService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validatePasswordStrength = (password) => {
  if (typeof password !== 'string' || password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    return 'Password must include at least one special character (e.g. @, #, $, !).';
  }
  if (password.length > 128) {
    return 'Password cannot exceed 128 characters.';
  }
  return null;
};

const generateSecureOtp = () => crypto.randomInt(100000, 1000000).toString();

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'super_something_very_special', {
    expiresIn: '30d',
  });
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ message: 'Email address and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    // Uniform error for unknown email or wrong password to prevent account enumeration
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (!user.isVerified) {
      return res.status(401).json({
        message: 'Your email address is not verified yet. Please verify with your 6-digit OTP code.',
      });
    }

    if (user.isSuspended) {
      return res.status(403).json({
        message: 'This account has been suspended. Please contact the platform administrator.',
        code: 'ACCOUNT_SUSPENDED',
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    // --- FETCH ONBOARDING STATUS (MongoDB primary, optional Postgres sync) ---
    let isOnboarded = Boolean(user.isOnboarded);
    if (pool && !isOnboarded) {
      try {
        const pgUser = await pool.query(
          'SELECT is_onboarded FROM users WHERE LOWER(email) = LOWER($1)',
          [user.email]
        );
        if (pgUser.rows.length > 0 && pgUser.rows[0].is_onboarded) {
          isOnboarded = true;
        }
      } catch (pgErr) {
        console.warn('Postgres status check warning:', pgErr.message);
      }
    }

    res.status(200).json({
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      role: user.role || 'user',
      plan: user.role === 'superadmin' ? 'pro' : (user.plan || 'free'),
      isOnboarded,
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error('Login Error:', error.message);
    res.status(500).json({ message: 'Unable to sign in right now. Please try again.' });
  }
};

export const register = async (req, res) => {
  try {
    const { fullName, email, password } = req.body || {};

    if (
      typeof fullName !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !fullName.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({ message: 'Full name, email address, and password are required.' });
    }

    const cleanName = fullName.trim().slice(0, 100);
    const cleanEmail = email.trim().toLowerCase();

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }

    const passErr = validatePasswordStrength(password);
    if (passErr) {
      return res.status(400).json({ message: passErr });
    }

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email address already exists.' });
    }

    const otp = generateSecureOtp();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    const hashedPassword = await bcrypt.hash(password, 10);

    // Explicitly whitelist fields (prevents mass assignment of role, plan, isVerified, etc.)
    const newUser = new User({
      fullName: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      role: 'user',
      plan: 'free',
      isVerified: false,
      isOnboarded: false,
      otp,
      otpExpires,
      otpAttempts: 0,
      otpLockUntil: null,
    });

    await newUser.save();

    const emailResult = await sendOtpEmail(cleanEmail, otp, 'Account Verification');

    res.status(201).json({
      message: emailResult.sent
        ? 'Account created! Check your email inbox (and spam folder) for your 6-digit verification code.'
        : 'Account created! Email delivery is not configured on the server — contact admin for verification.',
      emailSent: Boolean(emailResult.sent),
    });
  } catch (error) {
    console.error('Registration Error:', error.message);
    res.status(500).json({ message: 'Registration could not be completed. Please try again.' });
  }
};

export const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    if (typeof email !== 'string' || typeof otp !== 'string' || !email.trim() || !otp.trim()) {
      return res.status(400).json({ message: 'Email address and 6-digit verification code are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification code.' });
    }

    // Check brute force lock
    if (user.otpLockUntil && user.otpLockUntil > new Date()) {
      const waitMinutes = Math.ceil((user.otpLockUntil - new Date()) / 60000);
      return res.status(429).json({
        message: `Too many failed verification attempts. Try again in ${waitMinutes} minute(s).`,
      });
    }

    if (!user.otp || user.otp !== otp.trim()) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= 5) {
        user.otpLockUntil = new Date(Date.now() + 15 * 60 * 1000);
        user.otp = undefined;
        user.otpExpires = undefined;
        await user.save();
        return res.status(429).json({
          message: 'Maximum verification attempts exceeded. Locked for 15 minutes. Please request a new code.',
        });
      }
      await user.save();
      const remaining = 5 - user.otpAttempts;
      return res.status(400).json({
        message: `Invalid verification code. ${remaining} attempt(s) remaining before lockout.`,
      });
    }

    if (new Date() > user.otpExpires) {
      return res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
    }

    // --- OPTIONAL SYNC TO POSTGRES VAULT ---
    if (pool) {
      try {
        const pgQuery = `
          INSERT INTO users (full_name, email, password)
          VALUES ($1, $2, $3)
          ON CONFLICT (email) DO NOTHING
          RETURNING id;
        `;
        await pool.query(pgQuery, [user.fullName, user.email, user.password]);
      } catch (pgError) {
        console.warn('Postgres Vault Sync Notice:', pgError.message);
      }
    }

    user.isVerified = true;
    user.lastLoginAt = new Date();
    user.otp = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;
    user.otpLockUntil = undefined;
    await user.save();

    res.status(200).json({
      message: 'Account verified! Launching onboarding setup...',
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      role: user.role || 'user',
      plan: user.role === 'superadmin' ? 'pro' : (user.plan || 'free'),
      isOnboarded: Boolean(user.isOnboarded),
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error('Verification Error:', error.message);
    res.status(500).json({ message: 'Verification failed. Please try again.' });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ message: 'Email address is required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    // Uniform 200 response whether or not account exists (prevents email enumeration)
    if (user && !user.isSuspended) {
      const resetOtp = generateSecureOtp();
      user.otp = resetOtp;
      user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      user.otpAttempts = 0;
      user.otpLockUntil = undefined;
      await user.save();

      await sendOtpEmail(cleanEmail, resetOtp, 'Password Recovery');
    }

    res.status(200).json({
      message: 'If an account exists for that email address, a 6-digit verification code has been sent.',
    });
  } catch (error) {
    console.error('Forgot Password Error:', error.message);
    res.status(500).json({ message: 'Unable to send recovery code right now. Please try again.' });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body || {};
    if (
      typeof email !== 'string' ||
      typeof otp !== 'string' ||
      typeof newPassword !== 'string' ||
      !email.trim() ||
      !otp.trim() ||
      !newPassword
    ) {
      return res.status(400).json({ message: 'Email, verification code, and new password are required.' });
    }

    const passErr = validatePasswordStrength(newPassword);
    if (passErr) {
      return res.status(400).json({ message: passErr });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification code.' });
    }

    if (user.otpLockUntil && user.otpLockUntil > new Date()) {
      return res.status(429).json({
        message: 'Account temporarily locked due to excessive failed attempts. Please try again later.',
      });
    }

    if (!user.otp || user.otp !== otp.trim()) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= 5) {
        user.otpLockUntil = new Date(Date.now() + 15 * 60 * 1000);
        user.otp = undefined;
        await user.save();
        return res.status(429).json({
          message: 'Maximum verification attempts exceeded. Locked for 15 minutes.',
        });
      }
      await user.save();
      return res.status(400).json({ message: 'Invalid verification code.' });
    }

    if (new Date() > user.otpExpires) {
      return res.status(400).json({ message: 'Verification code expired. Please request a new code.' });
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    // --- OPTIONAL SYNC PASSWORD UPDATE TO POSTGRES ---
    if (pool) {
      try {
        await pool.query('UPDATE users SET password = $1 WHERE LOWER(email) = LOWER($2)', [
          hashedNewPassword,
          user.email,
        ]);
      } catch (pgErr) {
        console.warn('Postgres password sync notice:', pgErr.message);
      }
    }

    user.password = hashedNewPassword;
    user.passwordChangedAt = new Date(); // Immediately invalidates any prior JWT tokens
    user.otp = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;
    user.otpLockUntil = undefined;

    await user.save();

    res.status(200).json({ message: 'Password updated successfully. Please sign in with your new password.' });
  } catch (error) {
    console.error('Reset Password Error:', error.message);
    res.status(500).json({ message: 'Password update failed. Please try again.' });
  }
};
