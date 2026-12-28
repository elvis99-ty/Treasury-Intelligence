import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import journalRoutes from './routes/journalRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import fiscalRoutes from './routes/fiscalRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import reconciliationRoutes from './routes/reconciliationRoutes.js';
import budgetRoutes from './routes/budgetRoutes.js';
import feedbackRoutes from './routes/feedbackRoutes.js';
import billingRoutes from './routes/billingRoutes.js';
import pool from './db.js';
import { globalLimiter } from './middleware/securityMiddleware.js';

dotenv.config();

const app = express();

// Trust reverse proxy (required on Render / Vercel / Cloudflare for accurate rate limiting & IP resolution)
app.set('trust proxy', 1);

// Security Headers (XSS, HSTS, Sniff-defense, etc.)
app.use(helmet());

// Normalize origins (supports comma-separated CLIENT_URL and strips any accidental trailing slashes)
const normalizeOrigin = (url) => String(url || '').trim().replace(/\/+$/, '');

const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  ...envOrigins,
];

// Also allow this project's Vercel production & preview URLs automatically
const allowedOriginPatterns = [
  /^https:\/\/[a-z0-9-]*treasury-intelligence[a-z0-9-]*\.vercel\.app$/i,
  /^https:\/\/[a-z0-9-]+-elvis99-tys-projects\.vercel\.app$/i,
];

const isOriginAllowed = (origin) => {
  const cleanOrigin = normalizeOrigin(origin);
  if (allowedOrigins.includes(cleanOrigin)) return true;
  return allowedOriginPatterns.some((pattern) => pattern.test(cleanOrigin));
};

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS policy: Access denied for origin ${normalizeOrigin(origin)}.`));
  },
  credentials: true,
}));

// Body parser (4mb supports optional <=2MB payment receipt image uploads)
app.use(express.json({ limit: '4mb' }));

// Global Rate Limiting
app.use('/api', globalLimiter);

// Health Check Endpoint (for Render monitoring)
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    mongoState: mongoose.connection.readyState === 1 ? 'connected' : 'connecting',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/fiscal', fiscalRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reconciliation', reconciliationRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/billing', billingRoutes);

// Connect to MongoDB Atlas (Primary Database)
if (process.env.MONGO_URI) {
  mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("✅ Treasury Database Connected (MongoDB)"))
    .catch((err) => console.error("❌ MongoDB Connection Error:", err.message));
} else {
  console.warn("⚠️ MONGO_URI missing from environment variables.");
}

// Optional PostgreSQL Vault Connection Check
if (pool) {
  pool.query('SELECT NOW()', (err) => {
    if (err) {
      console.warn("⚠️ Optional PostgreSQL Connection Notice:", err.message);
    }
  });
}

app.get('/', (req, res) => {
  res.json({
    system: "Treasury Intelligence Security Node",
    status: "Operational",
    timestamp: new Date().toISOString(),
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("Unhandled Server Error:", err.message);
  res.status(err.status || 500).json({
    message: err.message || "Internal system fault. Protocol aborted.",
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Treasury Intelligence Security Server active on port ${PORT}`);
});
