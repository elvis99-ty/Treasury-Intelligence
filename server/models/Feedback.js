import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Snapshot from verified JWT user so sender identity is always authentic & visible to Super Admin
    senderName: {
      type: String,
      required: true,
      trim: true,
    },
    senderEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    senderPlan: {
      type: String,
      enum: ['free', 'beta', 'pro'],
      default: 'free',
    },
    category: {
      type: String,
      enum: ['Bug / Issue', 'Complaint', 'Feature Suggestion', 'General Feedback'],
      default: 'General Feedback',
    },
    module: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: 80,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2500,
    },
    status: {
      type: String,
      enum: ['Open', 'Reviewed', 'Resolved'],
      default: 'Open',
      index: true,
    },
    adminNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

feedbackSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Feedback', feedbackSchema);
