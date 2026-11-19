import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });
import mongoose from 'mongoose';
import Account from '../models/Account.js';

async function listAccounts() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    const accs = await Account.find({}).sort({ accountCode: 1 });
    console.log(`Total accounts: ${accs.length}`);
    for (const a of accs) {
      console.log(`[${a.accountCode}] ${a.accountName.padEnd(35)} | ${a.category.padEnd(10)} | ₦${(a.balance || 0).toLocaleString()}`);
    }
    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
  }
}
listAccounts();
