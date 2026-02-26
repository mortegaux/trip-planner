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
    const url = `${window.location.origin}/share/${encoded}`;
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
