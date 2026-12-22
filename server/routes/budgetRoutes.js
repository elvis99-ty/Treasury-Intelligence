import express from 'express';
import { protect, requirePlan } from '../middleware/authMiddleware.js';
import {
  getMonthlyBudget,
  saveMonthlyBudget,
  toggleBudgetStatus,
  seedMonthlyBudget,
  getYtdBudgetReport,
} from '../controllers/budgetController.js';

const router = express.Router();

// All Budget & Planning routes are V2 Pro / Beta gated (Super Admin always unrestricted)
router.use(protect, requirePlan('beta', 'pro'));

router.get('/', getMonthlyBudget);
router.get('/ytd', getYtdBudgetReport);
router.put('/', saveMonthlyBudget);
router.post('/status', toggleBudgetStatus);
router.post('/seed', seedMonthlyBudget);

export default router;
