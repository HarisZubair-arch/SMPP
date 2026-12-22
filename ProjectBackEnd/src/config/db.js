// src/config/db.js
const mssql = require('mssql');

// Direct database configuration (NO .env file)
const poolConfig = {
    user: 'sa',
    password: 'Hariskhan@123',
    server: 'localhost',
    port: 14330,
    database: 'BIIT_Portal',

    options: {
        encrypt: false,
        trustServerCertificate: true,
        enableArithAbort: true,
    },

    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000,
    },
};

let pool;

async function connectDB() {
  try {
    pool = await mssql.connect(poolConfig);
    console.log('✅ Connected to MSSQL Database (SQLEXPRESS01)');
    return pool;
  } catch (err) {
    console.error('❌ Database connection failed:', err.message);
    console.log(
      'Tip: Ensure "sa" login is enabled and SQL Server Browser service is running.'
    );
    process.exit(1);
  }
}

function getPool() {
  return pool;
}

module.exports = {
  connectDB,
  getPool,
  sql: mssql,
};