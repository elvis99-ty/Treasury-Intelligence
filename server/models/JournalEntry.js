import mongoose from 'mongoose';

const journalLineSchema = new mongoose.Schema({
  account: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
    required: true,
  },
  accountCode: {
    type: String,
    required: true,
  },
  accountName: {
    type: String,
    required: true,
  },
  category: {
    type: String,
    enum: ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'],
    required: true,
  },
  description: {
    type: String,
    default: '',
  },
  debit: {
    type: Number,
    default: 0,
    min: 0,
  },
  credit: {
    type: Number,
    default: 0,
    min: 0,
  },
});

const journalEntrySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    batchId: {
      type: String,
      required: true,
      index: true,
    },
    voucherNumber: {
      type: String,
      required: true,
    },
    journalType: {
      type: String,
      enum: ['BKR', 'MACJ', 'ACRJ', 'CPV', 'PCV', 'FAJ', 'TXJ', 'GEN'],
      default: 'GEN',
    },
    description: {
      type: String,
      default: '',
    },
    entryDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    fiscalPeriod: {
      type: Number,
      default: 1,
    },
    fiscalYear: {
      type: String,
      default: '2026-2027',
    },
    status: {
      type: String,
      enum: ['Draft', 'Posted'],
      default: 'Draft',
      index: true,
    },
    postedAt: {
      type: Date,
    },
    lines: [journalLineSchema],
    totalDebit: {
      type: Number,
      default: 0,
    },
    totalCredit: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Composite index to ensure unique voucher per user
journalEntrySchema.index({ user: 1, voucherNumber: 1 }, { unique: true });

export default mongoose.model('JournalEntry', journalEntrySchema);
