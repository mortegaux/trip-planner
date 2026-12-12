/**
 * Settings dialog: app preferences. For now it hosts appearance (theme
 * selection); more settings land here as the product grows. Same native
 * dialog pattern as AccountDialog.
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
      onClose={onClose}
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