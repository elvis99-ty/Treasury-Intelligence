import mongoose from 'mongoose';

const bankReconciliationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
      index: true,
    },
    bankAccountCode: {
      type: String,
      required: true,
    },
    bankAccountName: {
      type: String,
      required: true,
    },
    statementDate: {
      type: Date,
      required: true,
    },
    openingReconciledBalance: {
      type: Number,
      required: true,
    },
    statementEndingBalance: {
      type: Number,
      required: true,
    },
    clearedDeposits: {
      type: Number,
      default: 0,
    },
    clearedPayments: {
      type: Number,
      default: 0,
    },
    clearedEndingBalance: {
      type: Number,
      required: true,
    },
    bookBalanceAtReconcile: {
      type: Number,
      required: true,
    },
    clearedCount: {
      type: Number,
      default: 0,
    },
    unclearedCount: {
      type: Number,
      default: 0,
    },
    unclearedNet: {
      type: Number,
      default: 0,
    },
    reconciledItemKeys: {
      type: [String],
      default: [],
    },
    notes: {
      type: String,
      default: '',
    },
    reconciledBy: {
      type: String,
      default: 'Admin',
    },
  },
  { timestamps: true }
);

bankReconciliationSchema.index({ user: 1, bankAccount: 1, createdAt: -1 });

export default mongoose.model('BankReconciliation', bankReconciliationSchema);
