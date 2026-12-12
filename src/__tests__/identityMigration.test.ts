import { describe, it, expect, beforeEach } from 'vitest';
import { db, migrateLocalIdentity, DEFAULT_USER_ID } from '../db';

const SESSION_USER = 'user-session-abc';
const OTHER_USER = 'user-other-xyz';

async function clearAll() {
  await db.trips.clear();
  await db.activities.clear();
  await db.documents.clear();
  await db.aiSessions.clear();
  await db.deletedRecords.clear();
}

describe('migrateLocalIdentity', () => {
  beforeEach(async () => {
    await clearAll();
    localStorage.clear();
  });

  it('re-attributes default-user records across every table', async () => {
    await db.trips.add({ id: 't1', name: 'Trip 1', startDate: '2026-06-01', endDate: '2026-06-05' });
    await db.activities.add({
      id: 'a1', tripId: 't1', title: 'Museum', date: '2026-06-01',
      status: 'confirmed', source: 'user',
    });
    await db.documents.add({
      id: 'd1', tripId: 't1', name: 'Flight', type: 'pdf',
      data: new Blob(['x']), category: 'Flight',
    });
    await db.aiSessions.add({
      id: 's1', prompt: 'plan', responseRaw: '{}', timestamp: new Date(), status: 'completed',
    });
    await db.deletedRecords.add({ id: 'gone1', entityType: 'trip', deletedAt: new Date().toISOString() });

    const result = await migrateLocalIdentity(SESSION_USER);

    expect(result.migrated).toBe(5);
    expect((await db.trips.get('t1'))?.userId).toBe(SESSION_USER);
    expect((await db.activities.get('a1'))?.userId).toBe(SESSION_USER);
    expect((await db.documents.get('d1'))?.userId).toBe(SESSION_USER);
    expect((await db.aiSessions.get('s1'))?.userId).toBe(SESSION_USER);
    expect((await db.deletedRecords.get('gone1'))?.userId).toBe(SESSION_USER);
  });

  it('never touches records owned by another user', async () => {
    await db.trips.add({
      id: 't-mine', name: 'Mine', startDate: '2026-06-01', endDate: '2026-06-02',
      userId: DEFAULT_USER_ID,
    });
    await db.trips.add({
      id: 't-theirs', name: 'Theirs', startDate: '2026-07-01', endDate: '2026-07-02',
      userId: OTHER_USER,
    });

    const result = await migrateLocalIdentity(SESSION_USER);

    expect(result.migrated).toBe(1);
    expect((await db.trips.get('t-mine'))?.userId).toBe(SESSION_USER);
    expect((await db.trips.get('t-theirs'))?.userId).toBe(OTHER_USER);
  });

  it('is a no-op on a second run', async () => {
    await db.trips.add({ id: 't1', name: 'Trip 1', startDate: '2026-06-01', endDate: '2026-06-05' });
    await db.activities.add({
      id: 'a1', tripId: 't1', title: 'Museum', date: '2026-06-01',
      status: 'confirmed', source: 'user',
    });

    const first = await migrateLocalIdentity(SESSION_USER);
    const second = await migrateLocalIdentity(SESSION_USER);

    expect(first.migrated).toBe(2);
    expect(second.migrated).toBe(0);
    expect((await db.trips.get('t1'))?.userId).toBe(SESSION_USER);
  });

  it('migrates an empty database without error', async () => {
    const result = await migrateLocalIdentity(SESSION_USER);
    expect(result.migrated).toBe(0);
  });
});