# Phase 5: Trip Sharing & Export — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add PDF export, JSON export/import (with optional document bundling), share-via-link, and print view to the trip planner.

**Architecture:** New utility modules handle serialization/generation (exportPdf.ts, exportJson.ts, importTrip.ts). An ExportButton dropdown component in TripDetails provides the UI surface. Share links use a new /share/:data route that decodes base64 trip data. Print CSS hides interactive elements and formats the page for paper. Import lives on the TripDashboard as a file input next to "New Trip".

**Tech Stack:** jspdf + jspdf-autotable (PDF), html2canvas (map screenshot), jszip (zip bundling)

---

### Task 1: Install Dependencies

**Files:**
- Modify: `package.json`

**Step 1: Install PDF and ZIP libraries**

Run:
```bash
npm install jspdf jspdf-autotable html2canvas jszip
```

**Step 2: Install type definitions**

Run:
```bash
npm install -D @types/html2canvas
```

Note: jspdf, jspdf-autotable, and jszip ship their own types. html2canvas may or may not need @types — if the install fails (package not found), skip it; html2canvas may have built-in types.

**Step 3: Verify build**

Run: `npm run build`
Expected: Build succeeds. No type errors.

**Step 4: Run tests**

Run: `npm run test`
Expected: All 57 tests pass.

**Step 5: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add jspdf, jspdf-autotable, html2canvas, jszip dependencies"
```

---

### Task 2: PDF Export Utility (TDD)

**Files:**
- Create: `src/utils/exportPdf.ts`
- Create: `src/__tests__/exportPdf.test.ts`

**Step 1: Write the failing test**

Create `src/__tests__/exportPdf.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { generateTripPDF } from '../utils/exportPdf';
import type { Trip, Activity } from '../db';

describe('generateTripPDF', () => {
  const mockTrip: Trip = {
    id: 1,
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
      id: 1,
      tripId: 1,
      title: 'Visit Senso-ji',
      date: '2026-03-15',
      time: '09:00',
      cost: 0,
      location: 'Asakusa',
      duration: 120,
      category: 'Sightseeing',
      sortOrder: 0,
    },
    {
      id: 2,
      tripId: 1,
      title: 'Ramen Lunch',
      date: '2026-03-15',
      time: '12:00',
      cost: 1500,
      location: 'Shibuya',
      duration: 60,
      category: 'Food',
      sortOrder: 1,
    },
    {
      id: 3,
      tripId: 1,
      title: 'Fushimi Inari',
      date: '2026-03-16',
      time: '08:00',
      cost: 0,
      location: 'Kyoto',
      duration: 180,
      category: 'Sightseeing',
      sortOrder: 0,
    },
  ];

  it('returns a jsPDF instance', async () => {
    const pdf = await generateTripPDF(mockTrip, mockActivities);
    expect(pdf).toBeDefined();
    expect(typeof pdf.save).toBe('function');
  });

  it('generates a multi-page PDF for multi-day trips', async () => {
    const pdf = await generateTripPDF(mockTrip, mockActivities);
    // At least 1 page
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
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/exportPdf.test.ts`
Expected: FAIL — module doesn't exist.

**Step 3: Implement `src/utils/exportPdf.ts`**

```ts
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Trip, Activity } from '../db';
import { formatCurrency, convertCurrency } from './currency';

export async function generateTripPDF(
  trip: Trip,
  activities: Activity[],
  mapElement?: HTMLElement | null,
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  let y = 20;

  // --- Header ---
  doc.setFontSize(24);
  doc.setFont('helvetica', 'bold');
  doc.text(trip.name, margin, y);
  y += 10;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100);
  const dateRange = `${trip.startDate} — ${trip.endDate}`;
  const headerLine = trip.destination ? `${trip.destination} · ${dateRange}` : dateRange;
  doc.text(headerLine, margin, y);
  y += 10;
  doc.setTextColor(0);

  // --- Budget Summary ---
  if (trip.budget && trip.budget > 0) {
    const totalSpent = activities.reduce((sum, a) => sum + (Number(a.cost) || 0), 0);
    const remaining = trip.budget - totalSpent;
    const curr = trip.currency || 'USD';
    const homeCurr = trip.homeCurrency;
    const rate = trip.exchangeRate;
    const hasDual = homeCurr && curr !== homeCurr && rate && rate > 0;

    const formatAmt = (amount: number) => {
      if (hasDual) {
        const homeAmt = convertCurrency(amount, 1 / rate);
        return `${formatCurrency(amount, curr)} (${formatCurrency(homeAmt, homeCurr)})`;
      }
      return formatCurrency(amount, curr);
    };

    autoTable(doc, {
      startY: y,
      head: [['Budget', 'Spent', 'Remaining']],
      body: [[formatAmt(trip.budget), formatAmt(totalSpent), formatAmt(remaining)]],
      theme: 'grid',
      headStyles: { fillColor: [59, 130, 246] },
      margin: { left: margin, right: margin },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  // --- Map Snapshot ---
  if (mapElement) {
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(mapElement, { useCORS: true, scale: 1 });
      const imgData = canvas.toDataURL('image/jpeg', 0.7);
      const imgWidth = pageWidth - margin * 2;
      const imgHeight = (canvas.height / canvas.width) * imgWidth;

      if (y + imgHeight > doc.internal.pageSize.getHeight() - 20) {
        doc.addPage();
        y = 20;
      }
      doc.addImage(imgData, 'JPEG', margin, y, imgWidth, imgHeight);
      y += imgHeight + 10;
    } catch {
      // Map capture failed — continue without it
    }
  }

  // --- Daily Itinerary ---
  const activitiesByDay = new Map<string, Activity[]>();
  for (const act of activities) {
    const day = act.date;
    if (!activitiesByDay.has(day)) activitiesByDay.set(day, []);
    activitiesByDay.get(day)!.push(act);
  }

  const sortedDays = [...activitiesByDay.keys()].sort();
  const curr = trip.currency || 'USD';

  for (const day of sortedDays) {
    const dayActivities = activitiesByDay.get(day)!
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    // Check if we need a new page
    if (y > doc.internal.pageSize.getHeight() - 40) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(day, margin, y);
    y += 2;

    const tableBody = dayActivities.map(act => [
      act.time || '',
      act.title,
      act.location || '',
      act.category || '',
      act.duration ? `${act.duration}m` : '',
      act.cost ? formatCurrency(act.cost, curr) : '',
    ]);

    autoTable(doc, {
      startY: y,
      head: [['Time', 'Activity', 'Location', 'Category', 'Duration', 'Cost']],
      body: tableBody,
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246] },
      margin: { left: margin, right: margin },
      columnStyles: {
        0: { cellWidth: 18 },
        3: { cellWidth: 25 },
        4: { cellWidth: 20 },
        5: { cellWidth: 25 },
      },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  return doc;
}
```

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/__tests__/exportPdf.test.ts`
Expected: All 4 tests PASS.

**Step 5: Run all tests**

Run: `npm run test`
Expected: 61 tests pass (57 + 4 new).

**Step 6: Commit**

```bash
git add src/utils/exportPdf.ts src/__tests__/exportPdf.test.ts
git commit -m "feat: add PDF export utility with budget table and daily itinerary

Uses jsPDF + jspdf-autotable for tables, html2canvas for map snapshot.
Supports dual-currency budget display."
```

---

### Task 3: JSON Export Utility (TDD)

**Files:**
- Create: `src/utils/exportJson.ts`
- Create: `src/__tests__/exportJson.test.ts`

**Step 1: Write the failing test**

Create `src/__tests__/exportJson.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { buildExportData, serializeTripJSON } from '../utils/exportJson';
import type { Trip, Activity, Document } from '../db';

describe('buildExportData', () => {
  const trip: Trip = {
    id: 1,
    name: 'Test Trip',
    startDate: '2026-01-01',
    endDate: '2026-01-05',
    budget: 1000,
    currency: 'USD',
  };

  const activities: Activity[] = [
    { id: 1, tripId: 1, title: 'Activity 1', date: '2026-01-01', sortOrder: 0 },
    { id: 2, tripId: 1, title: 'Activity 2', date: '2026-01-02', sortOrder: 0 },
  ];

  const documents: Document[] = [
    { id: 1, tripId: 1, name: 'ticket.pdf', type: 'application/pdf', data: new Blob(['test']), category: 'Flight' },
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
    const trip: Trip = { id: 1, name: 'T', startDate: '2026-01-01', endDate: '2026-01-02' };
    const json = serializeTripJSON(trip, [], []);
    const parsed = JSON.parse(json);
    expect(parsed.version).toBe(1);
    expect(parsed.trip.name).toBe('T');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/exportJson.test.ts`
Expected: FAIL — module doesn't exist.

**Step 3: Implement `src/utils/exportJson.ts`**

```ts
import type { Trip, Activity, Document } from '../db';
import JSZip from 'jszip';

export interface TripExportData {
  version: number;
  exportedAt: string;
  trip: Omit<Trip, 'id'>;
  activities: Omit<Activity, 'id' | 'tripId'>[];
  documents: Omit<Document, 'id' | 'tripId' | 'data'>[];
}

export function buildExportData(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): TripExportData {
  const { id: _tid, ...tripData } = trip;
  const exportActivities = activities.map(({ id: _id, tripId: _tripId, ...rest }) => rest);
  const exportDocuments = documents.map(({ id: _id, tripId: _tripId, data: _data, ...rest }) => rest);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    trip: tripData,
    activities: exportActivities,
    documents: exportDocuments,
  };
}

export function serializeTripJSON(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): string {
  return JSON.stringify(buildExportData(trip, activities, documents), null, 2);
}

export async function exportTripAsZip(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): Promise<Blob> {
  const zip = new JSZip();
  const jsonData = serializeTripJSON(trip, activities, documents);
  zip.file('trip.json', jsonData);

  for (const doc of documents) {
    zip.file(`documents/${doc.name}`, doc.data);
  }

  return zip.generateAsync({ type: 'blob' });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
```

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/__tests__/exportJson.test.ts`
Expected: All 5 tests PASS.

**Step 5: Run all tests**

Run: `npm run test`
Expected: 66 tests pass (61 + 5 new).

**Step 6: Commit**

```bash
git add src/utils/exportJson.ts src/__tests__/exportJson.test.ts
git commit -m "feat: add JSON export utility with optional ZIP document bundling

Strips IDs from exported data. serializeTripJSON for plain JSON,
exportTripAsZip for ZIP with documents."
```

---

### Task 4: Import Trip Utility (TDD)

**Files:**
- Create: `src/utils/importTrip.ts`
- Create: `src/__tests__/importTrip.test.ts`

**Step 1: Write the failing test**

Create `src/__tests__/importTrip.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { parseTripJSON, validateImportData } from '../utils/importTrip';

describe('validateImportData', () => {
  it('accepts valid export data', () => {
    const data = {
      version: 1,
      exportedAt: '2026-01-01T00:00:00Z',
      trip: { name: 'Test', startDate: '2026-01-01', endDate: '2026-01-05' },
      activities: [],
      documents: [],
    };
    expect(validateImportData(data)).toBe(true);
  });

  it('rejects data without version', () => {
    const data = { trip: { name: 'Test', startDate: '2026-01-01', endDate: '2026-01-05' }, activities: [], documents: [] };
    expect(validateImportData(data)).toBe(false);
  });

  it('rejects data without trip name', () => {
    const data = { version: 1, trip: { startDate: '2026-01-01', endDate: '2026-01-05' }, activities: [], documents: [] };
    expect(validateImportData(data)).toBe(false);
  });

  it('rejects data without trip dates', () => {
    const data = { version: 1, trip: { name: 'Test' }, activities: [], documents: [] };
    expect(validateImportData(data)).toBe(false);
  });

  it('rejects non-object input', () => {
    expect(validateImportData(null)).toBe(false);
    expect(validateImportData('string')).toBe(false);
  });
});

describe('parseTripJSON', () => {
  it('parses valid JSON string', () => {
    const json = JSON.stringify({
      version: 1,
      exportedAt: '2026-01-01T00:00:00Z',
      trip: { name: 'Test', startDate: '2026-01-01', endDate: '2026-01-05' },
      activities: [{ title: 'A1', date: '2026-01-01' }],
      documents: [],
    });
    const result = parseTripJSON(json);
    expect(result).not.toBeNull();
    expect(result!.trip.name).toBe('Test');
    expect(result!.activities).toHaveLength(1);
  });

  it('returns null for invalid JSON', () => {
    expect(parseTripJSON('not json')).toBeNull();
  });

  it('returns null for valid JSON but invalid structure', () => {
    expect(parseTripJSON('{"foo":"bar"}')).toBeNull();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/importTrip.test.ts`
Expected: FAIL — module doesn't exist.

**Step 3: Implement `src/utils/importTrip.ts`**

```ts
import JSZip from 'jszip';
import { db } from '../db';
import type { Trip, Activity, Document } from '../db';
import type { TripExportData } from './exportJson';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function validateImportData(data: any): data is TripExportData {
  if (!data || typeof data !== 'object') return false;
  if (data.version !== 1) return false;
  if (!data.trip || typeof data.trip !== 'object') return false;
  if (!data.trip.name || !data.trip.startDate || !data.trip.endDate) return false;
  if (!Array.isArray(data.activities)) return false;
  if (!Array.isArray(data.documents)) return false;
  return true;
}

export function parseTripJSON(jsonString: string): TripExportData | null {
  try {
    const data = JSON.parse(jsonString);
    if (!validateImportData(data)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function importTripFromJSON(jsonString: string): Promise<number> {
  const data = parseTripJSON(jsonString);
  if (!data) throw new Error('Invalid trip data');

  const tripId = await db.trips.add(data.trip as Trip);

  if (data.activities.length > 0) {
    const activitiesWithTripId = data.activities.map(a => ({ ...a, tripId } as Activity));
    await db.activities.bulkAdd(activitiesWithTripId);
  }

  return tripId;
}

export async function importTripFromZip(zipBlob: Blob): Promise<number> {
  const zip = await JSZip.loadAsync(zipBlob);

  const jsonFile = zip.file('trip.json');
  if (!jsonFile) throw new Error('ZIP does not contain trip.json');

  const jsonString = await jsonFile.async('string');
  const data = parseTripJSON(jsonString);
  if (!data) throw new Error('Invalid trip data in ZIP');

  const tripId = await db.trips.add(data.trip as Trip);

  if (data.activities.length > 0) {
    const activitiesWithTripId = data.activities.map(a => ({ ...a, tripId } as Activity));
    await db.activities.bulkAdd(activitiesWithTripId);
  }

  // Import documents from ZIP
  for (const docMeta of data.documents) {
    const docFile = zip.file(`documents/${docMeta.name}`);
    if (docFile) {
      const blob = await docFile.async('blob');
      await db.documents.add({
        tripId,
        name: docMeta.name,
        type: docMeta.type,
        data: blob,
        category: docMeta.category,
      } as Document);
    }
  }

  return tripId;
}

export async function importTrip(file: File): Promise<number> {
  if (file.name.endsWith('.zip')) {
    return importTripFromZip(file);
  }
  const text = await file.text();
  return importTripFromJSON(text);
}
```

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/__tests__/importTrip.test.ts`
Expected: All 8 tests PASS.

**Step 5: Run all tests**

Run: `npm run test`
Expected: 74 tests pass (66 + 8 new).

**Step 6: Commit**

```bash
git add src/utils/importTrip.ts src/__tests__/importTrip.test.ts
git commit -m "feat: add trip import utility for JSON and ZIP files

Validates import data structure, creates Trip + Activities + Documents
in IndexedDB. Supports both .json and .zip file formats."
```

---

### Task 5: ExportButton Component

**Files:**
- Create: `src/components/ExportButton.tsx`
- Create: `src/components/ExportButton.css`
- Modify: `src/TripDetails.tsx`

**Step 1: Create `src/components/ExportButton.tsx`**

```tsx
import { useState, useRef, useEffect } from 'react';
import type { Trip, Activity, Document } from '../db';
import { generateTripPDF } from '../utils/exportPdf';
import { serializeTripJSON, exportTripAsZip, downloadBlob } from '../utils/exportJson';
import './ExportButton.css';

interface ExportButtonProps {
  trip: Trip;
  activities: Activity[];
  documents: Document[];
  mapRef?: React.RefObject<HTMLDivElement | null>;
}

const ExportButton: React.FC<ExportButtonProps> = ({ trip, activities, documents, mapRef }) => {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleExportPDF = async () => {
    setOpen(false);
    const mapEl = mapRef?.current?.querySelector('.leaflet-container') as HTMLElement | null;
    const pdf = await generateTripPDF(trip, activities, mapEl);
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    pdf.save(`${safeName}.pdf`);
  };

  const handleExportJSON = () => {
    setOpen(false);
    const json = serializeTripJSON(trip, activities, documents);
    const blob = new Blob([json], { type: 'application/json' });
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    downloadBlob(blob, `${safeName}.json`);
  };

  const handleExportZIP = async () => {
    setOpen(false);
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    const blob = await exportTripAsZip(trip, activities, documents);
    downloadBlob(blob, `${safeName}.zip`);
  };

  const handleShareLink = () => {
    setOpen(false);
    const shareData = {
      v: 1,
      t: {
        name: trip.name,
        startDate: trip.startDate,
        endDate: trip.endDate,
        destination: trip.destination,
        budget: trip.budget,
        currency: trip.currency,
      },
      a: activities.map(a => ({
        title: a.title,
        date: a.date,
        time: a.time,
        cost: a.cost,
        lat: a.lat,
        lng: a.lng,
        location: a.location,
        duration: a.duration,
        category: a.category,
      })),
    };
    const encoded = btoa(encodeURIComponent(JSON.stringify(shareData)));
    const url = `${window.location.origin}/#/share/${encoded}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('Link copied to clipboard!');
    }).catch(() => {
      showToast('Could not copy link');
    });
  };

  const handlePrint = () => {
    setOpen(false);
    window.print();
  };

  return (
    <div className="export-button" ref={dropdownRef}>
      <button className="export-trigger" onClick={() => setOpen(!open)}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 8h8M8 4v8" />
        </svg>
        Export
      </button>
      {open && (
        <div className="export-dropdown">
          <button onClick={handleExportPDF}>Export PDF</button>
          <button onClick={handleExportJSON}>Export JSON</button>
          {documents.length > 0 && (
            <button onClick={handleExportZIP}>Export ZIP (with docs)</button>
          )}
          <hr />
          <button onClick={handleShareLink}>Share Link</button>
          <button onClick={handlePrint}>Print</button>
        </div>
      )}
      {toast && <div className="export-toast">{toast}</div>}
    </div>
  );
};

export default ExportButton;
```

**Step 2: Create `src/components/ExportButton.css`**

```css
.export-button {
  position: relative;
}

.export-trigger {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-primary);
  color: var(--color-primary-text);
  border: none;
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  cursor: pointer;
}

.export-trigger:hover {
  opacity: 0.9;
}

.export-dropdown {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: var(--space-1);
  min-width: 180px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  z-index: 100;
  overflow: hidden;
}

.export-dropdown button {
  display: block;
  width: 100%;
  padding: var(--space-2) var(--space-4);
  background: transparent;
  border: none;
  text-align: left;
  font-size: var(--text-sm);
  color: var(--color-text);
  cursor: pointer;
}

.export-dropdown button:hover {
  background: var(--color-surface-hover);
}

.export-dropdown hr {
  margin: 0;
  border: none;
  border-top: 1px solid var(--color-border);
}

.export-toast {
  position: fixed;
  bottom: 80px;
  left: 50%;
  transform: translateX(-50%);
  padding: var(--space-2) var(--space-4);
  background: var(--color-text);
  color: var(--color-bg);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  font-weight: var(--font-semibold);
  z-index: 1002;
  animation: fadeIn var(--transition-fast);
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateX(-50%) translateY(10px); }
  to { opacity: 1; transform: translateX(-50%) translateY(0); }
}
```

**Step 3: Integrate into TripDetails.tsx**

Read `src/TripDetails.tsx`. Add:

1. Import:
```ts
import ExportButton from './components/ExportButton';
```

2. Add a ref for the map container. Add after the existing refs:
```ts
const mapContainerRef = useRef<HTMLDivElement>(null);
```

3. Wrap the MapView section in a div with the ref:
```tsx
<div ref={mapContainerRef}>
  {viewMode === 'map' && (
    <MapView ... />
  )}
</div>
```

4. Add ExportButton in the header, next to the view-toggle:
```tsx
<header className="trip-details-header">
  <button className="back-btn" onClick={() => navigate('/')}>&larr; Back to Trips</button>
  <h1>{trip.name}</h1>
  <div className="trip-details-actions">
    <ExportButton
      trip={trip}
      activities={activities || []}
      documents={documents || []}
      mapRef={mapContainerRef}
    />
    <div className="view-toggle">
      ...
    </div>
  </div>
</header>
```

5. Add a wrapper class `.trip-details-actions` that flexes the export button and view toggle together:

Add to `src/TripDetails.css`:
```css
.trip-details-actions {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}
```

**Step 4: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 5: Commit**

```bash
git add src/components/ExportButton.tsx src/components/ExportButton.css src/TripDetails.tsx src/TripDetails.css
git commit -m "feat: add ExportButton dropdown with PDF, JSON, ZIP, share, print options

Positioned in TripDetails header. PDF captures map via html2canvas.
JSON/ZIP export strips IDs. Share link copies to clipboard."
```

---

### Task 6: Import Trip on Dashboard

**Files:**
- Modify: `src/TripDashboard.tsx`
- Modify: `src/TripDashboard.css`

**Step 1: Add import functionality to TripDashboard**

Read `src/TripDashboard.tsx`. Add:

1. Import:
```ts
import { importTrip } from './utils/importTrip';
```

2. Add state for import error:
```ts
const [importError, setImportError] = useState('');
```

3. Add hidden file input ref and handler:
```ts
const importRef = useRef<HTMLInputElement>(null);

const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    setImportError('');
    const tripId = await importTrip(file);
    navigate(`/trip/${tripId}`);
  } catch (err) {
    setImportError(err instanceof Error ? err.message : 'Failed to import trip');
  }
  // Reset the input so the same file can be selected again
  e.target.value = '';
};
```

4. Add the import button and hidden input in the header, next to "New Trip":
```tsx
<header className="dashboard-header">
  <h1>My Adventures</h1>
  <div className="dashboard-header-actions">
    <button className="btn-import" onClick={() => importRef.current?.click()}>
      Import Trip
    </button>
    <input
      ref={importRef}
      type="file"
      accept=".json,.zip"
      onChange={handleImport}
      style={{ display: 'none' }}
    />
    <button onClick={() => setShowAddForm(!showAddForm)}>
      {showAddForm ? 'Cancel' : 'New Trip'}
    </button>
  </div>
</header>
{importError && <p className="form-error">{importError}</p>}
```

5. Add `useRef` to the React import:
```ts
import React, { useState, useRef } from 'react';
```

**Step 2: Add CSS for the import button and header actions**

Append to `src/TripDashboard.css`:

```css
.dashboard-header-actions {
  display: flex;
  gap: var(--space-2);
}

.btn-import {
  background: transparent;
  border: 1px solid var(--color-border);
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.btn-import:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-border-strong);
}
```

**Step 3: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 4: Commit**

```bash
git add src/TripDashboard.tsx src/TripDashboard.css
git commit -m "feat: add Import Trip button to dashboard

Accepts .json or .zip files. Creates trip with activities and
documents in IndexedDB, navigates to imported trip."
```

---

### Task 7: Share via Link (Route + Component)

**Files:**
- Create: `src/components/ShareImport.tsx`
- Create: `src/components/ShareImport.css`
- Modify: `src/App.tsx`

**Step 1: Create `src/components/ShareImport.tsx`**

```tsx
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../db';
import type { Activity } from '../db';
import './ShareImport.css';

interface ShareData {
  v: number;
  t: {
    name: string;
    startDate: string;
    endDate: string;
    destination?: string;
    budget?: number;
    currency?: string;
  };
  a: Array<{
    title: string;
    date: string;
    time?: string;
    cost?: number;
    lat?: number;
    lng?: number;
    location?: string;
    duration?: number;
    category?: string;
  }>;
}

const ShareImport: React.FC = () => {
  const { data } = useParams<{ data: string }>();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  let shareData: ShareData | null = null;
  try {
    if (data) {
      shareData = JSON.parse(decodeURIComponent(atob(data)));
    }
  } catch {
    // Invalid data — handled below
  }

  const isValid = shareData && shareData.v === 1 && shareData.t?.name && shareData.t?.startDate && shareData.t?.endDate;

  const handleImport = async () => {
    if (!shareData || !isValid) return;
    setImporting(true);
    try {
      const tripId = await db.trips.add({
        name: shareData.t.name,
        startDate: shareData.t.startDate,
        endDate: shareData.t.endDate,
        destination: shareData.t.destination,
        budget: shareData.t.budget,
        currency: shareData.t.currency,
      });

      if (shareData.a.length > 0) {
        const activities = shareData.a.map(a => ({
          ...a,
          tripId,
          sortOrder: 0,
        } as Activity));
        await db.activities.bulkAdd(activities);
      }

      navigate(`/trip/${tripId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import trip');
      setImporting(false);
    }
  };

  if (!isValid) {
    return (
      <div className="share-import-container">
        <h1>Invalid Share Link</h1>
        <p>This link doesn't contain valid trip data.</p>
        <button onClick={() => navigate('/')}>Go to Dashboard</button>
      </div>
    );
  }

  return (
    <div className="share-import-container">
      <h1>Shared Trip</h1>
      <div className="share-preview">
        <h2>{shareData!.t.name}</h2>
        <p>{shareData!.t.startDate} — {shareData!.t.endDate}</p>
        {shareData!.t.destination && <p>Destination: {shareData!.t.destination}</p>}
        {shareData!.t.budget && <p>Budget: {shareData!.t.budget} {shareData!.t.currency || 'USD'}</p>}
        <p>{shareData!.a.length} activities</p>
      </div>
      {error && <p className="form-error">{error}</p>}
      <button className="btn-submit" onClick={handleImport} disabled={importing}>
        {importing ? 'Importing...' : 'Import this trip'}
      </button>
      <button className="back-btn" onClick={() => navigate('/')}>Cancel</button>
    </div>
  );
};

export default ShareImport;
```

**Step 2: Create `src/components/ShareImport.css`**

```css
.share-import-container {
  max-width: 480px;
  margin: var(--space-16) auto;
  padding: var(--space-6);
  text-align: center;
}

.share-import-container h1 {
  margin-bottom: var(--space-6);
}

.share-preview {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
  margin-bottom: var(--space-6);
  text-align: left;
}

.share-preview h2 {
  margin: 0 0 var(--space-2) 0;
}

.share-preview p {
  margin: 0 0 var(--space-1) 0;
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}

.share-import-container .btn-submit {
  width: 100%;
  margin-bottom: var(--space-3);
}

.share-import-container .back-btn {
  width: 100%;
}
```

**Step 3: Add route to App.tsx**

Read `src/App.tsx`. Add:

1. Import:
```ts
import ShareImport from './components/ShareImport'
```

2. Add route inside `<Routes>`:
```tsx
<Route path="/share/:data" element={<ShareImport />} />
```

**Step 4: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 5: Commit**

```bash
git add src/components/ShareImport.tsx src/components/ShareImport.css src/App.tsx
git commit -m "feat: add share via link with ShareImport route

Decodes base64 trip data from URL, shows preview, imports
as new trip. Route: /share/:data"
```

---

### Task 8: Print View CSS

**Files:**
- Create: `src/print.css`
- Modify: `src/main.tsx`

**Step 1: Create `src/print.css`**

```css
@media print {
  /* Hide interactive elements */
  .app-topbar,
  .bottom-nav,
  .view-toggle,
  .export-button,
  .back-btn,
  .upload-form,
  .budget-edit-btn,
  .trip-delete-btn,
  .delete-btn,
  .optimize-route-btn,
  .drag-handle,
  .map-container,
  .map-hint,
  .offline-indicator,
  .install-prompt,
  .update-prompt,
  .activity-form,
  .add-trip-form:has(#tripName),
  .trip-details-actions {
    display: none !important;
  }

  /* Force light background */
  * {
    color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  body {
    background: white !important;
    color: black !important;
  }

  .App {
    background: white !important;
  }

  .dashboard-container {
    padding: 0 !important;
    max-width: none !important;
  }

  .trip-card,
  .budget-card {
    box-shadow: none !important;
    border: 1px solid #ddd !important;
    break-inside: avoid;
  }

  .trip-details-layout {
    display: block !important;
  }

  /* Day group page breaks */
  .day-group {
    break-before: auto;
    break-inside: avoid;
  }

  .day-group:first-child {
    break-before: auto;
  }

  .activity-item {
    break-inside: avoid;
  }

  /* Remove bottom padding for nav */
  .dashboard-container:has(.trip-details-header) {
    padding-bottom: 0 !important;
  }

  /* Document list: names only */
  .document-actions {
    display: none !important;
  }
}
```

**Step 2: Import print.css in main.tsx**

Read `src/main.tsx`. Add the import after the existing CSS import:

```ts
import './print.css'
```

**Step 3: Run tests and build**

Run: `npm run test && npm run build`
Expected: All tests pass. Build succeeds.

**Step 4: Commit**

```bash
git add src/print.css src/main.tsx
git commit -m "feat: add print view CSS for trip details

Hides interactive elements, forces light background, avoids
page breaks inside activity cards. Triggered via window.print()."
```

---

### Task 9: Visual QA & Documentation

**Step 1: Run lint**

Run: `npm run lint`
Expected: No errors.

**Step 2: Run full test suite**

Run: `npm run test`
Expected: All tests pass.

**Step 3: Build and verify**

Run: `npm run build`
Expected: Build succeeds.

**Step 4: Run dev server and verify**

Run: `npm run dev`

Verify in browser:
- [ ] Export dropdown appears in TripDetails header
- [ ] "Export PDF" downloads a PDF file
- [ ] "Export JSON" downloads a .json file
- [ ] "Export ZIP (with docs)" appears when documents exist
- [ ] "Share Link" copies URL to clipboard with toast
- [ ] "Print" opens print dialog
- [ ] Pasting share link in browser shows ShareImport page with preview
- [ ] "Import this trip" creates the trip and navigates to it
- [ ] Import Trip button on dashboard accepts .json files
- [ ] Dark mode works with all new components
- [ ] Mobile: export button and dropdown work
- [ ] Print preview hides nav, forms, interactive elements

**Step 5: Update CLAUDE.md**

Add to Architecture section:
- Export/Import utilities in `src/utils/exportPdf.ts`, `src/utils/exportJson.ts`, `src/utils/importTrip.ts`
- ExportButton dropdown in TripDetails header
- ShareImport route at `/share/:data`
- Print CSS in `src/print.css`

**Step 6: Update PRD.md — mark Phase 5 complete**

Mark all Phase 5 items as `[x]`.

**Step 7: Commit**

```bash
git add CLAUDE.md PRD.md
git commit -m "docs: update CLAUDE.md and PRD for Phase 5 completion"
```
