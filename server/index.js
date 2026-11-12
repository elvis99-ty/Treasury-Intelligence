import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import journalRoutes from './routes/journalRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import pool from './db.js'; 
import { globalLimiter } from './middleware/securityMiddleware.js';

dotenv.config();

const app = express();

// Security Headers (XSS, HSTS, Sniff-defense, etc.)
app.use(helmet());

// CORS Defense
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (e.g. mobile apps, curl, server-to-server) or matched origins
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('CORS policy: Access denied for this origin.'));
  },
  credentials: true,
}));

// Body parser
app.use(express.json({ limit: '1mb' }));

// Global Rate Limiting
app.use('/api', globalLimiter);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/reports', reportRoutes);

// Connect to MongoDB
if (process.env.MONGO_URI) {
  mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("✅ Treasury Database Connected (MongoDB)"))
    .catch((err) => console.error("❌ MongoDB Connection Error:", err.message));
} else {
  console.warn("⚠️ MONGO_URI missing from environment variables.");
}

// Test PostgreSQL Vault Connection
pool.query('SELECT NOW()', (err) => {
  if (err) {
    console.error("❌ PostgreSQL Connection Warning:", err.message);
  }
});

app.get('/', (req, res) => {
  res.json({
    system: "Treasury Intelligence Security Node",
    status: "Operational",
    timestamp: new Date().toISOString()
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("Unhandled Server Error:", err.message);
  res.status(err.status || 500).json({
    message: err.message || "Internal system fault. Protocol aborted."
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Treasury Intelligence Security Server active on port ${PORT}`);
});
