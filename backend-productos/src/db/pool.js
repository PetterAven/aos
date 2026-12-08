const { Pool } = require("pg");

function createPool({ connectionString, sslMode }) {
  return new Pool({
    connectionString,
    ssl: sslMode === "require" ? { rejectUnauthorized: false } : undefined
  });
}

module.exports = { createPool };
