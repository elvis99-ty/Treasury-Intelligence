import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { feedbackLimiter } from '../middleware/securityMiddleware.js';
import {
  getBillingInfo,
  submitPaymentProof,
  getActiveAnnouncements,
} from '../controllers/billingController.js';

const router = express.Router();

router.use(protect);
router.get('/info', getBillingInfo);
router.post('/submit-proof', feedbackLimiter, submitPaymentProof);
router.get('/announcements', getActiveAnnouncements);

export default router;
