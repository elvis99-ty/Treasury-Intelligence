import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getFiscalYears,
  createFiscalYear,
  updateFiscalPeriod,
  getYearEndPreview,
  executeYearEndClose,
} from '../controllers/fiscalController.js';

const router = express.Router();

router.use(protect);

router.get('/', getFiscalYears);
router.post('/year', createFiscalYear);
router.put('/:year/period/:periodNumber', updateFiscalPeriod);
router.get('/:year/year-end-preview', getYearEndPreview);
router.post('/:year/year-end-close', executeYearEndClose);

export default router;
