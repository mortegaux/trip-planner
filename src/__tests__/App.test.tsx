import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';
import { AppRoutes } from '../App';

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

describe('App wiring', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders the brand link and Settings without any sync/account controls', async () => {
    renderApp();
    expect(await screen.findByRole('link', { name: /trip planner/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^settings$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /local only|signed out|sync/i })).not.toBeInTheDocument();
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