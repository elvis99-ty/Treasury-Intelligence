import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });
import mongoose from 'mongoose';
import pool from '../db.js';

async function checkData() {
  console.log("=== Checking MongoDB Data ===");
  try {
    await mongoose.connect(process.env.MONGO_URI);
    const collections = await mongoose.connection.db.listCollections().toArray();
    for (const c of collections) {
      const count = await mongoose.connection.db.collection(c.name).countDocuments();
      console.log(` MongoDB [${c.name}]: ${count} documents`);
    }
    await mongoose.disconnect();
  } catch (err) {
    console.error("MongoDB check error:", err.message);
  }

  console.log("\n=== Checking PostgreSQL Data ===");
  try {
    const res = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
    for (const r of res.rows) {
      const countRes = await pool.query(`SELECT count(*) FROM "${r.table_name}"`);
      console.log(` PostgreSQL [${r.table_name}]: ${countRes.rows[0].count} rows`);
    }
    await pool.end();
  } catch (err) {
    console.error("Postgres check error:", err.message);
  }
}

checkData();
