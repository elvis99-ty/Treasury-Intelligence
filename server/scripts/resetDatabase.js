import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });
import mongoose from 'mongoose';
import pool from '../db.js';

async function resetAllData() {
  console.log("🧹 Initializing complete database wipe...\n");

  try {
    // 1. Wipe MongoDB
    if (process.env.MONGO_URI) {
      await mongoose.connect(process.env.MONGO_URI);
      const collections = await mongoose.connection.db.listCollections().toArray();
      for (const col of collections) {
        await mongoose.connection.db.collection(col.name).deleteMany({});
        console.log(`✅ Cleared MongoDB collection: ${col.name}`);
      }
      await mongoose.disconnect();
    }
  } catch (mongoErr) {
    console.error("❌ MongoDB Wipe Error:", mongoErr.message);
  }

  try {
    // 2. Wipe PostgreSQL
    await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE;');
    console.log("✅ Cleared PostgreSQL table: users (Vault reset)");
    await pool.end();
  } catch (pgErr) {
    console.error("❌ PostgreSQL Wipe Error:", pgErr.message);
  }

  console.log("\n🚀 All databases cleared! Ready for fresh test run.");
  process.exit(0);
}

resetAllData();
