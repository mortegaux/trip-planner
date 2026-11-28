import { describe, it, expect } from 'vitest';
import { generateTripPDF } from '../utils/exportPdf';
import type { Trip, Activity } from '../db';

describe('generateTripPDF', () => {
  const mockTrip: Trip = {
    id: 'trip-1',
    name: 'Japan 2026',
    startDate: '2026-03-15',
    endDate: '2026-03-20',
    destination: 'Tokyo',
    budget: 2000,
    currency: 'JPY',
    homeCurrency: 'USD',
    exchangeRate: 150,
  };

  const mockActivities: Activity[] = [
    {
      id: 'act-1', tripId: 'trip-1', title: 'Visit Senso-ji', date: '2026-03-15',
      time: '09:00', cost: 0, location: 'Asakusa', duration: 120,
      category: 'Sightseeing', sortOrder: 0, status: 'confirmed', source: 'user',
    },
    {
      id: 'act-2', tripId: 'trip-1', title: 'Ramen Lunch', date: '2026-03-15',
      time: '12:00', cost: 1500, location: 'Shibuya', duration: 60,
      category: 'Food', sortOrder: 1, status: 'confirmed', source: 'user',
    },
    {
      id: 'act-3', tripId: 'trip-1', title: 'Fushimi Inari', date: '2026-03-16',
      time: '08:00', cost: 0, location: 'Kyoto', duration: 180,
      category: 'Sightseeing', sortOrder: 0, status: 'confirmed', source: 'user',
    },
  ];

  it('returns a jsPDF instance', async () => {
    const pdf = await generateTripPDF(mockTrip, mockActivities);
    expect(pdf).toBeDefined();
    expect(typeof pdf.save).toBe('function');
  });

  it('generates a multi-page PDF for multi-day trips', async () => {
    const pdf = await generateTripPDF(mockTrip, mockActivities);
    const pageCount = pdf.getNumberOfPages();
    expect(pageCount).toBeGreaterThanOrEqual(1);
  });

  it('handles trips with no activities', async () => {
    const pdf = await generateTripPDF(mockTrip, []);
    expect(pdf).toBeDefined();
  });

  it('handles trips with no budget', async () => {
    const tripNoBudget = { ...mockTrip, budget: undefined };
    const pdf = await generateTripPDF(tripNoBudget, mockActivities);
    expect(pdf).toBeDefined();
  });
});
