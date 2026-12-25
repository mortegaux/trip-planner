/**
 * Settings dialog: app preferences. For now it hosts appearance (theme
 * selection); more settings land here as the product grows. Same native
 * dialog pattern.
 */
import { useEffect, useRef } from 'react';
import ThemePicker from './ThemePicker';
import './SettingsDialog.css';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

const SettingsDialog: React.FC<SettingsDialogProps> = ({ open, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Latest onClose without re-binding the native listener (see below).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
  onCloseRef.current = onClose;
  // Write in an effect: react-hooks v7 forbids ref writes during render.
});

  // Sync the native `close`/`cancel` events directly (Esc fires `cancel`,
  // programmatic close fires `close`; hook both since some environments fire
  // one without the other). React's synthetic onClose is not reliable for
  // them, which would leave `open` stale and make the dialog impossible to
  // reopen.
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

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby="settings-dialog-title"
    >
      <h3 id="settings-dialog-title">Settings</h3>

      <section className="settings-section" aria-labelledby="settings-appearance-label">
        <p className="settings-label" id="settings-appearance-label">
          Appearance
        </p>
        <ThemePicker />
        <p className="settings-hint">
          Pick the look you want. Your choice is saved on this device.
        </p>
      </section>

      <div className="settings-actions">
        <button type="button" className="settings-close" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
};

export default SettingsDialog;