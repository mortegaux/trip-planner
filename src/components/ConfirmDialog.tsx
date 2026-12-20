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

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      // The native <dialog> fires `close` asynchronously; keep the flag set
      // until that event arrives so it isn't mistaken for a user cancel.
      closingRef.current = true;
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    if (closingRef.current) {
      closingRef.current = false;
      return;
    }
    onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      onClose={handleClose}
    >
      <h3 id="confirm-dialog-title">{title}</h3>
      <p id="confirm-dialog-message">{message}</p>
      <div className="confirm-actions">
        <button type="button" ref={cancelRef} className="cancel-btn" onClick={() => dialogRef.current?.close()}>Cancel</button>
        <button type="button" className={danger ? 'danger-btn' : ''} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
};

export default ConfirmDialog;
