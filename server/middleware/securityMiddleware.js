import rateLimit from 'express-rate-limit';

// Global API rate limit: Max 200 requests per 15 minutes per IP
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Network traffic threshold exceeded. Please try again after 15 minutes."
  }
});

// Sensitive Auth Operations (Login, Register, Forgot Password): Max 10 attempts per 15 minutes
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Security clearance locked due to excessive attempts. Please wait 15 minutes."
  }
});

// OTP Verification rate limiter: Max 5 attempts per 10 minutes to prevent brute-force attacks
export const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many verification attempts. Please wait 10 minutes before retrying."
  }
});
