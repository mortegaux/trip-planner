import type jsPDF from 'jspdf';
import type { Trip, Activity } from '../db';
import { formatCurrency, convertCurrency } from './currency';

export async function generateTripPDF(
  trip: Trip,
  activities: Activity[],
  mapElement?: HTMLElement | null,
): Promise<jsPDF> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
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
    const hasDual = !!homeCurr && curr !== homeCurr && Number.isFinite(rate) && (rate as number) > 0;

    const formatAmt = (amount: number) => {
      if (hasDual) {
        const homeAmt = convertCurrency(amount, 1 / rate!);
        return `${formatCurrency(amount, curr)} (${formatCurrency(homeAmt, homeCurr!)})`;
      }
      return formatCurrency(amount, curr);
    };

    autoTable(doc, {
      startY: y,
      head: [['Budget', 'Spent', 'Remaining']],
      body: [[
        formatAmt(trip.budget),
        formatAmt(totalSpent),
        remaining < 0 ? `${formatAmt(remaining)} (Over budget)` : formatAmt(remaining),
      ]],
      theme: 'grid',
      headStyles: { fillColor: [59, 130, 246] },
      margin: { left: margin, right: margin },
    });
    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20;
  }

  // --- Map Snapshot ---
  if (mapElement) {
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(mapElement, { useCORS: true, scale: 1 });
      // Empty canvas — skip ONLY the map snapshot (never the itinerary!)
      // instead of dividing by zero.
      if (canvas.width > 0 && canvas.height > 0) {
        const imgData = canvas.toDataURL('image/jpeg', 0.7);
        const imgWidth = pageWidth - margin * 2;
        const imgHeight = (canvas.height / canvas.width) * imgWidth;

        if (y + imgHeight > doc.internal.pageSize.getHeight() - 20) {
          doc.addPage();
          y = 20;
        }
        doc.addImage(imgData, 'JPEG', margin, y, imgWidth, imgHeight);
        y += imgHeight + 10;
      }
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
    y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20;
  }

  return doc;
}
