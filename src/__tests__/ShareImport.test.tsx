import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ShareImport from '../components/ShareImport';
import { encodeSharePayload } from '../utils/shareLink';
import { db } from '../db';

const validPayload = {
  v: 1,
  t: { name: '京都 2026 🍜', startDate: '2026-04-01', endDate: '2026-04-02' },
  a: [
    { title: 'Ramen lunch', date: '2026-04-01' },
    { title: 'Temple visit', date: '2026-04-01' },
    { title: 'Farewell dinner', date: '2026-04-02' },
  ],
};

function renderShareImport(encoded: string) {
  return render(
    <MemoryRouter initialEntries={[`/share/${encoded}`]}>
      <Routes>
        <Route path="/share/:data" element={<ShareImport />} />
        <Route path="/trip/:id" element={<div>Trip Details Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ShareImport', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
  });

  afterEach(async () => {
    await db.trips.clear();
    await db.activities.clear();
    cleanup();
  });

  it('previews a valid Unicode payload and imports it into Dexie', async () => {
    const encoded = encodeSharePayload(validPayload);
    renderShareImport(encoded);

    expect(screen.getByText(/京都 2026 🍜/)).toBeTruthy();

    fireEvent.click(screen.getByText(/Import this trip/i));

    expect(await screen.findByText(/Trip Details Page/i)).toBeTruthy();

    const trips = await db.trips.toArray();
    const activities = await db.activities.toArray();
    expect(trips).toHaveLength(1);
    expect(activities).toHaveLength(3);

    const day1 = activities
      .filter((a) => a.date === '2026-04-01')
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const day2 = activities
      .filter((a) => a.date === '2026-04-02')
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    expect(day1.map((a) => a.sortOrder)).toEqual([0, 1]);
    expect(day2.map((a) => a.sortOrder)).toEqual([0]);
  });

  it('renders Invalid Share Link for garbage data without crashing', () => {
    renderShareImport('!!!not-valid!!!');
    expect(screen.getByText(/Invalid Share Link/i)).toBeTruthy();
  });

  it('renders Invalid Share Link for a payload missing the activities array', () => {
    const encoded = encodeSharePayload({
      v: 1,
      t: { name: 'Bad', startDate: '2026-04-01', endDate: '2026-04-02' },
    } as never);
    renderShareImport(encoded);
    expect(screen.getByText(/Invalid Share Link/i)).toBeTruthy();
  });
});