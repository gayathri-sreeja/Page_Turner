const { Pool } = require('pg');

// A Pool maintains a set of reusable database connections.
// We create one shared pool and import it wherever we need to run queries,
// rather than opening a new connection per request.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Neon requires TLS. rejectUnauthorized:false trusts Neon's self-signed cert
  // without needing to bundle a CA certificate.
  ssl: { rejectUnauthorized: false },
  max: 10, // Neon free tier caps concurrent connections
  idleTimeoutMillis: 30000,
});

module.exports = pool;
