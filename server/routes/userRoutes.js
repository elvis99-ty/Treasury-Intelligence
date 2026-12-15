import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  completeOnboarding,
  getDashboardData,
  getUserSettings,
  updateUserSettings,
} from '../controllers/userController.js';

const router = express.Router();

router.get('/profile', protect, (req, res) => {
  res.status(200).json({ user: req.user });
});

router.get('/dashboard-data', protect, getDashboardData);
router.post('/onboarding', protect, completeOnboarding);
router.get('/settings', protect, getUserSettings);
router.put('/settings', protect, updateUserSettings);

export default router;