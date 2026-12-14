/**
 * JoinTripDialog: redeem an invite code (shared-trips V1).
 *
 * The invitee must be signed in and have a sync server configured; on success
 * the caller triggers a sync (the server delivers the whole trip via the
 * fresh-membership bypass) and navigates to it.
 */
import { useEffect, useRef, useState } from 'react';
import { joinTrip } from '../utils/sharesClient';
import { isCloudEnabled } from '../utils/cloudConfig';
import './JoinTripDialog.css';

interface JoinTripDialogProps {
  open: boolean;
  onClose: () => void;
  /** Deep-link prefill (?join=CODE). */
  initialCode?: string;
  onJoined: (tripId: string) => void;
}

const JoinTripDialog: React.FC<JoinTripDialogProps> = ({ open, onClose, initialCode, onJoined }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(initialCode ? initialCode.toUpperCase() : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const cloudEnabled = isCloudEnabled();

  // Only toggles the native dialog; form state resets on the close event.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    setCode('');
    setError('');
    setBusy(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Enter an invite code.');
      return;
    }
    setBusy(true);
    setError('');
    const res = await joinTrip(trimmed);
    if (!res.ok) {
      setBusy(false);
      setError(res.message);
      return;
    }
    setBusy(false);
    onJoined(res.data.tripId);
  };

  return (
    <dialog
      ref={dialogRef}
      className="join-trip-dialog"
      aria-labelledby="join-trip-dialog-title"
      onClose={handleClose}
    >
      <h3 id="join-trip-dialog-title">Join a trip</h3>

      {!cloudEnabled ? (
        <>
          <p className="join-note" role="status">
            Joining shared trips needs a sync server. Add one in Settings first.
          </p>
          {/* WCAG T4 finding: without a server there were no focusable
              elements at all, so native focus landed on the <dialog> itself
              and mouse-only users could not dismiss the dialog (Esc only).
              A real Close button gives focus a visible target and a
              mouse-recoverable exit. onClick={onClose} (not dialog.close())
              so dismissal does not depend on the native close event. */}
          <div className="join-actions">
            <button type="button" className="join-close" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <p className="join-note">
            Enter the invite code the trip owner shared with you.
          </p>
          <div className="form-group">
            <label htmlFor="join-code">Invite code</label>
            <input
              ref={inputRef}
              id="join-code"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="ABCD-EFGHJK"
              value={code}
              disabled={busy}
              onChange={(e) => setCode(e.target.value)}
              aria-describedby={error ? 'join-code-error' : undefined}
            />
          </div>
          {error && (
            <p className="join-error" id="join-code-error" role="alert">
              {error}
            </p>
          )}
          <div className="join-actions">
            <button type="button" className="join-cancel" onClick={() => dialogRef.current?.close()} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="join-submit" disabled={busy}>
              {busy ? 'Joining...' : 'Join trip'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
};

export default JoinTripDialog;