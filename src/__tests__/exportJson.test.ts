import { describe, it, expect } from 'vitest';
import { buildExportData, serializeTripJSON } from '../utils/exportJson';
import type { Trip, Activity, Document } from '../db';

describe('buildExportData', () => {
  const trip: Trip = {
    id: 'trip-1',
    name: 'Test Trip',
    startDate: '2026-01-01',
    endDate: '2026-01-05',
    budget: 1000,
    currency: 'USD',
  };

  const activities: Activity[] = [
    { id: 'act-1', tripId: 'trip-1', title: 'Activity 1', date: '2026-01-01', sortOrder: 0, status: 'confirmed', source: 'user' },
    { id: 'act-2', tripId: 'trip-1', title: 'Activity 2', date: '2026-01-02', sortOrder: 0, status: 'confirmed', source: 'user' },
  ];

  const documents: Document[] = [
    { id: 'doc-1', tripId: 'trip-1', name: 'ticket.pdf', type: 'application/pdf', data: new Blob(['test']), category: 'Flight' },
  ];

  it('strips id and tripId from exported data', () => {
    const data = buildExportData(trip, activities, documents);
    expect(data.trip).not.toHaveProperty('id');
    expect(data.activities[0]).not.toHaveProperty('id');
    expect(data.activities[0]).not.toHaveProperty('tripId');
    expect(data.documents[0]).not.toHaveProperty('id');
    expect(data.documents[0]).not.toHaveProperty('tripId');
    expect(data.documents[0]).not.toHaveProperty('data');
  });

  it('includes version and exportedAt', () => {
    const data = buildExportData(trip, activities, documents);
    expect(data.version).toBe(1);
    expect(data.exportedAt).toBeDefined();
  });

  it('preserves all trip fields except id', () => {
    const data = buildExportData(trip, activities, documents);
    expect(data.trip.name).toBe('Test Trip');
    expect(data.trip.budget).toBe(1000);
    expect(data.trip.currency).toBe('USD');
  });

  it('preserves activity fields except id and tripId', () => {
    const data = buildExportData(trip, activities, documents);
    expect(data.activities).toHaveLength(2);
    expect(data.activities[0].title).toBe('Activity 1');
  });
});

describe('serializeTripJSON', () => {
  it('returns a valid JSON string', () => {
    const trip: Trip = { id: 'trip-1', name: 'T', startDate: '2026-01-01', endDate: '2026-01-02' };
    const json = serializeTripJSON(trip, [], []);
    const parsed = JSON.parse(json);
    expect(parsed.version).toBe(1);
    expect(parsed.trip.name).toBe('T');
  });
});
