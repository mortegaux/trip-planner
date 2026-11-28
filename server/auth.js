const { betterAuth } = require('better-auth');
const { sqliteAdapter } = require('better-auth/adapters/sqlite');
const Database = require('better-sqlite3');

const db = new Database('/app/data/database.sqlite');

const auth = betterAuth({
  database: sqliteAdapter({
    connection: db,
  }),
  emailAndPassword: {
    enabled: true,
  },
  secret: process.env.BETTER_AUTH_SECRET || 'trip-planner-default-secret-key-32-chars-min',
});

auth.db = db;

module.exports = auth;
