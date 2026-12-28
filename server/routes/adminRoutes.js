import express from 'express';
import { protect, requireSuperAdmin } from '../middleware/authMiddleware.js';
import {
  getAdminOverview,
  manualVerifyUser,
  updateUserAdminStatus,
  updateUserPlan,
  deleteUserAndData,
} from '../controllers/adminController.js';
import {
  getAllFeedbackAdmin,
  updateFeedbackStatusAdmin,
} from '../controllers/feedbackController.js';
import {
  getAdminRevenueOverview,
  updateBillingSettingsAdmin,
  recordManualPaymentAdmin,
  approvePaymentProofAdmin,
  declinePaymentProofAdmin,
  refundPaymentAdmin,
  getAllAnnouncementsAdmin,
  createAnnouncementAdmin,
  updateAnnouncementAdmin,
  deleteAnnouncementAdmin,
} from '../controllers/billingController.js';

const router = express.Router();

// Every route under /api/admin requires a valid JWT AND role === 'superadmin'
router.use(protect, requireSuperAdmin);

// Users & Platform Oversight
router.get('/overview', getAdminOverview);
router.post('/users/:id/verify', manualVerifyUser);
router.put('/users/:id/status', updateUserAdminStatus);
router.put('/users/:id/plan', updateUserPlan);
router.delete('/users/:id', deleteUserAndData);

// Feedback & Complaints Inbox
router.get('/feedback', getAllFeedbackAdmin);
router.put('/feedback/:id', updateFeedbackStatusAdmin);

// Revenue, Payments & Victechnologies Billing Settings
router.get('/revenue', getAdminRevenueOverview);
router.put('/billing-settings', updateBillingSettingsAdmin);
router.post('/payments/record', recordManualPaymentAdmin);
router.put('/payments/:id/approve', approvePaymentProofAdmin);
router.put('/payments/:id/decline', declinePaymentProofAdmin);
router.put('/payments/:id/refund', refundPaymentAdmin);

// Platform-Wide Announcements
router.get('/announcements', getAllAnnouncementsAdmin);
router.post('/announcements', createAnnouncementAdmin);
router.put('/announcements/:id', updateAnnouncementAdmin);
router.delete('/announcements/:id', deleteAnnouncementAdmin);

export default router;
