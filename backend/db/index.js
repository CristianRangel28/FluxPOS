const { Pool } = require('pg');
require('dotenv').config();

// Configuración del pool: usa DATABASE_URL (Neon) o las variables locales
const dbConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 5432,
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || 'fluxpos',
    };

// Los proveedores PostgreSQL remotos como Neon requieren TLS también en desarrollo.
const databaseHost = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : (process.env.DB_HOST || 'localhost');
const isLocalDatabase = ['localhost', '127.0.0.1', '::1'].includes(databaseHost);
if (process.env.DATABASE_URL && !isLocalDatabase && process.env.DB_SSL !== 'false') {
  dbConfig.ssl = { rejectUnauthorized: false };
}

const pool = new Pool({
  ...dbConfig,
  connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 5000),
});

const isUnavailable = (error) => {
  const code = String(error?.code || '');
  return code.startsWith('08') || ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EHOSTUNREACH'].includes(code);
};

/**
 * Ejecuta una consulta SQL parametrizada
 */
const query = async (text, params = []) => {
  let client;
  try {
    client = await pool.connect();
    const result = await client.query(text, params);
    return {
      success: true,
      rows: result.rows,
      rowCount: result.rowCount,
      fields: result.fields,
    };
  } catch (error) {
    console.error(' Error en la consulta:', error.message);
    return {
      success: false,
      error: error.message,
      code: error.code,
      unavailable: isUnavailable(error),
    };
  } finally {
    if (client) client.release();
  }
};

/**
 * Cliente transaccional para BEGIN / COMMIT / ROLLBACK
 */
const getTransactionClient = async () => {
  const client = await pool.connect();

  return {
    client,

    async begin() {
      await client.query('BEGIN');
    },

    async commit() {
      await client.query('COMMIT');
      client.release();
    },

    async rollback() {
      await client.query('ROLLBACK');
      client.release();
    },

    async query(text, params = []) {
      try {
        return await client.query(text, params);
      } catch (error) {
        throw error;
      }
    },
  };
};

// Verificar conexión al iniciar
pool.connect((err) => {
  if (err) {
    const nestedCodes = Array.isArray(err.errors) ? err.errors.map((item) => item.code).filter(Boolean).join(',') : '';
    console.error(' Error al conectar con la base de datos:', err.code || nestedCodes || err.message || err.name);
  } else {
    console.log(' Utilidad de base de datos lista y conectada');
  }
});

module.exports = {
  query,
  getTransactionClient,
  pool,
};
