import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  getJournalEntries,
  getJournalEntryById,
  createJournalEntry,
  updateJournalEntry,
  deleteJournalEntry,
  postJournalEntry,
} from '../controllers/journalController.js';

const router = express.Router();

router.use(protect);

router.get('/', getJournalEntries);
router.get('/:id', getJournalEntryById);
router.post('/', createJournalEntry);
router.put('/:id', updateJournalEntry);
router.delete('/:id', deleteJournalEntry);
router.post('/:id/post', postJournalEntry);

export default router;
