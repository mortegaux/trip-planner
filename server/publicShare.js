/**
 * Public read-only trip API (external-share V1).
 *
 * No auth by design: the unguessable link token IS the credential. Unknown,
 * revoked, and expired links all return the SAME 404 shape - the API never
 * confirms that a token ever existed, so it cannot be used to enumerate.
 *
 * Field scope is an explicit server-side allowlist: trip name/destination/
 * dates, and per-day activities limited to title/time/date/location/category/
 * duration. Notes, costs, budget, and documents never leave the server on
 * this route - the projection is built field by field, never by stripping.
 */
'use strict';

const express = require('express');

// Same unambiguous alphabet/length as the sharing router's tokens.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TOKEN_LENGTH = 24;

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

/** Parse a stored JSON blob, or null when it is not valid JSON. */
function parseJson(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

const str = (value, fallback = '') => (typeof value === 'string' ? value : fallback);

/**
 * Activity fields safe for public consumption. Explicit allowlist: anything
 * not named here (notes, cost, lat/lng, userId, ...) is dropped.
 */
function publicActivity(a) {
  return {
    title: str(a.title),
    time: str(a.time),
    date: str(a.date),
    location: str(a.location),
    category: str(a.category, 'Other'),
    duration: Number.isFinite(a.duration) ? a.duration : null,
  };
}

/**
 * @param {{ db: import('better-sqlite3').Database }} deps
 */
function createPublicRouter({ db }) {
  const router = express.Router();

  router.get('/trips/:token', (req, res) => {
    const notFound = () => res.status(404).json({ error: 'This link is no longer available' });

    const token = normalizeToken(req.params.token);
    if (!token) return notFound();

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
    for (const row of actRows) {
      const activity = parseJson(row.data);
      if (!activity) continue;
      const date = str(activity.date);
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(publicActivity(activity));
    }
    const days = [...byDate.entries()]
      .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
      .map(([date, activities]) => ({
        date,
        activities: activities.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)),
      }));

    res.json({
      trip: {
        name: str(tripData.name, 'Trip'),
        destination: str(tripData.destination),
        startDate: str(tripData.startDate),
        endDate: str(tripData.endDate),
      },
      days,
    });
  });

  return router;
}

module.exports = { createPublicRouter, normalizeToken };