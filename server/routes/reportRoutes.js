import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getProfitAndLoss,
  getTrialBalance,
  getBalanceSheet,
  getCashFlowStatement,
  getAccountStatement,
  getAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  getOverviewData,
  globalLedgerSearch,
  getHeaderAlerts,
} from '../controllers/reportController.js';

const router = express.Router();

router.use(protect);

router.get('/overview', getOverviewData);
router.get('/global-search', globalLedgerSearch);
router.get('/alerts', getHeaderAlerts);
router.get('/profit-loss', getProfitAndLoss);
router.get('/trial-balance', getTrialBalance);
router.get('/balance-sheet', getBalanceSheet);
router.get('/cash-flow', getCashFlowStatement);
router.get('/statement/:accountId', getAccountStatement);
router.get('/accounts', getAccounts);
router.post('/accounts', createAccount);
router.put('/accounts/:id', updateAccount);
router.delete('/accounts/:id', deleteAccount);

export default router;
