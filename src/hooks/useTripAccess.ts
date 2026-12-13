/**
 * Trip access hook (shared-trips V1).
 *
 * Resolves the current user's role on a trip from the local tripAccess mirror
 * (written only by the sync engine), falling back to local ownership for
 * trips that predate the first cloud sync. undefined = still loading.
 *
 * UI uses this to gate edit affordances; the server ACL is the real gate.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getCurrentUserId, type TripRole } from '../db';

export interface TripAccessState {
  /** 'owner' | 'editor' | 'viewer', null when the user has no access,
   *  undefined while the query is still loading. */
  role: TripRole | null | undefined;
  /** True when the trip exists locally and the user may write it. */
  canEdit: boolean;
}

export function useTripAccess(tripId: string | undefined): TripAccessState {
  const userId = getCurrentUserId();

  const state = useLiveQuery<{ role: TripRole | null; canEdit: boolean } | undefined>(
    async () => {
      if (!tripId) return { role: null, canEdit: false };
      const [trip, access] = await Promise.all([
        db.trips.get(tripId),
        db.tripAccess.where('[userId+tripId]').equals([userId, tripId]).first(),
      ]);
      if (!trip) return { role: null, canEdit: false };

      // Local ownership (or legacy unowned trip) means owner until the server
      // says otherwise; a membership row is authoritative when present.
      const role: TripRole | null =
        access?.role ?? (trip.userId && trip.userId !== userId ? null : 'owner');
      return { role, canEdit: role === 'owner' || role === 'editor' };
    },
    [tripId, userId]
  );

  return {
    role: state === undefined ? undefined : state.role,
    canEdit: state?.canEdit ?? false,
  };
}