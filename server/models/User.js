import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    fullName: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true
    },
    password: {
        type: String,
        required: true
    },
    isVerified: {
        type: Boolean,
        default: false
    },

    // --- ONBOARDING & FISCAL STATE ---
    isOnboarded: { 
        type: Boolean, 
        default: false 
    },
    
    nodeConfiguration: {
        reportingCurrency: { 
            type: String, 
            default: 'NGN' 
        },
        // Using 4 for April (Month index or number)
        fiscalYearStartMonth: { 
            type: Number, 
            default: 4 
        },
        // Stores the last period that was reconciled/closed
        lastClosedPeriod: {
            month: { type: Number, default: null },
            year: { type: Number, default: null }
        },
        // Global switch to stop all postings if needed
        systemLock: { 
            type: Boolean, 
            default: false 
        }
    },

    // Links the user to their specific Chart of Accounts (COA)
    coaReference: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Account'
    },
    
    otp: { type: String },
    otpExpires: { type: Date },
    otpAttempts: { type: Number, default: 0 },
    otpLockUntil: { type: Date },
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

export default User;