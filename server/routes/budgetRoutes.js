import express from 'express';
import { protect, requirePlan } from '../middleware/authMiddleware.js';
import {
  getMonthlyBudget,
  approveMonthlyBudget,
  getYtdBudgetReport,
} from '../controllers/budgetController.js';

const router = express.Router();

// All Budget & Planning routes are V2 Pro / Beta gated (Super Admin always unrestricted)
router.use(protect, requirePlan('beta', 'pro'));

router.get('/', getMonthlyBudget);
router.get('/ytd', getYtdBudgetReport);
router.post('/approve', approveMonthlyBudget);

export default router;
