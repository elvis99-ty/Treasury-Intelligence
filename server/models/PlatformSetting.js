import mongoose from 'mongoose';

const platformSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'billing',
    },
    bankName: {
      type: String,
      default: '',
      trim: true,
    },
    accountName: {
      type: String,
      default: 'Victechnologies',
      trim: true,
    },
    accountNumber: {
      type: String,
      default: '',
      trim: true,
    },
    monthlyPrice: {
      type: Number,
      default: 5000,
      min: 0,
    },
    annualPrice: {
      type: Number,
      default: 50000,
      min: 0,
    },
    whatsappNumber: {
      type: String,
      default: '',
      trim: true,
    },
    instructions: {
      type: String,
      default:
        'Transfer your selected plan amount to the official Victechnologies bank account above, then submit your transfer details below. Your V2 Pro access will be activated as soon as payment is confirmed.',
      trim: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model('PlatformSetting', platformSettingSchema);
