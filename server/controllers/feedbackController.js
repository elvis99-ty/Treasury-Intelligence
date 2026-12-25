import Feedback from '../models/Feedback.js';

const ALLOWED_CATEGORIES = [
  'Bug / Issue',
  'Complaint',
  'Feature Suggestion',
  'General Feedback',
];

// 1. USER: SUBMIT FEEDBACK OR COMPLAINT
export const submitFeedback = async (req, res) => {
  try {
    const { category, module, subject, message } = req.body || {};

    const cleanSubject = String(subject || '').trim();
    const cleanMessage = String(message || '').trim();
    const cleanCategory = ALLOWED_CATEGORIES.includes(category) ? category : 'General Feedback';
    const cleanModule = String(module || 'General').trim().slice(0, 80) || 'General';

    if (cleanSubject.length < 3) {
      return res.status(400).json({ message: 'Please enter a short subject (at least 3 characters).' });
    }
    if (cleanMessage.length < 8) {
      return res.status(400).json({ message: 'Please describe your feedback or issue (at least 8 characters).' });
    }

    const entry = await Feedback.create({
      user: req.user._id,
      senderName: req.user.fullName || 'Treasury User',
      senderEmail: req.user.email,
      senderPlan: req.user.role === 'superadmin' ? 'pro' : (req.user.plan || 'free'),
      category: cleanCategory,
      module: cleanModule,
      subject: cleanSubject.slice(0, 140),
      message: cleanMessage.slice(0, 2500),
      status: 'Open',
    });

    res.status(201).json({
      message: 'Thank you! Your feedback has been sent directly to the Treasury Intelligence team.',
      feedback: entry,
    });
  } catch (error) {
    console.error('Submit Feedback Error:', error.message);
    res.status(500).json({ message: 'Failed to submit feedback. Please try again.' });
  }
};

// 2. USER: VIEW OWN SUBMISSIONS & STATUS
export const getMyFeedback = async (req, res) => {
  try {
    const items = await Feedback.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .select('category module subject message status adminNote createdAt resolvedAt')
      .lean();

    res.status(200).json({ items });
  } catch (error) {
    console.error('Get My Feedback Error:', error.message);
    res.status(500).json({ message: 'Failed to load your feedback history.' });
  }
};

// 3. SUPER ADMIN: LIST ALL USER FEEDBACK & COMPLAINTS (WITH SENDER EMAIL)
export const getAllFeedbackAdmin = async (req, res) => {
  try {
    const items = await Feedback.find({})
      .sort({ createdAt: -1 })
      .limit(250)
      .lean();

    let openCount = 0;
    let reviewedCount = 0;
    let resolvedCount = 0;
    let bugOrComplaintCount = 0;

    for (const item of items) {
      if (item.status === 'Open') openCount += 1;
      else if (item.status === 'Reviewed') reviewedCount += 1;
      else if (item.status === 'Resolved') resolvedCount += 1;

      if (item.category === 'Bug / Issue' || item.category === 'Complaint') {
        bugOrComplaintCount += 1;
      }
    }

    res.status(200).json({
      summary: {
        total: items.length,
        openCount,
        reviewedCount,
        resolvedCount,
        bugOrComplaintCount,
      },
      items,
    });
  } catch (error) {
    console.error('Admin Get Feedback Error:', error.message);
    res.status(500).json({ message: 'Failed to load user feedback inbox.' });
  }
};

// 4. SUPER ADMIN: UPDATE FEEDBACK STATUS / INTERNAL NOTE
export const updateFeedbackStatusAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminNote } = req.body || {};

    if (status && !['Open', 'Reviewed', 'Resolved'].includes(status)) {
      return res.status(400).json({ message: "Invalid status. Use 'Open', 'Reviewed', or 'Resolved'." });
    }

    const entry = await Feedback.findById(id);
    if (!entry) {
      return res.status(404).json({ message: 'Feedback entry not found.' });
    }

    if (status) {
      entry.status = status;
      entry.resolvedAt = status === 'Resolved' ? new Date() : null;
    }
    if (typeof adminNote === 'string') {
      entry.adminNote = adminNote.trim().slice(0, 1000);
    }

    await entry.save();

    res.status(200).json({
      message: `Feedback marked as ${entry.status}.`,
      feedback: entry,
    });
  } catch (error) {
    console.error('Admin Update Feedback Error:', error.message);
    res.status(500).json({ message: 'Failed to update feedback status.' });
  }
};
