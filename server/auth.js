const { betterAuth } = require('better-auth');
const pg = require('pg');

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

const auth = betterAuth({
  database: pool,
  emailAndPassword: {
    enabled: true,
  },
  // Secret should be provided via environment variable
  secret: process.env.BETTER_AUTH_SECRET || 'trip-planner-default-secret-key-32-chars-min',
});

auth.pool = pool;

module.exports = auth;
