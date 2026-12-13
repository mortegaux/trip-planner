/**
 * applyRefineSuggestions (ai-intelligence T3): the non-destructive apply path
 * must write well-formed 'suggested'/'ai' activity records, skip empty titles,
 * and fall back to the trip start date + 'Other' category when the model is
 * vague. Real Dexie store via fake-indexeddb.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { db, ACTIVITY_CATEGORIES } from '../db';
import { applyRefineSuggestions } from '../utils/aiBridge';
import type { RefineResult } from '../utils/aiBridge';

describe('applyRefineSuggestions', () => {
  beforeEach(async () => {
    await db.activities.clear();
  });

  it('writes suggested/ai records with ids, metadata, and the trip id', async () => {
    const result: RefineResult = {
      activities: [
        { title: 'Time Out Market', date: '2027-04-03', time: '19:00', category: 'Food', cost: 40, notes: 'dinner' },
      ],
      changes: ['Added a food hall evening'],
      reasoning: 'Filled the empty evening slot.',
    };

    const added = await applyRefineSuggestions('trip-1', result, '2027-04-02');

    expect(added).toHaveLength(1);
    const stored = await db.activities.get(added[0].id);
    expect(stored).toBeTruthy();
    expect(stored!.tripId).toBe('trip-1');
    expect(stored!.title).toBe('Time Out Market');
    expect(stored!.date).toBe('2027-04-03');
    expect(stored!.status).toBe('suggested');
    expect(stored!.source).toBe('ai');
    expect(stored!.category).toBe('Food');
    expect(stored!.aiMetadata).toMatchObject({ kind: 'refine', reasoning: 'Filled the empty evening slot.' });
    expect(stored!.updatedAt).toBeTruthy();
  });

  it('skips suggestions with a missing/blank title', async () => {
    const result: RefineResult = {
      activities: [{ title: '', date: '2027-04-03' }, { title: '   ' }, { title: 'Real one', date: '2027-04-04' }],
      changes: [],
      reasoning: 'x',
    };
    const added = await applyRefineSuggestions('trip-1', result, '2027-04-02');
    expect(added).toHaveLength(1);
    expect(added[0].title).toBe('Real one');
  });

  it('falls back to the trip start date and Other for vague output', async () => {
    const result: RefineResult = {
      activities: [{ title: 'Mystery spot' }],
      changes: [],
      reasoning: 'x',
    };
    const added = await applyRefineSuggestions('trip-1', result, '2027-04-02');
    const stored = await db.activities.get(added[0].id);
    expect(stored!.date).toBe('2027-04-02');
    expect(ACTIVITY_CATEGORIES.includes(stored!.category!)).toBe(true);
    expect(stored!.category).toBe('Other');
  });

  it('writes nothing when there are no usable suggestions', async () => {
    const result: RefineResult = { activities: [], changes: [], reasoning: 'solid' };
    const added = await applyRefineSuggestions('trip-1', result, '2027-04-02');
    expect(added).toHaveLength(0);
    const count = await db.activities.count();
    expect(count).toBe(0);
  });
});