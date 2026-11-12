import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getProfitAndLoss,
  getTrialBalance,
  getAccountStatement,
  getAccounts,
} from '../controllers/reportController.js';

const router = express.Router();

router.use(protect);

router.get('/profit-loss', getProfitAndLoss);
router.get('/trial-balance', getTrialBalance);
router.get('/statement/:accountId', getAccountStatement);
router.get('/accounts', getAccounts);

export default router;
