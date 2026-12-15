import mongoose from "mongoose";

const accountSchema = new mongoose.Schema({
    user : {
        type : mongoose.Schema.Types.ObjectId,
        ref : 'User',
        required : true
    },
    accountName : {
        type : String,
        required : true,
        trim : true
    },
    accountCode : {
        type : String,
        required : true
    },
    category: {
        type: String,
        enum: ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'],
        required: true
    },
    balance : {
        type : Number,
        default : 0
    },
    isSystemAccount : {
        type : Boolean,
        default : false
    },
    isActive : {
        type : Boolean,
        default : true
    }
}, {timestamps : true});

accountSchema.index({ user : 1, accountCode : 1 }, { unique : true });

export default mongoose.model('Account', accountSchema);