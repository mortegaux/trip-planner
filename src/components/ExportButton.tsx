import { useState, useRef, useEffect, useCallback } from 'react';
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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleExportPDF = async () => {
    closeMenu();
    const mapEl = mapRef?.current?.querySelector('.leaflet-container') as HTMLElement | null;
    const pdf = await generateTripPDF(trip, activities, mapEl);
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    pdf.save(`${safeName}.pdf`);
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
    const safeName = trip.name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
    const blob = await exportTripAsZip(trip, activities, documents);
    downloadBlob(blob, `${safeName}.zip`);
  };

  const handleShareLink = () => {
    closeMenu();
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
    const url = `${window.location.origin}/share/${encoded}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('Link copied to clipboard!');
    }).catch(() => {
      showToast('Could not copy link');
    });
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
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportPDF}>Export PDF</button>
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportJSON}>Export JSON</button>
          {documents.length > 0 && (
            <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleExportZIP}>Export ZIP (with docs)</button>
          )}
          <hr />
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handleShareLink}>Share Link</button>
          <button role="menuitem" ref={setMenuItemRef(itemIndex++)} onClick={handlePrint}>Print</button>
        </div>
      )}
      {toast && <div className="export-toast" role="status" aria-live="polite">{toast}</div>}
    </div>
  );
};

export default ExportButton;
