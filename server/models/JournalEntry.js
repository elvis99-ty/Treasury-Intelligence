import mongoose from 'mongoose';

const journalLineSchema = new mongoose.Schema({
  date: {
    type: Date,
    default: Date.now,
  },
  voucherLineNumber: {
    type: String,
    default: '',
  },
  company: {
    type: String,
    default: 'TI',
  },
  accountType: {
    type: String,
    enum: ['Ledger', 'Customer', 'Vendor', 'Project', 'Fixed assets', 'Bank', 'Petty cash'],
    default: 'Ledger',
  },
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
    enum: ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense', 'Other'],
    default: 'Asset',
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
  offsetCompany: {
    type: String,
    default: 'TI',
  },
  offsetAccountType: {
    type: String,
    enum: ['Ledger', 'Customer', 'Vendor', 'Project', 'Fixed assets', 'Bank', 'Petty cash'],
    default: 'Ledger',
  },
  offsetAccount: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Account',
  },
  offsetAccountCode: {
    type: String,
    default: '',
  },
  offsetAccountName: {
    type: String,
    default: '',
  },
  offsetCategory: {
    type: String,
    default: '',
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
    inUse: {
      type: Boolean,
      default: false,
    },
    inUseBy: {
      type: String,
      default: '',
    },
    reversingEntry: {
      type: Boolean,
      default: false,
    },
    reversingDate: {
      type: Date,
    },
    modifiedBy: {
      type: String,
      default: 'Admin',
    },
    rejectedBy: {
      type: String,
      default: '',
    },
    log: {
      type: Boolean,
      default: false,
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
