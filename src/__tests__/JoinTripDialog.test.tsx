/**
 * JoinTripDialog tests: code redemption happy path, error surfacing,
 * deep-link prefill, and the no-server state.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JoinTripDialog from '../components/JoinTripDialog';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';
import { joinTrip } from '../utils/sharesClient';

vi.mock('../utils/sharesClient', () => ({
  joinTrip: vi.fn(),
}));

const SERVER = 'https://trip.example.com';

function renderDialog(initialCode?: string) {
  const onJoined = vi.fn();
  const onClose = vi.fn();
  render(
    <JoinTripDialog open onClose={onClose} initialCode={initialCode} onJoined={onJoined} />
  );
  return { onJoined, onClose };
}

describe('JoinTripDialog', () => {
  beforeEach(() => {
    setServerUrl(SERVER);
    vi.mocked(joinTrip).mockReset();
  });

  afterEach(() => {
    cleanup();
    clearServerUrl();
  });

  it('redeems a code and reports the joined trip', async () => {
    const user = userEvent.setup();
    vi.mocked(joinTrip).mockResolvedValue({ ok: true, data: { tripId: 'trip-9', role: 'editor', joined: true } });
    const { onJoined } = renderDialog();

    await user.type(screen.getByLabelText(/invite code/i), 'ABCD-EFGHJK');
    await user.click(screen.getByRole('button', { name: /join trip/i }));

    expect(joinTrip).toHaveBeenCalledWith('ABCD-EFGHJK');
    expect(onJoined).toHaveBeenCalledWith('trip-9');
  });

  it('surfaces server errors without closing', async () => {
    const user = userEvent.setup();
    vi.mocked(joinTrip).mockResolvedValue({ ok: false, status: 410, message: 'This invite code has expired' });
    const { onJoined } = renderDialog();

    await user.type(screen.getByLabelText(/invite code/i), 'OLDCODE123');
    await user.click(screen.getByRole('button', { name: /join trip/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/expired/i);
    expect(onJoined).not.toHaveBeenCalled();
  });

  it('rejects an empty submission', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: /join trip/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter an invite code/i);
    expect(joinTrip).not.toHaveBeenCalled();
  });

  it('prefills from a deep link code', async () => {
    renderDialog('QWERTYUIOP');
    expect(screen.getByLabelText(/invite code/i)).toHaveValue('QWERTYUIOP');
  });

  it('explains that joining needs a server when none is configured', () => {
    clearServerUrl();
    renderDialog();
    expect(screen.getByText(/joining shared trips needs a sync server/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/invite code/i)).not.toBeInTheDocument();
  });

  // T4 finding regression: local mode had no focusable element at all, so
  // native focus landed on the <dialog> and mouse-only users could not
  // dismiss it. The Close button must exist, take focus, and call onClose.
  it('offers a focusable, mouse-recoverable Close in local mode', async () => {
    const user = userEvent.setup();
    clearServerUrl();
    const { onClose } = renderDialog();

    const close = screen.getByRole('button', { name: /^close$/i });
    close.focus();
    expect(close).toHaveFocus();

    await user.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});