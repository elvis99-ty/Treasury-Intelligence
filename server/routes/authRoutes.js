import express from "express";
import { forgotPassword, register, resetPassword, verifyOtp, login } from '../controllers/authController.js';
import { authLimiter, otpLimiter } from '../middleware/securityMiddleware.js';

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/verify-otp', otpLimiter, verifyOtp);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.post('/login', authLimiter, login);   

export default router;
