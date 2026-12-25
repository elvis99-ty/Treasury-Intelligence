import rateLimit from 'express-rate-limit';

// Global API rate limit: 600 requests per 15 min per IP (safe for active accounting & shared Wi-Fi, blocks floods)
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many requests from this network. Please wait a few minutes and try again.',
  },
});

// Sensitive Auth Operations (Login, Register, Forgot/Reset Password): 15 failed/auth attempts per 15 min per IP
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
  },
});

// OTP Verification rate limiter: 6 attempts per 10 min per IP (paired with 5-attempt per-account DB lock)
export const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many verification attempts. Please wait 10 minutes before retrying.',
  },
});

// User Feedback & Complaint anti-spam limiter: 10 submissions per 15 min per IP
export const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'You have submitted several feedback messages recently. Please wait 15 minutes before sending more.',
  },
});
