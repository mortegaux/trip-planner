import { useEffect, useRef } from 'react';
import './ConfirmDialog.css';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ open, title, message, confirmLabel = 'Confirm', danger = false, onConfirm, onCancel }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  // Latest onCancel without re-binding the native listener (see below).
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
  onCancelRef.current = onCancel;
  // Write in an effect: react-hooks v7 forbids ref writes during render.
});

  // Sync the native `close`/`cancel` events directly. React's synthetic onClose
  // is not reliable for them (Esc-closed dialogs left the parent state stale,
  // and the dialog could never reopen), so we listen on the element itself.
  // Mount-only: the <dialog> node lives for the component's whole lifetime,
  // and a mount-scoped listener can't miss an asynchronously queued event.
  // `cancel` fires on Esc, `close` on programmatic close; hooking both covers
  // environments that fire one without the other.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      if (closingRef.current) {
        closingRef.current = false;
        return;
      }
      onCancelRef.current();
    };
    dialog.addEventListener('cancel', handleClose);
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('cancel', handleClose);
      dialog.removeEventListener('close', handleClose);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      // Fresh cycle: a close event from a previous cycle may never have
      // arrived (not all environments fire it), so never carry a stale flag.
      closingRef.current = false;
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      // The native <dialog> fires `close` asynchronously; keep the flag set
      // until that event arrives so it isn't mistaken for a user cancel.
      closingRef.current = true;
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
    >
      <h3 id="confirm-dialog-title">{title}</h3>
      <p id="confirm-dialog-message">{message}</p>
      <div className="confirm-actions">
        {/* State-driven close: call onCancel directly so the parent stays the
            single source of truth even in environments where the native close
            event never fires. The effect below then closes the dialog. */}
        <button type="button" ref={cancelRef} className="cancel-btn" onClick={onCancel}>Cancel</button>
        <button type="button" className={danger ? 'danger-btn' : ''} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
};

export default ConfirmDialog;
