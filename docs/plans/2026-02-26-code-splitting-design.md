# Code-Splitting for Export/Import Libraries — Design

## Overview

Convert static imports of jsPDF, jspdf-autotable, and JSZip to dynamic `import()` calls. These libraries are only used on user actions (export button click, file import) and should not be in the main bundle.

## Current State

Main chunk: 1,091 KB (344 KB gzip). Heavy libraries statically imported:
- `jspdf` + `jspdf-autotable` in `exportPdf.ts` (~88 KB)
- `jszip` in `exportJson.ts` and `importTrip.ts` (~44 KB)
- `html2canvas` already dynamically imported (199 KB chunk, separate)

## Changes

### `src/utils/exportPdf.ts`

Remove top-level `import jsPDF` and `import autoTable`. Move both into `generateTripPDF()`:

```ts
export async function generateTripPDF(...): Promise<jsPDF> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  // ... rest unchanged
}
```

Keep `import type` for type annotations (zero runtime cost).

### `src/utils/exportJson.ts`

Remove top-level `import JSZip`. Move into `exportTripAsZip()`:

```ts
export async function exportTripAsZip(...): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  // ... rest unchanged
}
```

`buildExportData`, `serializeTripJSON`, and `downloadBlob` have no heavy deps — unchanged.

### `src/utils/importTrip.ts`

Remove top-level `import JSZip`. Move into `importTripFromZip()`:

```ts
export async function importTripFromZip(zipBlob: Blob): Promise<number> {
  const { default: JSZip } = await import('jszip');
  // ... rest unchanged
}
```

`validateImportData`, `parseTripJSON`, and `importTripFromJSON` have no heavy deps — unchanged.

## Success Criteria

- Main chunk drops below 1,000 KB
- All 74 tests pass
- Lint and build clean
- No user-visible behavior change
