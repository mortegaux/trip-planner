/**
 * applyPackingList (ai-intelligence T5): replace semantics (the trip's prior
 * list is cleared), blank-name filtering, unchecked defaults, and field mapping.
 * Real Dexie store via fake-indexeddb.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db';
import { applyPackingList } from '../utils/aiBridge';
import type { PackingResult } from '../utils/aiBridge';

describe('applyPackingList', () => {
  beforeEach(async () => {
    await db.packingItems.clear();
  });

  it('writes unchecked items with mapped fields', async () => {
    const result: PackingResult = {
      items: [
        { name: 'Passport', category: 'Documents', quantity: 1, reason: 'International travel' },
        { name: 'Hiking boots', category: 'Clothing' },
      ],
      notes: 'Pack light.',
    };

    const written = await applyPackingList('trip-1', result);
    expect(written).toHaveLength(2);

    const stored = await db.packingItems.where('tripId').equals('trip-1').toArray();
    expect(stored).toHaveLength(2);
    const passport = stored.find((i) => i.name === 'Passport');
    expect(passport!.checked).toBe(false);
    expect(passport!.category).toBe('Documents');
    expect(passport!.quantity).toBe(1);
    expect(passport!.reason).toBe('International travel');
    expect(passport!.updatedAt).toBeTruthy();
    const boots = stored.find((i) => i.name === 'Hiking boots');
    expect(boots!.category).toBe('Clothing');
  });

  it('replaces the trip prior list', async () => {
    await db.packingItems.add({ id: 'old-1', tripId: 'trip-1', name: 'Old item', category: 'Other', checked: true });
    await db.packingItems.add({ id: 'other-trip', tripId: 'trip-2', name: 'Other trip item', category: 'Other', checked: false });

    const result: PackingResult = { items: [{ name: 'New item', category: 'Other' }], notes: '' };
    await applyPackingList('trip-1', result);

    const trip1 = await db.packingItems.where('tripId').equals('trip-1').toArray();
    expect(trip1).toHaveLength(1);
    expect(trip1[0].name).toBe('New item');
    // A different trip's list is untouched.
    const trip2 = await db.packingItems.where('tripId').equals('trip-2').toArray();
    expect(trip2).toHaveLength(1);
  });

  it('skips blank names and defaults a missing category to Other', async () => {
    const result: PackingResult = {
      items: [{ name: '', category: 'Other' }, { name: '   ' }, { name: 'Valid', category: '' }],
      notes: '',
    };
    const written = await applyPackingList('trip-1', result);
    expect(written).toHaveLength(1);
    expect(written[0].name).toBe('Valid');
    expect(written[0].category).toBe('Other');
  });

  it('clears the list when the result has no usable items', async () => {
    await db.packingItems.add({ id: 'old-1', tripId: 'trip-1', name: 'Old item', category: 'Other', checked: false });
    const result: PackingResult = { items: [], notes: '' };
    const written = await applyPackingList('trip-1', result);
    expect(written).toHaveLength(0);
    const remaining = await db.packingItems.where('tripId').equals('trip-1').count();
    expect(remaining).toBe(0);
  });
});