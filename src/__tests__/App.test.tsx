import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';
import { AppRoutes } from '../App';
import { clearServerUrl, setServerUrl } from '../utils/cloudConfig';
import * as authClient from '../utils/authClient';

// Keep the test focused on app wiring: lazy routes stay out of it.
vi.mock('../TripDashboard', () => ({ default: () => null }));
vi.mock('../TripDetails', () => ({ default: () => null }));
vi.mock('../components/ShareImport', () => ({ default: () => null }));

function renderApp() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

const accountDialog = () =>
  document.querySelector('dialog.account-dialog') as HTMLDialogElement | null;

describe('App wiring', () => {
  beforeEach(() => {
    clearServerUrl();
    localStorage.clear();
    vi.restoreAllMocks();
    // No network in tests: the boot hydration and dialog session check see
    // "not signed in" instead of calling the real authClient.
    vi.spyOn(authClient, 'getSession').mockResolvedValue(null);
  });

  it('opens the account dialog from the sync indicator and closes it again', async () => {
    const user = userEvent.setup();
    renderApp();

    expect(accountDialog()?.open).toBeFalsy();
    await user.click(await screen.findByRole('button', { name: /local only/i }));
    await waitFor(() => expect(accountDialog()?.open).toBe(true));

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(accountDialog()?.open).toBeFalsy());
  });

  it('opens the account dialog from the signed-out indicator', async () => {
    setServerUrl('https://trip.example.com');
    vi.spyOn(authClient, 'isSignedOut').mockReturnValue(true);
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: /signed out/i }));
    await waitFor(() => expect(accountDialog()?.open).toBe(true));
  });

  it('opens the settings dialog from the topbar and switches theme from it', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: /^settings$/i }));
    await waitFor(() =>
      expect(document.querySelector('dialog.settings-dialog')?.hasAttribute('open')).toBe(true)
    );
    await user.click(screen.getByRole('button', { name: /field notes/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('fieldnotes');
  });
});