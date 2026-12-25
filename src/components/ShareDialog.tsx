/**
 * ShareDialog: privacy-first trip sharing hub (zero-account).
 *
 * Three sharing paths:
 *  1. Safe external link — read-only, allowlisted snapshot published via
 *     /api/public; no account needed for viewers. Notes, budgets, costs,
 *     exact coordinates, and documents are never included.
 *  2. Standard web-app sharing — native share sheet, clipboard text,
 *     email, and calendar (.ics) export.
 *  3. Portable editable copy — self-contained URL another Trip Planner
 *     user can import (costs only when explicitly opted in).
 *
 * Native <dialog> pattern, token-only CSS, ESLint react-hooks v7 clean.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Share2,
  Link2,
  Copy,
  Check,
  QrCode,
  ExternalLink,
  Trash2,
  ShieldCheck,
  Mail,
  CalendarPlus,
  ClipboardCopy,
  X,
} from 'lucide-react';
import type { Trip, Activity } from '../db';
import { useToast } from '../context/ToastContext';
import {
  publishPublicTrip,
  revokePublicTrip,
  getSavedPublicLinks,
  savePublicLink,
  removeSavedPublicLink,
  type SavedPublicLink,
} from '../utils/publicClient';
import {
  copyToClipboard,
  formatItineraryText,
  buildMailtoUrl,
  buildPortableShareUrl,
} from '../utils/shareFormat';
import { downloadTripICS } from '../utils/exportIcs';
import { buildQrSvgData } from '../utils/qrCode';
import './ShareDialog.css';

interface ShareDialogProps {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  activities: Activity[];
}

type ExpiryOption = '7' | '30' | '90' | 'never';

const PORTABLE_QR_TOKEN = '__portable__';

function isExpired(link: SavedPublicLink): boolean {
  return link.expiresAt != null && new Date().getTime() > link.expiresAt;
}

function formatExpiryDate(expiresAt: number): string {
  try {
    return new Date(expiresAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return new Date(expiresAt).toISOString().slice(0, 10);
  }
}

/** Inline QR panel: white quiet-zone frame + black modules in every theme. */
function QrPanel({
  url,
  ariaLabel,
  caption,
}: {
  url: string;
  ariaLabel: string;
  caption: string;
}) {
  const qr = buildQrSvgData(url);
  if (!qr) return null;
  return (
    <div className="share-qr-panel">
      <div className="share-qr-frame">
        <svg
          viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
          className="share-qr-svg"
          role="img"
          aria-label={ariaLabel}
        >
          <path d={qr.path} fill="currentColor" />
        </svg>
      </div>
      <p className="share-qr-caption">{caption}</p>
    </div>
  );
}

const ShareDialog: React.FC<ShareDialogProps> = ({ open, onClose, trip, activities }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { showToast } = useToast();
  // Latest onClose without re-binding the native listener (see below).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
  onCloseRef.current = onClose;
  // Write in an effect: react-hooks v7 forbids ref writes during render.
});

  const [savedLinks, setSavedLinks] = useState<SavedPublicLink[]>(
    () => getSavedPublicLinks(trip.id),
  );
  const [expiryOption, setExpiryOption] = useState<ExpiryOption>('30');
  const [busy, setBusy] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [includeCosts, setIncludeCosts] = useState(false);
  const [portableNote, setPortableNote] = useState('');

  // Sync the native `close`/`cancel` events directly (Esc, close icon). Hook
  // both: `cancel` fires on Esc, `close` on programmatic close, and some
  // environments fire one without the other. React's synthetic onClose is not
  // reliable for them, which would leave `open` stale and make the dialog
  // impossible to reopen. Mount-only: the <dialog> node lives for the
  // component's whole lifetime.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onCloseRef.current();
    dialog.addEventListener('cancel', handleClose);
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('cancel', handleClose);
      dialog.removeEventListener('close', handleClose);
    };
  }, []);

  // Open/close the native dialog. Refresh the saved-link registry when the
  // dialog opens; queueMicrotask keeps setState out of the effect body
  // (react-hooks v7: no synchronous setState in useEffect).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      queueMicrotask(() => {
        setSavedLinks(getSavedPublicLinks(trip.id));
        setPublishError('');
        setPortableNote('');
        setQrToken(null);
      });
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, trip.id]);

  const activeLinks = useMemo(
    () =>
      [...savedLinks]
        .sort((a, b) => b.createdAt - a.createdAt)
        .filter(link => !isExpired(link)),
    [savedLinks],
  );

  const primaryActiveUrl = useMemo(() => {
    const first = activeLinks[0];
    if (!first) return null;
    return `${window.location.origin}${first.path}`;
  }, [activeLinks]);

  const mailtoHref = useMemo(
    () => buildMailtoUrl(trip, activities, primaryActiveUrl ?? undefined),
    [trip, activities, primaryActiveUrl],
  );

  const portable = useMemo(
    () => buildPortableShareUrl(trip, activities, { includeCosts }),
    [trip, activities, includeCosts],
  );

  const portableQr = useMemo(
    () => (qrToken === PORTABLE_QR_TOKEN ? buildQrSvgData(portable.url) : null),
    [qrToken, portable.url],
  );

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const sortedLinks = useMemo(
    () => [...savedLinks].sort((a, b) => b.createdAt - a.createdAt),
    [savedLinks],
  );

  // ---- Safe external link ----------------------------------------------

  async function handleCreateLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setPublishError('');
    try {
      const res = await publishPublicTrip({
        trip: {
          name: trip.name,
          destination: trip.destination,
          startDate: trip.startDate,
          endDate: trip.endDate,
        },
        activities: activities.map(a => ({
          title: a.title,
          date: a.date,
          time: a.time,
          location: a.location,
          category: a.category,
          duration: a.duration ?? null,
        })),
        expiresInDays: expiryOption === 'never' ? null : Number(expiryOption),
      });
      if (res.ok) {
        const updated = savePublicLink({ ...res.data, tripId: trip.id });
        setSavedLinks(updated);
        showToast('Safe link created!');
      } else {
        setPublishError(res.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(link: SavedPublicLink) {
    const res = await revokePublicTrip(link.token, link.manageToken);
    if (res.ok || res.status === 404) {
      setSavedLinks(removeSavedPublicLink(trip.id, link.token));
      setQrToken(current => (current === link.token ? null : current));
      showToast('Link revoked');
    } else {
      showToast(res.message);
    }
  }

  // ---- Copy helpers ------------------------------------------------------

  function flashCopied(key: string) {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey(current => (current === key ? null : current));
    }, 2000);
  }

  async function handleCopyText(text: string, key: string, toastMessage: string) {
    const ok = await copyToClipboard(text);
    if (ok) {
      flashCopied(key);
      showToast(toastMessage);
    } else {
      showToast('Could not copy — please copy manually.');
    }
  }

  // ---- Share methods -----------------------------------------------------

  async function handleNativeShare() {
    try {
      await navigator.share({
        title: trip.name,
        text: formatItineraryText(trip, activities),
        ...(primaryActiveUrl ? { url: primaryActiveUrl } : {}),
      });
    } catch (err) {
      // User dismissed the share sheet: ignore AbortError silently.
      if (err instanceof Error && err.name === 'AbortError') return;
    }
  }

  function handleCopyItinerary() {
    void handleCopyText(
      formatItineraryText(trip, activities, primaryActiveUrl ?? undefined),
      'itinerary',
      'Itinerary text copied!',
    );
  }

  function handleDownloadIcs() {
    downloadTripICS(trip, activities);
    showToast('Calendar file downloaded!');
  }

  // ---- Portable copy -----------------------------------------------------

  function handleCopyPortable() {
    if (portable.tooLarge) {
      setPortableNote('Trip is too large for a URL — use Export JSON or ZIP instead.');
      return;
    }
    void handleCopyText(portable.url, 'portable', 'Importable link copied!');
  }

  function handleTogglePortableQr() {
    if (qrToken === PORTABLE_QR_TOKEN) {
      setQrToken(null);
      return;
    }
    if (buildQrSvgData(portable.url) == null) {
      setPortableNote(
        'This trip has too many details for a QR code — copy the link or use a Safe External Link above.',
      );
      setQrToken(null);
      return;
    }
    setPortableNote('');
    setQrToken(PORTABLE_QR_TOKEN);
  }

  return (
    <dialog
      ref={dialogRef}
      className="share-dialog"
      aria-labelledby="share-dialog-title"
    >
      <div className="share-dialog-header">
        <h3 id="share-dialog-title">Share "{trip.name}"</h3>
        <button
          type="button"
          className="share-close-icon"
          onClick={() => onCloseRef.current()}
          aria-label="Close"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {/* ---- Section 1: Safe external link ---- */}
      <section aria-labelledby="share-safe-link-label">
        <h4 id="share-safe-link-label">Safe External Link</h4>
        <div className="share-privacy-banner">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>
            Read-only itinerary link — no account needed. Notes, budgets,
            costs, exact coordinates, and documents are never shared.
          </span>
        </div>
        <form className="share-create-form" onSubmit={handleCreateLink}>
          <div className="share-create-field">
            <label htmlFor="share-expiry">Link expiration</label>
            <select
              id="share-expiry"
              value={expiryOption}
              disabled={busy}
              onChange={(e) => setExpiryOption(e.target.value as ExpiryOption)}
            >
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="never">Never expires</option>
            </select>
          </div>
          <button type="submit" className="btn-share-primary" disabled={busy}>
            <Link2 size={15} aria-hidden="true" /> {busy ? 'Creating…' : 'Create safe link'}
          </button>
        </form>
        {publishError && (
          <p className="share-error" role="alert">
            {publishError}
          </p>
        )}
        {sortedLinks.length > 0 && (
          <ul className="share-link-list">
            {sortedLinks.map(link => {
              const fullUrl = `${window.location.origin}${link.path}`;
              const expired = isExpired(link);
              return (
                <li key={link.token} className="share-link-card">
                  <span className="share-link-url" title={fullUrl}>
                    {fullUrl}
                  </span>
                  <span className={`share-status-pill${expired ? ' share-status-pill--expired' : ''}`}>
                    {expired
                      ? 'Expired'
                      : link.expiresAt != null
                        ? `Expires ${formatExpiryDate(link.expiresAt)}`
                        : 'Active'}
                  </span>
                  <div className="share-link-actions">
                    <button
                      type="button"
                      className="share-chip-btn"
                      disabled={expired}
                      onClick={() =>
                        void handleCopyText(fullUrl, `link-${link.token}`, 'Safe link copied!')
                      }
                    >
                      {copiedKey === `link-${link.token}` ? (
                        <Check size={14} aria-hidden="true" />
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                      Copy link
                    </button>
                    <button
                      type="button"
                      className="share-chip-btn"
                      aria-expanded={qrToken === link.token}
                      onClick={() =>
                        setQrToken(current => (current === link.token ? null : link.token))
                      }
                    >
                      <QrCode size={14} aria-hidden="true" />
                      {qrToken === link.token ? 'Hide QR code' : 'QR code'}
                    </button>
                    {!expired && (
                      <a
                        href={link.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="share-chip-btn"
                      >
                        <ExternalLink size={14} aria-hidden="true" /> Open
                      </a>
                    )}
                    <button
                      type="button"
                      className="share-chip-btn share-chip-btn--danger"
                      onClick={() => void handleRevoke(link)}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Revoke
                    </button>
                  </div>
                  {qrToken === link.token && (
                    <QrPanel
                      url={fullUrl}
                      ariaLabel={`QR code for ${trip.name} safe share link`}
                      caption="Scan with a phone camera to open the read-only itinerary."
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ---- Section 2: Share via ---- */}
      <section aria-labelledby="share-methods-label">
        <h4 id="share-methods-label">Share Via</h4>
        <div className="share-method-grid">
          {canNativeShare && (
            <button
              type="button"
              className="share-method-card"
              onClick={() => void handleNativeShare()}
            >
              <Share2 size={18} aria-hidden="true" />
              <span className="share-method-text">
                <span className="share-method-title">Share…</span>
                <span className="share-method-sub">Messages, AirDrop &amp; apps</span>
              </span>
            </button>
          )}
          <button type="button" className="share-method-card" onClick={handleCopyItinerary}>
            {copiedKey === 'itinerary' ? (
              <Check size={18} aria-hidden="true" />
            ) : (
              <ClipboardCopy size={18} aria-hidden="true" />
            )}
            <span className="share-method-text">
              <span className="share-method-title">Copy Itinerary</span>
              <span className="share-method-sub">WhatsApp, Messages, Slack</span>
            </span>
          </button>
          <a href={mailtoHref} className="share-method-card">
            <Mail size={18} aria-hidden="true" />
            <span className="share-method-text">
              <span className="share-method-title">Email Itinerary</span>
              <span className="share-method-sub">Open in your mail app</span>
            </span>
          </a>
          <button type="button" className="share-method-card" onClick={handleDownloadIcs}>
            <CalendarPlus size={18} aria-hidden="true" />
            <span className="share-method-text">
              <span className="share-method-title">Calendar (.ics)</span>
              <span className="share-method-sub">Apple, Google &amp; Outlook</span>
            </span>
          </button>
        </div>
      </section>

      {/* ---- Section 3: Portable editable copy ---- */}
      <section aria-labelledby="share-portable-label">
        <h4 id="share-portable-label">Send an Editable Copy</h4>
        <p className="share-note">
          Create a self-contained link so another Trip Planner user can import
          their own editable copy. Works even offline.
        </p>
        <label className="share-checkbox">
          <input
            type="checkbox"
            checked={includeCosts}
            onChange={(e) => {
              setIncludeCosts(e.target.checked);
              setPortableNote('');
            }}
          />
          <span>Include budget &amp; activity costs</span>
        </label>
        <div className="share-portable-actions">
          <button type="button" className="share-secondary-btn" onClick={handleCopyPortable}>
            {copiedKey === 'portable' ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            Copy importable link
          </button>
          <button
            type="button"
            className="share-secondary-btn"
            aria-expanded={qrToken === PORTABLE_QR_TOKEN}
            onClick={handleTogglePortableQr}
          >
            <QrCode size={14} aria-hidden="true" />{' '}
            {qrToken === PORTABLE_QR_TOKEN ? 'Hide QR code' : 'Show QR code'}
          </button>
        </div>
        {portableNote && (
          <p className="share-hint" role="status">
            {portableNote}
          </p>
        )}
        {qrToken === PORTABLE_QR_TOKEN && portableQr && (
          <QrPanel
            url={portable.url}
            ariaLabel={`QR code to import ${trip.name}`}
            caption="Scan to import an editable copy of this trip."
          />
        )}
      </section>

      <div className="share-actions">
        <button
          type="button"
          className="share-close"
          onClick={() => onCloseRef.current()}
        >
          Done
        </button>
      </div>
    </dialog>
  );
};

export default ShareDialog;
