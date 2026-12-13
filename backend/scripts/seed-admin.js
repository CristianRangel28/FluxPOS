require('dotenv').config();
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

async function main() {
  const username = process.env.SEED_ADMIN_USERNAME;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!username || !password) {
    throw new Error('Configura SEED_ADMIN_USERNAME y SEED_ADMIN_PASSWORD en backend/.env');
  }

  const pool = new Pool({
    ...(process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL }
      : {
          host: process.env.DB_HOST || 'localhost',
          port: process.env.DB_PORT || 5432,
          user: process.env.DB_USER || 'postgres',
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME || 'fluxpos',
        }),
    connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 5000),
    ...(process.env.DATABASE_URL && !['localhost', '127.0.0.1', '::1'].includes(new URL(process.env.DATABASE_URL).hostname) && process.env.DB_SSL !== 'false'
      ? { ssl: { rejectUnauthorized: false } }
      : {}),
  });

  try {
    const role = await pool.query(`SELECT id FROM roles WHERE LOWER(name) = 'admin' LIMIT 1`);
    if (role.rowCount === 0) throw new Error('No existe el rol admin; ejecuta primero el esquema de roles.');
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (role_id, username, name, password_hash, is_active)
       VALUES ($1, $2, 'Administrador', $3, TRUE)
       ON CONFLICT (username) DO UPDATE
         SET role_id = EXCLUDED.role_id,
             name = EXCLUDED.name,
             password_hash = EXCLUDED.password_hash,
             is_active = TRUE,
             updated_at = CURRENT_TIMESTAMP
       RETURNING id, username`,
      [role.rows[0].id, username, hash],
    );
    console.log(`Cuenta administradora verificada: ${result.rows[0].username} (id ${result.rows[0].id}).`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`No se pudo preparar la cuenta administradora: ${error.code || error.message}`);
  process.exitCode = 1;
});
