const { betterAuth } = require('better-auth');
const { pgAdapter } = require('better-auth/adapters/pg');
const pg = require('pg');

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

const auth = betterAuth({
  database: pgAdapter(pool, {
    type: 'postgres',
  }),
  emailAndPassword: {
    enabled: true,
  },
  // Secret should be provided via environment variable
  secret: process.env.BETTER_AUTH_SECRET,
});

module.exports = auth;
