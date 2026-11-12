import pkg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pkg;

const poolConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      user: process.env.PGUSER || 'postgres',
      host: process.env.PGHOST || 'localhost',
      database: process.env.PGDATABASE || 'postgres',
      password: process.env.PGPASSWORD || 'nwoguelvis',
      port: process.env.PGPORT ? parseInt(process.env.PGPORT, 10) : 5432,
    };

const pool = new Pool(poolConfig);

// This listener triggers the moment the first query or connection happens
pool.on('connect', () => {
  console.log('✅ PostgreSQL Vault Connected');
});

pool.on('error', (err) => {
  console.error('❌ PostgreSQL Vault Background Error:', err.message);
});

export default pool;
