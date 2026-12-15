import mongoose from 'mongoose';

const fiscalPeriodItemSchema = new mongoose.Schema(
  {
    periodNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    name: {
      type: String,
      required: true,
    },
    monthName: {
      type: String,
      required: true,
    },
    monthIndex: {
      type: Number, // 1 = January ... 12 = December
      required: true,
      min: 1,
      max: 12,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['Open', 'On Hold', 'Closed'],
      default: 'Open',
    },
    modules: {
      journal: { type: Boolean, default: true },
      cashBank: { type: Boolean, default: true },
      customers: { type: Boolean, default: true },
      vendors: { type: Boolean, default: true },
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const fiscalYearSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    year: {
      type: Number,
      required: true,
    },
    label: {
      type: String,
      required: true,
    },
    startMonth: {
      type: Number,
      default: 1, // 1 = January (Calendar Financial Year: Period 1 = Jan ... Period 12 = Dec)
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    isYearClosed: {
      type: Boolean,
      default: false,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: String,
      default: '',
    },
    closingVoucherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      default: null,
    },
    closingNetProfit: {
      type: Number,
      default: 0,
    },
    periods: [fiscalPeriodItemSchema],
  },
  { timestamps: true }
);

fiscalYearSchema.index({ user: 1, year: 1 }, { unique: true });

export default mongoose.model('FiscalYear', fiscalYearSchema);
