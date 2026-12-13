/**
 * Trip Planner sharing API (shared-trips V1).
 *
 * Invite-code based collaboration: the owner generates unguessable codes
 * (optionally expiring and use-limited), shares them out-of-band, and signed-in
 * users redeem them to become editor or viewer members. No email infrastructure
 * (zero-config rule). All management is owner-only; membership reads are open
 * to any member.
 *
 * Error semantics: 401 unauthenticated, 403 wrong role, 404 unknown trip /
 * invite / member (existence never leaks across trips or owners), 409 invalid
 * state (owner-role mutations, owner leaving), 410 expired / exhausted invite.
 */
'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { getRole } = require('./access');

// Unambiguous alphabet: no I, L, O, 0, 1 (confusion-proof for typing aloud).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;
const MAX_EXPIRES_IN_DAYS = 365;
const MAX_USES = 100;

// Public link tokens: same alphabet, 24 chars (~119 bits of entropy), shown
// as six XXXX groups. Long enough to be unguessable, groupable for reading.
const TOKEN_LENGTH = 24;

/** Generate a raw invite code (uppercase, alphabet-only). */
function generateCode() {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

/** Display form: ABCDEFGHJK -> ABCD-EFGHJK. */
function formatCode(code) {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/**
 * Normalize user-entered code: trim, uppercase, drop separators, and validate
 * the character set. Returns null when the input cannot be a valid code.
 */
function normalizeCode(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== CODE_LENGTH) return null;
  for (const ch of cleaned) {
    if (!CODE_ALPHABET.includes(ch)) return null;
  }
  return cleaned;
}

/** Generate a raw public-link token (uppercase, alphabet-only). */
function generateToken() {
  let token = '';
  for (let i = 0; i < TOKEN_LENGTH; i++) {
    token += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return token;
}

/** Display form: 24 chars -> six XXXX groups joined by hyphens. */
function formatToken(token) {
  return token.match(/.{1,4}/g).join('-');
}

/** Normalize a pasted token: same rules as codes, but the longer length. */
function normalizeToken(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== TOKEN_LENGTH) return null;
  for (const ch of cleaned) {
    if (!CODE_ALPHABET.includes(ch)) return null;
  }
  return cleaned;
}

/**
 * @param {{ db: import('better-sqlite3').Database, requireAuth: Function }} deps
 */
function createSharingRouter({ db, requireAuth }) {
  const router = express.Router();

  /** Load the trip row or null. */
  const getTrip = (tripId) => db.prepare('SELECT id, owner_id FROM trips WHERE id = ?').get(tripId);

  /** Invite row or null (scoped to a trip so codes never cross trips). */
  const getInvite = (tripId, code) =>
    db.prepare('SELECT * FROM trip_invites WHERE trip_id = ? AND code = ?').get(tripId, code);

  const inviteView = (row) => ({
    code: formatCode(row.code),
    role: row.role,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    maxUses: row.max_uses,
    uses: row.uses,
  });

  // ------------------------------------------------------------------
  // Invites (owner only)
  // ------------------------------------------------------------------

  router.post('/trips/:tripId/invites', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can manage invites' });
    }

    const { role, expiresInDays, maxUses } = req.body || {};
    if (role !== 'editor' && role !== 'viewer') {
      return res.status(400).json({ error: 'role must be "editor" or "viewer"' });
    }
    if (expiresInDays != null) {
      const days = Number(expiresInDays);
      if (!Number.isInteger(days) || days < 1 || days > MAX_EXPIRES_IN_DAYS) {
        return res.status(400).json({ error: `expiresInDays must be an integer 1-${MAX_EXPIRES_IN_DAYS}` });
      }
    }
    if (maxUses != null) {
      const uses = Number(maxUses);
      if (!Number.isInteger(uses) || uses < 1 || uses > MAX_USES) {
        return res.status(400).json({ error: `maxUses must be an integer 1-${MAX_USES}` });
      }
    }

    const now = Date.now();
    let code;
    let attempts = 0;
    do {
      code = generateCode();
      attempts++;
    } while (attempts < 10 && db.prepare('SELECT 1 FROM trip_invites WHERE code = ?').get(code));
    if (attempts >= 10) {
      return res.status(500).json({ error: 'Could not generate a unique invite code' });
    }

    const expiresAt = expiresInDays != null ? now + Number(expiresInDays) * 86400000 : null;
    db.prepare(
      `INSERT INTO trip_invites (code, trip_id, role, created_by, created_at, expires_at, max_uses, uses, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL)`
    ).run(code, trip.id, role, req.user.id, now, expiresAt, maxUses != null ? Number(maxUses) : 1);

    res.status(201).json({
      ...inviteView({ code, role, created_at: now, expires_at: expiresAt, max_uses: maxUses != null ? Number(maxUses) : 1, uses: 0 }),
      joinPath: `/?join=${formatCode(code)}`,
    });
  });

  router.get('/trips/:tripId/invites', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can manage invites' });
    }

    const now = Date.now();
    const rows = db
      .prepare(
        `SELECT * FROM trip_invites
         WHERE trip_id = ? AND revoked_at IS NULL
           AND (expires_at IS NULL OR expires_at > ?)
           AND uses < max_uses
         ORDER BY created_at DESC`
      )
      .all(trip.id, now);
    res.json({ invites: rows.map(inviteView) });
  });

  router.delete('/trips/:tripId/invites/:code', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can manage invites' });
    }

    const code = normalizeCode(req.params.code);
    if (!code) return res.status(404).json({ error: 'Invite not found' });
    const invite = getInvite(trip.id, code);
    if (!invite) return res.status(404).json({ error: 'Invite not found' });

    if (invite.revoked_at == null) {
      db.prepare('UPDATE trip_invites SET revoked_at = ? WHERE code = ?').run(Date.now(), code);
    }
    res.json({ revoked: true });
  });

  // ------------------------------------------------------------------
  // Public links (owner only) - external-share V1
  // ------------------------------------------------------------------

  const publicLinkView = (row) => ({
    token: formatToken(row.token),
    tripId: row.trip_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  });

  router.post('/trips/:tripId/public-links', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can manage public links' });
    }

    const { expiresInDays } = req.body || {};
    if (expiresInDays != null) {
      const days = Number(expiresInDays);
      if (!Number.isInteger(days) || days < 1 || days > MAX_EXPIRES_IN_DAYS) {
        return res.status(400).json({ error: `expiresInDays must be an integer 1-${MAX_EXPIRES_IN_DAYS}` });
      }
    }

    const now = Date.now();
    let token;
    let attempts = 0;
    do {
      token = generateToken();
      attempts++;
    } while (attempts < 10 && db.prepare('SELECT 1 FROM trip_public_links WHERE token = ?').get(token));
    if (attempts >= 10) {
      return res.status(500).json({ error: 'Could not generate a unique link token' });
    }

    const expiresAt = expiresInDays != null ? now + Number(expiresInDays) * 86400000 : null;
    db.prepare(
      `INSERT INTO trip_public_links (token, trip_id, created_by, created_at, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, NULL)`
    ).run(token, trip.id, req.user.id, now, expiresAt);

    res.status(201).json({
      link: publicLinkView({ token, trip_id: trip.id, created_at: now, expires_at: expiresAt, revoked_at: null }),
      // /view/ (not /share/, which is taken by the trip-import route).
      path: `/view/${formatToken(token)}`,
    });
  });

  router.get('/trips/:tripId/public-links', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can manage public links' });
    }

    // All links (revoked/expired included) so the owner sees full history;
    // the client marks state from revokedAt / expiresAt.
    const rows = db
      .prepare('SELECT * FROM trip_public_links WHERE trip_id = ? ORDER BY created_at DESC')
      .all(trip.id);
    res.json({ links: rows.map(publicLinkView) });
  });

  router.delete('/public-links/:token', requireAuth, (req, res) => {
    const token = normalizeToken(req.params.token);
    if (!token) return res.status(404).json({ error: 'Link not found' });

    const link = db.prepare('SELECT * FROM trip_public_links WHERE token = ?').get(token);
    if (!link) return res.status(404).json({ error: 'Link not found' });

    const trip = getTrip(link.trip_id);
    if (!trip || trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can revoke this link' });
    }

    if (link.revoked_at == null) {
      db.prepare('UPDATE trip_public_links SET revoked_at = ? WHERE token = ?').run(Date.now(), token);
    }
    res.json({ revoked: true });
  });

  // ------------------------------------------------------------------
  // Join (any signed-in user)
  // ------------------------------------------------------------------

  router.post('/join', requireAuth, (req, res) => {
    const code = normalizeCode(req.body && req.body.code);
    if (!code) return res.status(400).json({ error: 'Enter a valid invite code' });

    const invite = db.prepare('SELECT * FROM trip_invites WHERE code = ?').get(code);
    if (!invite || invite.revoked_at != null) {
      return res.status(404).json({ error: 'Invalid invite code' });
    }

    const trip = getTrip(invite.trip_id);
    if (!trip) return res.status(404).json({ error: 'Invalid invite code' });

    // Idempotent before the expiry/use-limit checks: an existing member (or
    // the owner) redeeming an old code just gets their role back, even if the
    // code itself is spent. Membership is independent of the invite.
    if (trip.owner_id === req.user.id) {
      return res.json({ tripId: trip.id, role: 'owner', joined: false });
    }
    const existing = db
      .prepare('SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?')
      .get(trip.id, req.user.id);
    if (existing) {
      return res.json({ tripId: trip.id, role: existing.role, joined: false });
    }

    const now = Date.now();
    if (invite.expires_at != null && invite.expires_at <= now) {
      return res.status(410).json({ error: 'This invite code has expired' });
    }
    if (invite.uses >= invite.max_uses) {
      return res.status(410).json({ error: 'This invite code has reached its use limit' });
    }

    db.transaction(() => {
      db.prepare(
        `INSERT INTO trip_members (trip_id, user_id, role, added_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(trip.id, req.user.id, invite.role, now, now);
      db.prepare('UPDATE trip_invites SET uses = uses + 1 WHERE code = ?').run(code);
    })();

    res.status(201).json({ tripId: trip.id, role: invite.role, joined: true });
  });

  // ------------------------------------------------------------------
  // Members (read: any member; manage: owner)
  // ------------------------------------------------------------------

  router.get('/trips/:tripId/members', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const role = getRole(db, req.user.id, trip.id);
    if (!role) return res.status(403).json({ error: 'Not a member of this trip' });

    const owner = db.prepare('SELECT id, name, email FROM "user" WHERE id = ?').get(trip.owner_id);
    const members = db
      .prepare(
        `SELECT tm.user_id AS id, u.name, u.email, tm.role, tm.added_at AS addedAt
         FROM trip_members tm JOIN "user" u ON u.id = tm.user_id
         WHERE tm.trip_id = ?
         ORDER BY tm.added_at`
      )
      .all(trip.id);

    res.json({
      owner: owner ? { id: owner.id, name: owner.name, email: owner.email } : null,
      members,
      yourRole: role,
    });
  });

  router.patch('/trips/:tripId/members/:userId', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can change roles' });
    }

    const { role } = req.body || {};
    if (role !== 'editor' && role !== 'viewer') {
      return res.status(400).json({ error: 'role must be "editor" or "viewer"' });
    }
    if (req.params.userId === trip.owner_id) {
      return res.status(409).json({ error: 'The owner role cannot be changed' });
    }

    const member = db
      .prepare('SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?')
      .get(trip.id, req.params.userId);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    db.prepare('UPDATE trip_members SET role = ?, updated_at = ? WHERE trip_id = ? AND user_id = ?').run(
      role,
      Date.now(),
      trip.id,
      req.params.userId
    );
    const user = db.prepare('SELECT id, name, email FROM "user" WHERE id = ?').get(req.params.userId);
    res.json({ member: { id: user.id, name: user.name, email: user.email, role } });
  });

  router.delete('/trips/:tripId/members/:userId', requireAuth, (req, res) => {
    const trip = getTrip(req.params.tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const isSelf = req.params.userId === req.user.id;

    if (isSelf) {
      // Leave: non-owner members only.
      if (trip.owner_id === req.user.id) {
        return res.status(409).json({ error: 'The owner cannot leave their own trip' });
      }
      const member = db
        .prepare('SELECT 1 FROM trip_members WHERE trip_id = ? AND user_id = ?')
        .get(trip.id, req.user.id);
      if (!member) return res.status(404).json({ error: 'You are not a member of this trip' });
      db.prepare('DELETE FROM trip_members WHERE trip_id = ? AND user_id = ?').run(trip.id, req.user.id);
      return res.json({ left: true });
    }

    // Removing someone else: owner only.
    if (trip.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the trip owner can remove members' });
    }
    if (req.params.userId === trip.owner_id) {
      return res.status(409).json({ error: 'The owner cannot be removed' });
    }
    const member = db
      .prepare('SELECT 1 FROM trip_members WHERE trip_id = ? AND user_id = ?')
      .get(trip.id, req.params.userId);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    db.prepare('DELETE FROM trip_members WHERE trip_id = ? AND user_id = ?').run(trip.id, req.params.userId);
    res.json({ removed: true });
  });

  return router;
}

module.exports = {
  createSharingRouter,
  generateCode,
  formatCode,
  normalizeCode,
  generateToken,
  formatToken,
  normalizeToken,
};