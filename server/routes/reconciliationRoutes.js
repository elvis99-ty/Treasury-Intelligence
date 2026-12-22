import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getBankReconciliationWorkspace,
  finalizeBankReconciliation,
  undoLastReconciliation,
  postBankReconciliationAdjustment,
} from '../controllers/reconciliationController.js';

const router = express.Router();

router.use(protect);

router.get('/:bankAccountId', getBankReconciliationWorkspace);
router.post('/:bankAccountId/finalize', finalizeBankReconciliation);
router.delete('/:bankAccountId/last', undoLastReconciliation);
router.post('/:bankAccountId/adjustment', postBankReconciliationAdjustment);

export default router;
