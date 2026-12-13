/**
 * ShareDialog tests: owner management view, read-only member view,
 * invite creation, no-server state, and an axe scan of the owner view.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { ToastProvider } from '../context/ToastContext';
import { db, setCurrentUserId } from '../db';
import ShareDialog from '../components/ShareDialog';
import { setServerUrl, clearServerUrl } from '../utils/cloudConfig';
import {
  listMembers,
  listInvites,
  createInvite,
  revokeInvite,
  setMemberRole,
  removeMember,
  createPublicLink,
  listPublicLinks,
  revokePublicLink,
} from '../utils/sharesClient';

vi.mock('../utils/sharesClient', () => ({
  listMembers: vi.fn(),
  listInvites: vi.fn(),
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
  setMemberRole: vi.fn(),
  removeMember: vi.fn(),
  createPublicLink: vi.fn(),
  listPublicLinks: vi.fn(),
  revokePublicLink: vi.fn(),
}));

const SERVER = 'https://trip.example.com';

function renderDialog(tripId = 'trip-1') {
  return render(
    <ToastProvider>
      <ShareDialog open tripId={tripId} tripName="Alps Adventure" onClose={() => {}} />
    </ToastProvider>
  );
}

describe('ShareDialog', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.tripAccess.clear();
    setServerUrl(SERVER);
    setCurrentUserId('me');
    vi.mocked(listMembers).mockReset();
    vi.mocked(listInvites).mockReset();
    vi.mocked(createInvite).mockReset();
    vi.mocked(revokeInvite).mockReset();
    vi.mocked(setMemberRole).mockReset();
    vi.mocked(removeMember).mockReset();
    vi.mocked(createPublicLink).mockReset();
    vi.mocked(listPublicLinks).mockReset();
    vi.mocked(revokePublicLink).mockReset();
    // Default: no public links unless a test says otherwise.
    vi.mocked(listPublicLinks).mockResolvedValue({ ok: true, data: [] });
  });

  afterEach(() => {
    cleanup();
    clearServerUrl();
  });

  it('owner sees members with role controls, invites, and management actions', async () => {
    await db.trips.add({ id: 'trip-1', userId: 'me', name: 'Alps Adventure', startDate: '2026-06-01', endDate: '2026-06-05' });
    vi.mocked(listMembers).mockResolvedValue({
      ok: true,
      data: {
        owner: { id: 'me', name: 'Me', email: 'me@test.dev' },
        members: [{ id: 'bob', name: 'Bob', email: 'bob@test.dev', role: 'editor', addedAt: 1 }],
        yourRole: 'owner',
      },
    });
    vi.mocked(listInvites).mockResolvedValue({
      ok: true,
      data: [{ code: 'ABCD-EFGHJK', role: 'viewer', createdAt: 1, expiresAt: null, maxUses: 1, uses: 0 }],
    });

    renderDialog();

    // Wait for the async access + members queries to settle before asserting.
    expect(await screen.findByText('bob@test.dev')).toBeInTheDocument();
    expect(await screen.findByText('me@test.dev')).toBeInTheDocument();
    // Role select + remove for the member.
    expect(await screen.findByLabelText(/role for Bob/i)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /remove Bob from trip/i })).toBeInTheDocument();
    // Invite list + management.
    expect(await screen.findByText('ABCD-EFGHJK')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revoke' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create invite' })).toBeInTheDocument();
  });

  it('viewer sees a read-only member list and no invite management', async () => {
    await db.trips.add({ id: 'trip-1', userId: 'owner-x', name: 'Alps Adventure', startDate: '2026-06-01', endDate: '2026-06-05' });
    await db.tripAccess.put({ userId: 'me', tripId: 'trip-1', role: 'viewer', updatedAt: new Date().toISOString() });
    vi.mocked(listMembers).mockResolvedValue({
      ok: true,
      data: {
        owner: { id: 'owner-x', name: 'Owner', email: 'owner@test.dev' },
        members: [{ id: 'me', name: 'Me', email: 'me@test.dev', role: 'viewer', addedAt: 1 }],
        yourRole: 'viewer',
      },
    });

    renderDialog();

    expect(await screen.findByText('owner@test.dev')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/invite codes/i)).not.toBeInTheDocument();
    expect(screen.getByText(/only the trip owner can change members/i)).toBeInTheDocument();
    // Viewers never trigger the owner-only invites list.
    expect(listInvites).not.toHaveBeenCalled();
  });

  it('creates an invite and refreshes', async () => {
    const user = userEvent.setup();
    await db.trips.add({ id: 'trip-1', userId: 'me', name: 'Alps', startDate: '2026-06-01', endDate: '2026-06-05' });
    vi.mocked(listMembers).mockResolvedValue({
      ok: true,
      data: { owner: { id: 'me', email: 'me@test.dev' }, members: [], yourRole: 'owner' },
    });
    vi.mocked(listInvites).mockResolvedValue({ ok: true, data: [] });
    vi.mocked(createInvite).mockResolvedValue({
      ok: true,
      data: { code: 'NEWCODE123', role: 'editor', createdAt: 2, expiresAt: null, maxUses: 1, uses: 0, joinPath: '/?join=NEWCODE123' },
    });

    renderDialog();
    await screen.findByRole('button', { name: 'Create invite' });

    await user.selectOptions(screen.getByLabelText(/role/i), 'viewer');
    await user.type(screen.getByLabelText(/expires in/i), '7');
    await user.click(screen.getByRole('button', { name: 'Create invite' }));

    await waitFor(() => {
      expect(createInvite).toHaveBeenCalledWith('trip-1', { role: 'viewer', expiresInDays: 7, maxUses: undefined });
    });
    // Refresh pulls the new invite list.
    await waitFor(() => expect(listMembers).toHaveBeenCalledTimes(2));
  });

  it('surfaces server errors from the API', async () => {
    await db.trips.add({ id: 'trip-1', userId: 'me', name: 'Alps', startDate: '2026-06-01', endDate: '2026-06-05' });
    vi.mocked(listMembers).mockResolvedValue({ ok: false, message: 'Sign in to manage trip sharing.' });

    renderDialog();
    expect(await screen.findByRole('alert')).toHaveTextContent(/sign in/i);
  });

  it('explains that sharing needs a server when none is configured', async () => {
    clearServerUrl();
    renderDialog();
    expect(await screen.findByText(/trip sharing needs a sync server/i)).toBeInTheDocument();
    expect(listMembers).not.toHaveBeenCalled();
  });

  it('has no serious or critical axe violations (owner view)', async () => {
    await db.trips.add({ id: 'trip-1', userId: 'me', name: 'Alps Adventure', startDate: '2026-06-01', endDate: '2026-06-05' });
    vi.mocked(listMembers).mockResolvedValue({
      ok: true,
      data: {
        owner: { id: 'me', name: 'Me', email: 'me@test.dev' },
        members: [{ id: 'bob', name: 'Bob', email: 'bob@test.dev', role: 'editor', addedAt: 1 }],
        yourRole: 'owner',
      },
    });
    vi.mocked(listInvites).mockResolvedValue({
      ok: true,
      data: [{ code: 'ABCD-EFGHJK', role: 'viewer', createdAt: 1, expiresAt: null, maxUses: 1, uses: 0 }],
    });

    const { container } = renderDialog();
    await screen.findByText('ABCD-EFGHJK');
    // Ensure the owner-only controls (role select) have rendered before scanning.
    await screen.findByLabelText(/role for Bob/i);

    const results = await axe.run(container);
    const blocking = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});

describe('ShareDialog - public link section (external-share)', () => {
  beforeEach(async () => {
    await db.trips.clear();
    await db.tripAccess.clear();
    setServerUrl(SERVER);
    setCurrentUserId('me');
    vi.mocked(listMembers).mockReset();
    vi.mocked(listInvites).mockReset();
    vi.mocked(createInvite).mockReset();
    vi.mocked(revokeInvite).mockReset();
    vi.mocked(setMemberRole).mockReset();
    vi.mocked(removeMember).mockReset();
    vi.mocked(createPublicLink).mockReset();
    vi.mocked(listPublicLinks).mockReset();
    vi.mocked(revokePublicLink).mockReset();
    vi.mocked(listPublicLinks).mockResolvedValue({ ok: true, data: [] });
  });

  afterEach(() => {
    cleanup();
    clearServerUrl();
  });

  const ownerSetup = async () => {
    await db.trips.add({ id: 'trip-1', userId: 'me', name: 'Alps Adventure', startDate: '2026-06-01', endDate: '2026-06-05' });
    vi.mocked(listMembers).mockResolvedValue({
      ok: true,
      data: { owner: { id: 'me', email: 'me@test.dev' }, members: [], yourRole: 'owner' },
    });
    vi.mocked(listInvites).mockResolvedValue({ ok: true, data: [] });
  };

  it('owner sees the public link section with create form', async () => {
    await ownerSetup();
    renderDialog();
    expect(await screen.findByText(/public link/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create link' })).toBeInTheDocument();
    expect(screen.getByLabelText(/auto-expire after/i)).toBeInTheDocument();
    expect(listPublicLinks).toHaveBeenCalledWith('trip-1');
  });

  it('lists links with state badges and copy/revoke actions', async () => {
    await ownerSetup();
    const now = Date.now();
    vi.mocked(listPublicLinks).mockResolvedValue({
      ok: true,
      data: [
        { token: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', tripId: 'trip-1', createdAt: now, expiresAt: null, revokedAt: null },
        { token: 'GGGG-HHHH-JJJJ-KKKK-LLLL-MMMM', tripId: 'trip-1', createdAt: now - 1000, expiresAt: now + 86400000, revokedAt: null },
        { token: 'NNNN-PPPP-QRRR-SSSS-TTTT-UUUU', tripId: 'trip-1', createdAt: now - 2000, expiresAt: null, revokedAt: now - 1000 },
      ],
    });

    renderDialog();
    expect(await screen.findByText('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText(/^Expires \d/)).toBeInTheDocument();
    expect(screen.getByText('Revoked')).toBeInTheDocument();
    // Active links get Copy link; the revoked one does not.
    const copyButtons = screen.getAllByRole('button', { name: 'Copy link' });
    expect(copyButtons).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Revoke' })).toHaveLength(2);
  });

  it('creates a link and refreshes', async () => {
    const user = userEvent.setup();
    await ownerSetup();
    vi.mocked(createPublicLink).mockResolvedValue({
      ok: true,
      data: {
        link: { token: 'NEWLINK123', tripId: 'trip-1', createdAt: Date.now(), expiresAt: null, revokedAt: null },
        path: '/view/NEWLINK123',
      },
    });

    renderDialog();
    await screen.findByRole('button', { name: 'Create link' });
    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => {
      expect(createPublicLink).toHaveBeenCalledWith('trip-1', { expiresInDays: undefined });
    });
    await waitFor(() => expect(listPublicLinks).toHaveBeenCalledTimes(2));
  });

  it('revokes a link', async () => {
    const user = userEvent.setup();
    await ownerSetup();
    vi.mocked(listPublicLinks).mockResolvedValue({
      ok: true,
      data: [{ token: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', tripId: 'trip-1', createdAt: Date.now(), expiresAt: null, revokedAt: null }],
    });
    vi.mocked(revokePublicLink).mockResolvedValue({ ok: true, data: { revoked: true } });

    renderDialog();
    await screen.findByRole('button', { name: 'Revoke' });
    await user.click(screen.getByRole('button', { name: 'Revoke' }));

    await waitFor(() => {
      expect(revokePublicLink).toHaveBeenCalledWith('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF');
    });
    await waitFor(() => expect(listPublicLinks).toHaveBeenCalledTimes(2));
  });

  it('rejects an invalid expiry before calling the API', async () => {
    const user = userEvent.setup();
    await ownerSetup();
    renderDialog();
    await screen.findByRole('button', { name: 'Create link' });

    await user.type(screen.getByLabelText(/auto-expire after/i), '0');
    await user.click(screen.getByRole('button', { name: 'Create link' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/whole number/i);
    expect(createPublicLink).not.toHaveBeenCalled();
  });

  it('viewers never see the public link section', async () => {
    await db.trips.add({ id: 'trip-1', userId: 'owner-x', name: 'Alps', startDate: '2026-06-01', endDate: '2026-06-05' });
    await db.tripAccess.put({ userId: 'me', tripId: 'trip-1', role: 'viewer', updatedAt: new Date().toISOString() });
    vi.mocked(listMembers).mockResolvedValue({
      ok: true,
      data: { owner: { id: 'owner-x', email: 'owner@test.dev' }, members: [], yourRole: 'viewer' },
    });

    renderDialog();
    expect(await screen.findByText(/only the trip owner can change members/i)).toBeInTheDocument();
    expect(screen.queryByText(/public link/i)).not.toBeInTheDocument();
    expect(listPublicLinks).not.toHaveBeenCalled();
  });
});