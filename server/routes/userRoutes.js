import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { completeOnboarding, getDashboardData } from '../controllers/userController.js'; 

const router = express.Router();

router.get('/profile', protect, (req, res) => {
  res.status(200).json({ user: req.user });
});

router.get('/dashboard-data', protect, getDashboardData);
router.post('/onboarding', protect, completeOnboarding);

export default router;