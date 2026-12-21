/**
 * Public read-only trip snapshots (zero-account external sharing).
 *
 * No auth by design: the unguessable link token IS the credential, and link
 * management (revocation) is gated by a separate management token sent in the
 * X-Manage-Token header. Unknown, revoked, and expired links all return the
 * SAME 404 shape - the API never confirms that a token ever existed, so it
 * cannot be used to enumerate.
 *
 * Field scope is an explicit server-side allowlist: trip name/destination/
 * dates, and per-day activities limited to title/time/date/location/category/
 * duration. Notes, costs, budget, coordinates, user ids, and documents never
 * leave the server on this route - the projection is built field by field,
 * never by stripping.
 */
'use strict';

const express = require('express');
const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');

// Unambiguous alphabet (no I, L, O, 0, 1) so tokens are easy to read aloud.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TOKEN_LENGTH = 24;
const MAX_ACTIVITIES = 500;
const MAX_EXPIRY_DAYS = 365;
const DAY_MS = 86400000;

/**
 * Generate a random token from CODE_ALPHABET using unbiased rejection
 * sampling (bytes >= max are discarded so every character is equally likely).
 * @param {number} [len]
 * @returns {string}
 */
function generateToken(len = TOKEN_LENGTH) {
  const max = Math.floor(256 / CODE_ALPHABET.length) * CODE_ALPHABET.length;
  let out = '';
  while (out.length < len) {
    const byte = randomBytes(1)[0];
    if (byte >= max) continue; // rejection sampling: avoid modulo bias
    out += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return out;
}

/** Format a raw 24-char token as XXXX-XXXX-XXXX-XXXX-XXXX-XXXX. */
function formatToken(raw) {
  const groups = [];
  for (let i = 0; i < raw.length; i += 4) groups.push(raw.slice(i, i + 4));
  return groups.join('-');
}

/** Normalize a URL token; null when it cannot be valid. */
function normalizeToken(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== TOKEN_LENGTH) return null;
  for (const ch of cleaned) {
    if (!CODE_ALPHABET.includes(ch)) return null;
  }
  return cleaned;
}

/** sha256 hex digest of a management token. */
function hashManageToken(raw) {
  return createHash('sha256').update(String(raw), 'utf8').digest('hex');
}

/** Constant-time comparison of two strings (false when lengths differ). */
function hashesEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Trim + length-clamp a string field; fallback for non-strings. */
function clampStr(value, maxLen, fallback = '') {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : fallback;
}

/**
 * Activity fields safe for public consumption. Explicit allowlist: anything
 * not named here (notes, cost, budget, lat/lng, userId, documents, ...) is
 * dropped.
 */
function publicActivity(a) {
  return {
    title: clampStr(a.title, 200),
    time: clampStr(a.time, 16),
    date: clampStr(a.date, 32),
    location: clampStr(a.location, 200),
    category: clampStr(a.category, 40, 'Other') || 'Other',
    duration:
      typeof a.duration === 'number' &&
      Number.isFinite(a.duration) &&
      a.duration >= 0 &&
      a.duration <= 10080
        ? Math.round(a.duration)
        : null,
  };
}

/** Parse a stored JSON blob, or null when it is not valid JSON. */
function parseJson(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/**
 * @param {{ db: import('better-sqlite3').Database, maxCreatesPerHour?: number }} deps
 */
function createPublicRouter({ db, maxCreatesPerHour } = {}) {
  const router = express.Router();

  // Optional in-memory per-IP sliding-window rate limit on POST /trips.
  // Default 60/hr outside tests; disabled in tests unless explicitly passed.
  const rateLimitPerHour =
    maxCreatesPerHour != null
      ? maxCreatesPerHour
      : process.env.NODE_ENV !== 'test'
        ? 60
        : null;
  const hitsByIp = new Map(); // ip -> number[] (timestamps, ms)

  function rateLimited(ip) {
    if (rateLimitPerHour == null) return false;
    const now = Date.now();
    const windowStart = now - 3600000;
    const hits = (hitsByIp.get(ip) || []).filter((t) => t > windowStart);
    if (hits.length >= rateLimitPerHour) {
      hitsByIp.set(ip, hits);
      return true;
    }
    hits.push(now);
    hitsByIp.set(ip, hits);
    return false;
  }

  router.post('/trips', (req, res) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (rateLimited(ip)) {
      return res
        .status(429)
        .json({ error: 'Too many share links created. Please try again later.' });
    }

    const body = req.body || {};
    const trip = body.trip;
    if (!trip || typeof trip !== 'object' || Array.isArray(trip)) {
      return res.status(400).json({ error: 'Missing "trip" object in request body.' });
    }
    if (typeof trip.name !== 'string' || trip.name.trim() === '') {
      return res.status(400).json({ error: 'Trip must have a non-empty name.' });
    }

    const rawActivities = body.activities;
    if (rawActivities !== undefined && rawActivities !== null) {
      if (!Array.isArray(rawActivities)) {
        return res.status(400).json({ error: '"activities" must be an array.' });
      }
      if (rawActivities.length > MAX_ACTIVITIES) {
        return res
          .status(400)
          .json({ error: `Too many activities (max ${MAX_ACTIVITIES}).` });
      }
      for (const activity of rawActivities) {
        if (!activity || typeof activity !== 'object' || Array.isArray(activity)) {
          return res
            .status(400)
            .json({ error: 'Each activity must be an object.' });
        }
      }
    }

    let expiresAt = null;
    const expiresInDays = body.expiresInDays;
    if (expiresInDays !== undefined && expiresInDays !== null) {
      if (
        !Number.isInteger(expiresInDays) ||
        expiresInDays < 1 ||
        expiresInDays > MAX_EXPIRY_DAYS
      ) {
        return res
          .status(400)
          .json({ error: `"expiresInDays" must be an integer between 1 and ${MAX_EXPIRY_DAYS}.` });
      }
      expiresAt = Date.now() + expiresInDays * DAY_MS;
    }

    // Build the allowlisted snapshot: trip header + days sorted ascending by
    // date, activities sorted ascending by time within each day.
    const activities = (rawActivities || []).map(publicActivity);
    const byDate = new Map();
    for (const activity of activities) {
      const date = activity.date;
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(activity);
    }
    const days = [...byDate.entries()]
      .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
      .map(([date, dayActivities]) => ({
        date,
        activities: dayActivities.sort((a, b) =>
          a.time < b.time ? -1 : a.time > b.time ? 1 : 0
        ),
      }));

    const snapshot = {
      trip: {
        name: clampStr(trip.name, 200),
        destination: clampStr(trip.destination, 200),
        startDate: clampStr(trip.startDate, 32),
        endDate: clampStr(trip.endDate, 32),
      },
      days,
    };

    // Unique link token + separate management token (hashed at rest).
    let rawToken = null;
    const exists = db.prepare('SELECT 1 FROM public_snapshots WHERE token = ?');
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = generateToken(TOKEN_LENGTH);
      if (!exists.get(candidate)) {
        rawToken = candidate;
        break;
      }
    }
    if (!rawToken) {
      return res.status(500).json({ error: 'Could not allocate a unique link token.' });
    }
    const manageToken = generateToken(32);
    const now = Date.now();

    db.prepare(
      `INSERT INTO public_snapshots (token, manage_token_hash, data, created_at, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, NULL)`
    ).run(rawToken, hashManageToken(manageToken), JSON.stringify(snapshot), now, expiresAt);

    const formatted = formatToken(rawToken);
    res.status(201).json({
      link: { token: formatted, createdAt: now, expiresAt },
      path: `/view/${formatted}`,
      manageToken,
    });
  });

  router.get('/trips/:token', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');

    const notFound = () => res.status(404).json({ error: 'This link is no longer available' });

    const token = normalizeToken(req.params.token);
    if (!token) return notFound();

    const row = db.prepare('SELECT * FROM public_snapshots WHERE token = ?').get(token);
    if (row) {
      if (row.revoked_at != null) return notFound();
      if (row.expires_at != null && row.expires_at <= Date.now()) return notFound();
      const parsed = parseJson(row.data);
      if (!parsed) return notFound();
      return res.json(parsed);
    }

    // Legacy fallback: databases from the previous version stored links in
    // trip_public_links pointing at the sync mirror. Serve them read-only
    // (same allowlist projection) when that table still exists.
    const legacyTable = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'trip_public_links'")
      .get();
    if (!legacyTable) return notFound();

    const link = db.prepare('SELECT * FROM trip_public_links WHERE token = ?').get(token);
    if (!link || link.revoked_at != null) return notFound();
    if (link.expires_at != null && link.expires_at <= Date.now()) return notFound();

    const tripRow = db.prepare('SELECT id, data FROM trips WHERE id = ?').get(link.trip_id);
    if (!tripRow) return notFound();
    const tripData = parseJson(tripRow.data) || {};

    const actRows = db
      .prepare('SELECT data FROM activities WHERE trip_id = ? ORDER BY updated_at')
      .all(link.trip_id);

    // Group into days, dates ascending, activities by time within a day.
    const byDate = new Map();
    for (const actRow of actRows) {
      const activity = parseJson(actRow.data);
      if (!activity) continue;
      const projected = publicActivity(activity);
      const date = projected.date;
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(projected);
    }
    const days = [...byDate.entries()]
      .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
      .map(([date, dayActivities]) => ({
        date,
        activities: dayActivities.sort((a, b) =>
          a.time < b.time ? -1 : a.time > b.time ? 1 : 0
        ),
      }));

    return res.json({
      trip: {
        name: clampStr(tripData.name, 200) || 'Trip',
        destination: clampStr(tripData.destination, 200),
        startDate: clampStr(tripData.startDate, 32),
        endDate: clampStr(tripData.endDate, 32),
      },
      days,
    });
  });

  router.delete('/trips/:token', (req, res) => {
    const notFound = () => res.status(404).json({ error: 'This link is no longer available' });

    const token = normalizeToken(req.params.token);
    if (!token) return notFound();

    const provided = req.get('X-Manage-Token');
    if (typeof provided !== 'string' || provided.trim() === '') return notFound();

    const row = db
      .prepare('SELECT token, manage_token_hash, revoked_at FROM public_snapshots WHERE token = ?')
      .get(token);
    if (!row) return notFound();
    if (!hashesEqual(row.manage_token_hash, hashManageToken(provided.trim()))) {
      return notFound();
    }

    // Idempotent: COALESCE keeps the first revocation timestamp.
    db.prepare('UPDATE public_snapshots SET revoked_at = COALESCE(revoked_at, ?) WHERE token = ?').run(
      Date.now(),
      token
    );

    return res.status(200).json({ revoked: true });
  });

  return router;
}

module.exports = { createPublicRouter, normalizeToken, formatToken };
