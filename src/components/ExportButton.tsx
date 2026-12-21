import { useState, useRef, useEffect, useCallback } from 'react';
import type { Trip, Activity, Document } from '../db';
import { useToast } from '../context/ToastContext';
import { generateTripPDF } from '../utils/exportPdf';
import { serializeTripJSON, exportTripAsZip, downloadBlob } from '../utils/exportJson';
import { downloadTripICS } from '../utils/exportIcs';
import { copyToClipboard, formatItineraryText } from '../utils/shareFormat';
import './ExportButton.css';

interface ExportButtonProps {
  trip: Trip;
  activities: Activity[];
  documents: Document[];
  mapRef?: React.RefObject<HTMLDivElement | null>;
  onOpenShare?: () => void;
}

const ExportButton: React.FC<ExportButtonProps> = ({ trip, activities, documents, mapRef, onOpenShare }) => {
  const [open, setOpen] = useState(false);
  const { showToast } = useToast();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuItemsRef = useRef<HTMLButtonElement[]>([]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (open && menuItemsRef.current.length > 0) {
      menuItemsRef.current[0]?.focus();
    }
  }, [open]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = menuItemsRef.current.filter(Boolean);
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        const next = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
        items[next]?.focus();
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        const prev = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
        items[prev]?.focus();
        break;
      }
      case 'Escape':
        e.preventDefault();
        closeMenu();
        break;
      case 'Tab':
        closeMenu();
        break;
    }
  };

  const handleExportPDF = async () => {
    closeMenu();
    try {
      const mapEl = mapRef?.current?.querySelector('.leaflet-container') as HTMLElement | null;
      const pdf = await generateTripPDF(trip, activities, mapEl);
      const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
      pdf.save(`${safeName}.pdf`);
    } catch {
      showToast('Export failed');
    }
  };

  const handleExportICS = () => {
    closeMenu();
    downloadTripICS(trip, activities);
    showToast('Calendar file downloaded');
  };

  const handleCopyText = async () => {
    closeMenu();
    const ok = await copyToClipboard(formatItineraryText(trip, activities));
    showToast(ok ? 'Itinerary copied to clipboard!' : 'Could not copy itinerary');
  };

  const handleExportJSON = () => {
    closeMenu();
    const json = serializeTripJSON(trip, activities, documents);
    const blob = new Blob([json], { type: 'application/json' });
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    downloadBlob(blob, `${safeName}.json`);
  };

  const handleExportZIP = async () => {
    closeMenu();
    try {
      const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
      const blob = await exportTripAsZip(trip, activities, documents);
      downloadBlob(blob, `${safeName}.zip`);
    } catch {
      showToast('Export failed');
    }
  };

  const handlePrint = () => {
    closeMenu();
    window.print();
  };

  const setMenuItemRef = (index: number) => (el: HTMLButtonElement | null) => {
    if (el) menuItemsRef.current[index] = el;
  };

  let itemIndex = 0;

  return (
    <div className="export-button" ref={dropdownRef}>
      <button
        type="button"
        ref={triggerRef}
        className="export-trigger"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        Export
      </button>
      {open && (
        <div className="export-dropdown" role="menu" aria-label="Export options" onKeyDown={handleMenuKeyDown}>
          <button type="button" role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportPDF}>Export PDF</button>
          <button type="button" role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportICS}>Export Calendar (.ics)</button>
          <button type="button" role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleCopyText}>Copy Itinerary Text</button>
          <hr />
          <button type="button" role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportJSON}>Export JSON</button>
          {documents.length > 0 && (
            <button type="button" role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportZIP}>Export ZIP (with docs)</button>
          )}
          <hr />
          {onOpenShare && (
            <button
              type="button"
              role="menuitem"
              ref={setMenuItemRef(itemIndex++)}
              onClick={() => { closeMenu(); onOpenShare(); }}
            >
              Share Trip…
            </button>
          )}
          <button type="button" role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handlePrint}>Print</button>
        </div>
      )}
    </div>
  );
};

export default ExportButton;