import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Permanent snapshot so revenue audit trails remain accurate even if user updates name/email later
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    customerEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    targetPlan: {
      type: String,
      enum: ['beta', 'pro'],
      default: 'pro',
    },
    billingCycle: {
      type: String,
      enum: ['monthly', 'quarterly', 'biannual', 'annual', 'lifetime'],
      default: 'monthly',
    },
    durationDays: {
      type: Number,
      default: 30, // null/0 when lifetime
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'NGN',
    },
    paymentMethod: {
      type: String,
      enum: ['Bank Transfer', 'Paystack', 'Flutterwave'],
      default: 'Bank Transfer',
    },
    senderName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    senderBank: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    transferReference: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    // Optional base64 image data URI (validated & size-capped on server)
    proofImage: {
      type: String,
      default: '',
    },
    userNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Declined', 'Refunded'],
      default: 'Pending',
      index: true,
    },
    source: {
      type: String,
      enum: ['user_proof', 'admin_manual', 'webhook'],
      default: 'user_proof',
    },
    adminNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    coverageStart: {
      type: Date,
      default: null,
    },
    coverageEnd: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: String,
      default: '',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    refundedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ verifiedAt: -1 });

export default mongoose.model('Payment', paymentSchema);
