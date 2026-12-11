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

// Producción en la nube (Neon): PostgreSQL exige conexión SSL.
// rejectUnauthorized: false evita fallos por certificados/proxies de la nube.
// Solo se activa con DATABASE_URL y NODE_ENV=production; en local sigue igual.
if (process.env.DATABASE_URL && process.env.NODE_ENV === 'production') {
  dbConfig.ssl = { rejectUnauthorized: false };
}

const pool = new Pool(dbConfig);

/**
 * Ejecuta una consulta SQL parametrizada
 */
const query = async (text, params = []) => {
  const client = await pool.connect();
  try {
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
    };
  } finally {
    client.release();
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
    console.error(' Error al conectar con la base de datos:', err.message);
  } else {
    console.log(' Utilidad de base de datos lista y conectada');
  }
});

module.exports = {
  query,
  getTransactionClient,
  pool,
};
