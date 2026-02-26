# Code-Splitting Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Move jsPDF, jspdf-autotable, and JSZip out of the main bundle via dynamic imports so they load only when needed.

**Architecture:** Convert 3 static imports to dynamic `import()` inside async functions. Keep `import type` for TypeScript annotations (zero runtime cost). No new files, no API changes.

**Tech Stack:** Vite (handles dynamic import splitting automatically), TypeScript

---

### Task 1: Dynamic import jsPDF + jspdf-autotable in exportPdf.ts

**Files:**
- Modify: `src/utils/exportPdf.ts`

**Step 1: Convert static imports to dynamic**

Replace lines 1-2 of `src/utils/exportPdf.ts`:

```ts
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
```

With:

```ts
import type jsPDF from 'jspdf';
```

Then add dynamic imports at the top of the `generateTripPDF` function body (after the opening brace on line 10, before `const doc`):

```ts
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
```

The rest of the function remains unchanged — `jsPDF` and `autoTable` are now local variables instead of module-level imports.

**Step 2: Run tests**

Run: `npx vitest run src/__tests__/exportPdf.test.ts`
Expected: All 4 tests PASS. (Tests call the async function which triggers the dynamic imports.)

**Step 3: Run all tests + lint + build**

Run: `npm run test && npm run lint && npm run build`
Expected: 74 tests pass. Lint clean. Build succeeds. Check that the build output now shows a separate jspdf chunk.

**Step 4: Commit**

```bash
git add src/utils/exportPdf.ts
git commit -m "perf: lazy-load jspdf and jspdf-autotable via dynamic import

Moves ~88KB out of the main bundle. Libraries load on first PDF export."
```

---

### Task 2: Dynamic import JSZip in exportJson.ts

**Files:**
- Modify: `src/utils/exportJson.ts`

**Step 1: Remove static JSZip import**

Replace line 2 of `src/utils/exportJson.ts`:

```ts
import JSZip from 'jszip';
```

With nothing (delete the line). The `import type` on line 1 stays.

Then add a dynamic import at the top of `exportTripAsZip` function body. Change:

```ts
export async function exportTripAsZip(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): Promise<Blob> {
  const zip = new JSZip();
```

To:

```ts
export async function exportTripAsZip(
  trip: Trip,
  activities: Activity[],
  documents: Document[],
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
```

**Step 2: Run tests**

Run: `npx vitest run src/__tests__/exportJson.test.ts`
Expected: All 5 tests PASS. (The `buildExportData` and `serializeTripJSON` tests don't touch JSZip.)

**Step 3: Run all tests + lint + build**

Run: `npm run test && npm run lint && npm run build`
Expected: 74 tests pass. Lint clean. Build succeeds.

**Step 4: Commit**

```bash
git add src/utils/exportJson.ts
git commit -m "perf: lazy-load jszip in exportJson via dynamic import

JSZip only loads when user exports a ZIP bundle with documents."
```

---

### Task 3: Dynamic import JSZip in importTrip.ts

**Files:**
- Modify: `src/utils/importTrip.ts`

**Step 1: Remove static JSZip import**

Replace line 1 of `src/utils/importTrip.ts`:

```ts
import JSZip from 'jszip';
```

With nothing (delete the line).

Then add a dynamic import at the top of `importTripFromZip` function body. Change:

```ts
export async function importTripFromZip(zipBlob: Blob): Promise<number> {
  const zip = await JSZip.loadAsync(zipBlob);
```

To:

```ts
export async function importTripFromZip(zipBlob: Blob): Promise<number> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(zipBlob);
```

**Step 2: Run tests**

Run: `npx vitest run src/__tests__/importTrip.test.ts`
Expected: All 8 tests PASS. (Tests only exercise `validateImportData` and `parseTripJSON` — neither uses JSZip.)

**Step 3: Run all tests + lint + build**

Run: `npm run test && npm run lint && npm run build`
Expected: 74 tests pass. Lint clean. Build succeeds.

**Step 4: Commit**

```bash
git add src/utils/importTrip.ts
git commit -m "perf: lazy-load jszip in importTrip via dynamic import

JSZip only loads when user imports a .zip file."
```

---

### Task 4: Verify bundle size improvement

**Step 1: Run production build and compare**

Run: `npm run build`

Check the output. Before:
```
dist/assets/index-*.js   1,091.55 kB │ gzip: 344.72 kB (MAIN CHUNK)
```

After: Main chunk should be significantly smaller. New separate chunks for jspdf and jszip should appear.

**Step 2: Verify no chunk size warning**

If the main chunk is still above 500 KB (likely — Leaflet + React + dnd-kit are large), that's expected. The goal was to get it below ~1,000 KB by removing ~130 KB of export/import libraries.

**Step 3: Run full verification**

Run: `npm run test && npm run lint && npm run build`
Expected: 74 tests pass. Lint clean. Build succeeds.

**Step 4: Commit docs update (if needed)**

If the improvement is notable, no doc changes needed — this is an internal optimization with no behavior change.
