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

const router = express.Router();

// Every route under /api/admin requires a valid JWT AND role === 'superadmin'
router.use(protect, requireSuperAdmin);

router.get('/overview', getAdminOverview);
router.post('/users/:id/verify', manualVerifyUser);
router.put('/users/:id/status', updateUserAdminStatus);
router.put('/users/:id/plan', updateUserPlan);
router.delete('/users/:id', deleteUserAndData);
router.get('/feedback', getAllFeedbackAdmin);
router.put('/feedback/:id', updateFeedbackStatusAdmin);

export default router;
