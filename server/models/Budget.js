import mongoose from 'mongoose';

const budgetLineSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
    },
    accountCode: {
      type: String,
      required: true,
      trim: true,
    },
    accountName: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Expense', 'Revenue'],
      default: 'Expense',
    },
    budgetedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    note: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: false }
);

const budgetSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    fiscalYear: {
      type: Number,
      required: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    status: {
      type: String,
      enum: ['Draft', 'Approved'],
      default: 'Draft',
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    // Optional expected monthly income reference (not required for expense-first planning)
    expectedIncome: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    lines: {
      type: [budgetLineSchema],
      default: [],
    },
  },
  { timestamps: true }
);

budgetSchema.index({ user: 1, fiscalYear: 1, month: 1 }, { unique: true });

export default mongoose.model('Budget', budgetSchema);
