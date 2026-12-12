import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../context/ThemeContext';
import SettingsDialog from '../components/SettingsDialog';

// HTMLDialogElement.showModal/close polyfilled globally in test-setup.ts

function renderSettings(open: boolean, onClose: () => void = () => {}) {
  return render(
    <ThemeProvider>
      <SettingsDialog open={open} onClose={onClose} />
    </ThemeProvider>
  );
}

const settingsDialog = () =>
  document.querySelector('dialog.settings-dialog') as HTMLDialogElement | null;

describe('SettingsDialog', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('stays closed until opened', () => {
    renderSettings(false);
    expect(settingsDialog()?.open).toBeFalsy();
  });

  it('opens with the theme picker inside', async () => {
    renderSettings(true);
    await waitFor(() => expect(settingsDialog()?.open).toBe(true));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /theme/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /horizon/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /field notes/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /signal/i })).toBeInTheDocument();
  });

  it('switches theme from inside the dialog', async () => {
    const user = userEvent.setup();
    renderSettings(true);
    await waitFor(() => expect(settingsDialog()?.open).toBe(true));
    await user.click(screen.getByRole('button', { name: /signal/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('signal');
    expect(window.localStorage.getItem('tp-theme')).toBe('signal');
  });

  it('calls onClose from the close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderSettings(true, onClose);
    await waitFor(() => expect(settingsDialog()?.open).toBe(true));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});