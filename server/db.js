import pkg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pkg;

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
const hasExplicitPgConfig = Boolean(process.env.DATABASE_URL || process.env.PGHOST);

// In production (e.g. Render), PostgreSQL is optional and only enabled when DATABASE_URL or PGHOST is set.
// Locally, keep existing local PostgreSQL vault support automatically.
let pool = null;

if (hasExplicitPgConfig || !isProduction) {
  const poolConfig = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl:
          process.env.DATABASE_URL.includes('localhost') || process.env.DATABASE_URL.includes('127.0.0.1')
            ? false
            : { rejectUnauthorized: false },
      }
    : {
        user: process.env.PGUSER || 'postgres',
        host: process.env.PGHOST || 'localhost',
        database: process.env.PGDATABASE || 'postgres',
        password: process.env.PGPASSWORD || 'nwoguelvis',
        port: process.env.PGPORT ? parseInt(process.env.PGPORT, 10) : 5432,
        connectionTimeoutMillis: 3000,
      };

  pool = new Pool(poolConfig);

  pool.on('connect', () => {
    console.log('✅ PostgreSQL Vault Connected');
  });

  pool.on('error', (err) => {
    console.warn('⚠️ PostgreSQL Vault Background Notice:', err.message);
  });
} else {
  console.log('ℹ️ Running in MongoDB Atlas primary mode (PostgreSQL vault not configured).');
}

export default pool;
