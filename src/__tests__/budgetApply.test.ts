/**
 * applyBudgetEstimates (ai-intelligence T4): the apply path must fill `cost`
 * only on activities that lack one, match by activityId or title, never
 * overwrite an existing cost, and skip unmatched estimates. Real Dexie store.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db';
import { applyBudgetEstimates } from '../utils/aiBridge';
import type { BudgetResult } from '../utils/aiBridge';
import type { Activity } from '../db';

const mk = (over: Partial<Activity>): Activity => ({
  id: 'x',
  tripId: 'trip-1',
  title: 'Activity',
  date: '2027-04-03',
  status: 'confirmed',
  source: 'user',
  ...over,
});

describe('applyBudgetEstimates', () => {
  beforeEach(async () => {
    await db.activities.clear();
  });

  it('fills cost on un-costed activities matched by id', async () => {
    const a = mk({ id: 'a1', title: 'Tram 28 ride' });
    await db.activities.add(a);
    const result: BudgetResult = {
      estimates: [{ activityId: 'a1', title: 'Tram 28 ride', estimatedCost: 5, currency: 'USD' }],
      totalEstimate: 5,
      budgetRead: null,
    };

    const n = await applyBudgetEstimates(result, [a]);
    expect(n).toBe(1);
    const stored = await db.activities.get('a1');
    expect(stored!.cost).toBe(5);
    expect(stored!.updatedAt).toBeTruthy();
  });

  it('falls back to a case-insensitive title match when activityId is null', async () => {
    const a = mk({ id: 'a1', title: 'Sushi Class' });
    await db.activities.add(a);
    const result: BudgetResult = {
      estimates: [{ activityId: null, title: 'sushi class', estimatedCost: 60, currency: 'USD' }],
      totalEstimate: 60,
      budgetRead: null,
    };

    const n = await applyBudgetEstimates(result, [a]);
    expect(n).toBe(1);
    expect((await db.activities.get('a1'))!.cost).toBe(60);
  });

  it('never overwrites an existing cost', async () => {
    const a = mk({ id: 'a1', title: 'Already priced', cost: 30 });
    await db.activities.add(a);
    const result: BudgetResult = {
      estimates: [{ activityId: 'a1', title: 'Already priced', estimatedCost: 99, currency: 'USD' }],
      totalEstimate: 99,
      budgetRead: null,
    };

    const n = await applyBudgetEstimates(result, [a]);
    expect(n).toBe(0);
    expect((await db.activities.get('a1'))!.cost).toBe(30);
  });

  it('skips unmatched estimates and invalid costs', async () => {
    const a = mk({ id: 'a1', title: 'Real' });
    await db.activities.add(a);
    const result: BudgetResult = {
      estimates: [
        { activityId: 'ghost', title: 'Does not exist', estimatedCost: 10, currency: 'USD' },
        { activityId: null, title: '', estimatedCost: Number.NaN, currency: 'USD' },
      ],
      totalEstimate: 10,
      budgetRead: null,
    };

    const n = await applyBudgetEstimates(result, [a]);
    expect(n).toBe(0);
    expect((await db.activities.get('a1'))!.cost).toBeUndefined();
  });

  it('writes nothing when there are no estimates', async () => {
    const result: BudgetResult = { estimates: [], totalEstimate: 0, budgetRead: null };
    const n = await applyBudgetEstimates(result, []);
    expect(n).toBe(0);
    expect(await db.activities.count()).toBe(0);
  });
});