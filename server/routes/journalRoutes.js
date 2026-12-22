import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getJournalEntries,
  getJournalEntryById,
  createJournalEntry,
  updateJournalEntry,
  deleteJournalEntry,
  validateJournalEntry,
  postJournalEntry,
  reverseJournalEntry,
  executeBankTransfer,
  executeCustomerPayment,
  executeCustomerCharge,
  executeVendorPayment,
  executeVendorBill,
} from '../controllers/journalController.js';

const router = express.Router();

router.use(protect);

router.post('/transfer', executeBankTransfer);
router.post('/customer-payment', executeCustomerPayment);
router.post('/customer-charge', executeCustomerCharge);
router.post('/vendor-payment', executeVendorPayment);
router.post('/vendor-bill', executeVendorBill);
router.get('/', getJournalEntries);
router.get('/:id', getJournalEntryById);
router.post('/', createJournalEntry);
router.put('/:id', updateJournalEntry);
router.delete('/:id', deleteJournalEntry);
router.post('/:id/validate', validateJournalEntry);
router.post('/:id/post', postJournalEntry);
router.post('/:id/reverse', reverseJournalEntry);

export default router;
