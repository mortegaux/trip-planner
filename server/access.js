/**
 * Trip access helpers (shared-trips V1).
 *
 * Pure functions over the better-sqlite3 handle: role resolution, ACL
 * checks, and the trip-id sets that drive pull scoping. The sharing router
 * and the sync router share these so access rules can never diverge.
 * Identity is always the authenticated session user; nothing here reads
 * client-supplied ids.
 */
'use strict';

const WRITE_ROLES = new Set(['owner', 'editor']);

/** Role of userId on tripId: 'owner' | 'editor' | 'viewer' | null. */
function getRole(db, userId, tripId) {
  if (!tripId) return null;
  const trip = db.prepare('SELECT owner_id FROM trips WHERE id = ?').get(tripId);
  if (!trip) return null;
  if (trip.owner_id === userId) return 'owner';
  const member = db
    .prepare('SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?')
    .get(tripId, userId);
  return member ? member.role : null;
}

/** True when userId may write (owner or editor) on tripId. */
function canWrite(db, userId, tripId) {
  return WRITE_ROLES.has(getRole(db, userId, tripId));
}

/**
 * Trip ids whose records the user may PULL: owned trips plus trips with a
 * current membership row (any role).
 */
function getAccessibleTripIds(db, userId) {
  const owned = db.prepare('SELECT id FROM trips WHERE owner_id = ?').all(userId);
  const member = db
    .prepare(
      `SELECT tm.trip_id FROM trip_members tm
       JOIN trips t ON t.id = tm.trip_id
       WHERE tm.user_id = ?`
    )
    .all(userId);
  return new Set([...owned.map((r) => r.id), ...member.map((r) => r.trip_id)]);
}

/**
 * Trip ids whose TOMBSTONES the user may pull: current access, plus trips the
 * user was ever a member of (member rows deliberately survive trip deletion
 * so deletion tombstones can still reach former members).
 */
function getTombstoneScopeTripIds(db, userId) {
  const ids = getAccessibleTripIds(db, userId);
  const former = db
    .prepare('SELECT trip_id FROM trip_members WHERE user_id = ?')
    .all(userId)
    .map((r) => r.trip_id);
  for (const id of former) ids.add(id);
  return ids;
}

/** Memberships for the sync response: only trips that still exist. */
function getMemberships(db, userId) {
  const owned = db
    .prepare(`SELECT id AS tripId, 'owner' AS role FROM trips WHERE owner_id = ?`)
    .all(userId);
  const member = db
    .prepare(
      `SELECT tm.trip_id AS tripId, tm.role AS role
       FROM trip_members tm JOIN trips t ON t.id = tm.trip_id
       WHERE tm.user_id = ?`
    )
    .all(userId);
  return [...owned, ...member];
}

module.exports = {
  WRITE_ROLES,
  getRole,
  canWrite,
  getAccessibleTripIds,
  getTombstoneScopeTripIds,
  getMemberships,
};