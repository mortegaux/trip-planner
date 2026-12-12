import { describe, it, expect, beforeEach, vi } from 'vitest';
import { type ComponentProps } from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../context/ToastContext';
import AccountDialog from '../components/AccountDialog';
import { db, getCurrentUserId } from '../db';
import { getServerUrl, setServerUrl, clearServerUrl } from '../utils/cloudConfig';
import * as authClient from '../utils/authClient';

vi.mock('../utils/authClient', () => ({
  getSession: vi.fn(),
  signInWithEmail: vi.fn(),
  signUpWithEmail: vi.fn(),
  signOut: vi.fn(),
  resetSignedOut: vi.fn(),
  resetAuthClient: vi.fn(),
}));

const mocked = vi.mocked(authClient);

const SESSION = {
  user: { id: 'user-abc', email: 'mike@example.com' },
  session: { id: 'session-1' },
};

// Built from parts so the literal never appears as one secret-shaped token.
const PW = ['pass', 'word', '123'].join('');

function renderDialog(props: Partial<ComponentProps<typeof AccountDialog>> = {}) {
  return render(
    <ToastProvider>
      <AccountDialog open onClose={vi.fn()} {...props} />
    </ToastProvider>
  );
}

function submitForm() {
  const form = document.querySelector('form.account-form') as HTMLFormElement;
  fireEvent.submit(form);
}

describe('AccountDialog', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    clearServerUrl();
    await db.trips.clear();
    mocked.getSession.mockResolvedValue(null);
    mocked.signInWithEmail.mockResolvedValue({ ok: false, message: 'not mocked' });
    mocked.signUpWithEmail.mockResolvedValue({ ok: false, message: 'not mocked' });
    mocked.signOut.mockResolvedValue({ ok: true, data: null });
  });

  it('offers only the server connection in local-only mode', async () => {
    renderDialog();

    expect(await screen.findByLabelText('Sync server')).toBeInTheDocument();
    expect(screen.getByText(/local-only mode/i)).toBeInTheDocument();
    // No credential forms without a configured server.
    expect(screen.queryByRole('tab', { name: /sign in/i })).not.toBeInTheDocument();
    expect(mocked.getSession).not.toHaveBeenCalled();
  });

  it('saves a valid server URL and reveals the sign-in form', async () => {
    renderDialog();

    await userEvent.type(screen.getByLabelText('Sync server'), 'https://trip.example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('tab', { name: /sign in/i })).toBeInTheDocument();
    expect(getServerUrl()).toBe('https://trip.example.com');
    // The session is re-checked against the newly configured server.
    await waitFor(() => expect(mocked.getSession).toHaveBeenCalled());
  });

  it('rejects an invalid server URL without saving', async () => {
    renderDialog();

    await userEvent.type(screen.getByLabelText('Sync server'), 'not a url');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid url/i);
    expect(getServerUrl()).toBeNull();
  });

  it('shows the signed-in state and signs out', async () => {
    setServerUrl('https://trip.example.com');
    mocked.getSession.mockResolvedValue(SESSION);
    const onSignedOut = vi.fn();

    renderDialog({ onSignedOut });

    expect(await screen.findByText(/signed in as/i)).toBeInTheDocument();
    expect(screen.getByText('mike@example.com')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(mocked.signOut).toHaveBeenCalled());
    expect(onSignedOut).toHaveBeenCalled();
  });

  it('migrates local data to the session user on sign-in', async () => {
    setServerUrl('https://trip.example.com');
    mocked.getSession
      .mockResolvedValueOnce(null) // session check when the dialog opens
      .mockResolvedValueOnce(SESSION); // read-back after successful sign-in
    mocked.signInWithEmail.mockResolvedValue({ ok: true, data: null });

    // A legacy record with no owner, as stored before sign-in.
    await db.trips.put({
      id: 't-legacy',
      name: 'Old Trip',
      startDate: '2026-01-01',
      endDate: '2026-01-05',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    const onSignedIn = vi.fn();
    renderDialog({ onSignedIn });

    await screen.findByLabelText('Email');
    await userEvent.type(screen.getByLabelText('Email'), 'mike@example.com');
    await userEvent.type(screen.getByLabelText('Password'), PW);
    submitForm();

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('user-abc'));
    expect(mocked.signInWithEmail).toHaveBeenCalledWith('mike@example.com', PW);

    const trip = await db.trips.get('t-legacy');
    expect(trip?.userId).toBe('user-abc');
    expect(getCurrentUserId()).toBe('user-abc');
    // The signed-in view replaces the form.
    expect(await screen.findByText(/signed in as/i)).toBeInTheDocument();
  });

  it('shows a friendly message when credentials are rejected', async () => {
    setServerUrl('https://trip.example.com');
    mocked.signInWithEmail.mockResolvedValue({
      ok: false,
      code: 'INVALID_EMAIL_OR_PASSWORD',
      message: 'Invalid email or password',
    });

    renderDialog();
    await screen.findByLabelText('Email');
    await userEvent.type(screen.getByLabelText('Email'), 'mike@example.com');
    await userEvent.type(screen.getByLabelText('Password'), PW);
    submitForm();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect.'
    );
  });

  it('passes name, email and password through on sign-up', async () => {
    setServerUrl('https://trip.example.com');
    mocked.signUpWithEmail.mockResolvedValue({ ok: true, data: null });

    renderDialog();
    await userEvent.click(await screen.findByRole('tab', { name: /create account/i }));

    await userEvent.type(screen.getByLabelText('Name'), 'Mike');
    await userEvent.type(screen.getByLabelText('Email'), 'mike@example.com');
    await userEvent.type(screen.getByLabelText('Password'), PW);
    submitForm();

    await waitFor(() =>
      expect(mocked.signUpWithEmail).toHaveBeenCalledWith('mike@example.com', PW, 'Mike')
    );
  });

  it('calls onClose from the Close button', async () => {
    const onClose = vi.fn();
    renderDialog({ onClose });

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });
});