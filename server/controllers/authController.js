import pool from '../db.js';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import { sendOtpEmail } from '../utils/emailService.js';

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'super_something_very_special', {
    expiresIn: '30d',
  });
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Node email and password are required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({ message: "Node identifier not recognized." });
    }

    if (!user.isVerified) {
      return res.status(401).json({ message: "Security clearance pending. Please verify node with OTP." });
    }

    if (user.isSuspended) {
      return res.status(403).json({
        message: "This account has been suspended. Please contact the platform administrator.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid terminal credentials." });
    }

    user.lastLoginAt = new Date();
    await user.save();

    // --- FETCH ONBOARDING STATUS (MongoDB primary, optional Postgres sync) ---
    let isOnboarded = Boolean(user.isOnboarded);
    if (pool && !isOnboarded) {
      try {
        const pgUser = await pool.query('SELECT is_onboarded FROM users WHERE LOWER(email) = LOWER($1)', [user.email]);
        if (pgUser.rows.length > 0 && pgUser.rows[0].is_onboarded) {
          isOnboarded = true;
        }
      } catch (pgErr) {
        console.warn("⚠️ Postgres status check warning:", pgErr.message);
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
    console.error("Login Error:", error.message);
    res.status(500).json({ message: "Server connection failure." });
  }
};

export const register = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ message: "All security fields are required." });
    }

    const cleanEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(400).json({ message: "Node identifier already exists in network." });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      fullName: fullName.trim(),
      email: cleanEmail,
      password: hashedPassword,
      otp,
      otpExpires,
      otpAttempts: 0,
      otpLockUntil: null,
    });

    await newUser.save();

    // Dispatch verification code via email (and console fallback)
    const emailResult = await sendOtpEmail(cleanEmail, otp, 'Node Verification');

    res.status(201).json({
      message: emailResult.sent
        ? "Account created! Check your email inbox (and spam folder) for your 6-digit verification code."
        : "Account created! Email delivery is not configured on the server — contact admin for your 6-digit code.",
      emailSent: Boolean(emailResult.sent),
    });
  } catch (error) {
    console.error("Registration Error:", error.message);
    res.status(500).json({ message: "Initialization sequence failed." });
  }
};

export const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: "Email and security sequence are required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({ message: "Node not found." });
    }

    // Check brute force lock
    if (user.otpLockUntil && user.otpLockUntil > new Date()) {
      const waitMinutes = Math.ceil((user.otpLockUntil - new Date()) / 60000);
      return res.status(429).json({
        message: `Node security locked due to excessive failed attempts. Try again in ${waitMinutes} minutes.`,
      });
    }

    if (!user.otp || user.otp !== otp.trim()) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= 5) {
        user.otpLockUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 min lock
        user.otp = undefined; // Invalidate the compromised OTP
        user.otpExpires = undefined;
        await user.save();
        return res.status(429).json({
          message: "Maximum sequence attempts exceeded. Security locked for 15 minutes. Please request a new code.",
        });
      }
      await user.save();
      const remaining = 5 - user.otpAttempts;
      return res.status(400).json({
        message: `Invalid security sequence. ${remaining} attempt(s) remaining before lockout.`,
      });
    }

    if (new Date() > user.otpExpires) {
      return res.status(400).json({ message: "Security sequence has expired. Please request a new code." });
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
        console.warn("Postgres Vault Sync Notice:", pgError.message);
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
      message: "Node activated! Redirecting to onboarding setup...",
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      role: user.role || 'user',
      plan: user.role === 'superadmin' ? 'pro' : (user.plan || 'free'),
      isOnboarded: Boolean(user.isOnboarded),
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error("Postgres Sync / Verification Error:", error.message);
    res.status(500).json({ message: "Verification protocol failed." });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Node email is required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({ message: "Node not found." });
    }

    const resetOtp = Math.floor(100000 + Math.random() * 900000).toString();
    user.otp = resetOtp;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
    user.otpAttempts = 0;
    user.otpLockUntil = undefined;
    await user.save();

    await sendOtpEmail(cleanEmail, resetOtp, 'Password Recovery');

    res.status(200).json({ message: "Verification code sent to your email address." });
  } catch (error) {
    console.error("Forgot Password Error:", error.message);
    res.status(500).json({ message: "Recovery protocol failure." });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: "Email, security code, and new password are required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({ message: "Node not found." });
    }

    if (user.otpLockUntil && user.otpLockUntil > new Date()) {
      return res.status(429).json({ message: "Node temporarily locked due to excessive failed attempts." });
    }

    if (!user.otp || user.otp !== otp.trim()) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= 5) {
        user.otpLockUntil = new Date(Date.now() + 15 * 60 * 1000);
        user.otp = undefined;
        await user.save();
        return res.status(429).json({ message: "Maximum sequence attempts exceeded. Security locked for 15 minutes." });
      }
      await user.save();
      return res.status(400).json({ message: "Invalid security sequence." });
    }

    if (new Date() > user.otpExpires) {
      return res.status(400).json({ message: "Security sequence expired. Please request a new code." });
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    // --- OPTIONAL SYNC PASSWORD UPDATE TO POSTGRES ---
    if (pool) {
      try {
        await pool.query('UPDATE users SET password = $1 WHERE LOWER(email) = LOWER($2)', [hashedNewPassword, user.email]);
      } catch (pgErr) {
        console.warn("Postgres password sync notice:", pgErr.message);
      }
    }

    user.password = hashedNewPassword;
    user.otp = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;
    user.otpLockUntil = undefined;

    await user.save();

    res.status(200).json({ message: "Security breach patched. New credentials active." });
  } catch (error) {
    console.error("Reset Password Error:", error.message);
    res.status(500).json({ message: "Credential update failed." });
  }
};
