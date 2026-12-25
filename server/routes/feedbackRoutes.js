import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { feedbackLimiter } from '../middleware/securityMiddleware.js';
import { submitFeedback, getMyFeedback } from '../controllers/feedbackController.js';

const router = express.Router();

router.use(protect);
router.post('/', feedbackLimiter, submitFeedback);
router.get('/mine', getMyFeedback);

export default router;
