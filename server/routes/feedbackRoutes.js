import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { submitFeedback, getMyFeedback } from '../controllers/feedbackController.js';

const router = express.Router();

router.use(protect);
router.post('/', submitFeedback);
router.get('/mine', getMyFeedback);

export default router;
