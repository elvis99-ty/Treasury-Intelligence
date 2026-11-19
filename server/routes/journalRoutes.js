import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getJournalEntries,
  getJournalEntryById,
  createJournalEntry,
  updateJournalEntry,
  deleteJournalEntry,
  postJournalEntry,
  executeBankTransfer,
  executeCustomerPayment,
  executeVendorPayment,
} from '../controllers/journalController.js';

const router = express.Router();

router.use(protect);

router.post('/transfer', executeBankTransfer);
router.post('/customer-payment', executeCustomerPayment);
router.post('/vendor-payment', executeVendorPayment);
router.get('/', getJournalEntries);
router.get('/:id', getJournalEntryById);
router.post('/', createJournalEntry);
router.put('/:id', updateJournalEntry);
router.delete('/:id', deleteJournalEntry);
router.post('/:id/post', postJournalEntry);

export default router;
