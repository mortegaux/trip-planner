/**
 * ShareDialog: trip sharing management (shared-trips V1).
 *
 * Owner: full management (member list with role changes and removal, invite
 * creation with optional expiry/use-limit, copyable codes and join links,
 * revocation). Editors and viewers: read-only member list. Native dialog
 * pattern, token-only CSS, server ACL is the real gate.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTripAccess } from '../hooks/useTripAccess';
import { isCloudEnabled } from '../utils/cloudConfig';
import {
  createInvite,
  listInvites,
  listMembers,
  removeMember,
  revokeInvite,
  setMemberRole,
  type ShareInvite,
  type ShareMember,
  type ShareMembersResponse,
} from '../utils/sharesClient';
import { useToast } from '../context/ToastContext';
import './ShareDialog.css';

interface ShareDialogProps {
  open: boolean;
  onClose: () => void;
  tripId: string;
  tripName: string;
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

const ShareDialog: React.FC<ShareDialogProps> = ({ open, onClose, tripId, tripName }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { showToast } = useToast();
  const { role: yourRole } = useTripAccess(tripId);
  const isOwner = yourRole === 'owner';
  const cloudEnabled = isCloudEnabled();

  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [loadError, setLoadError] = useState('');
  const [membersData, setMembersData] = useState<ShareMembersResponse | null>(null);
  const [invites, setInvites] = useState<ShareInvite[]>([]);

  // Invite form state.
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [expiresInDays, setExpiresInDays] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoadState('loading');
    setLoadError('');
    const membersRes = await listMembers(tripId);
    if (!membersRes.ok) {
      setLoadState('error');
      setLoadError(membersRes.message);
      return;
    }
    setMembersData(membersRes.data);
    if (membersRes.data.yourRole === 'owner') {
      const invitesRes = await listInvites(tripId);
      setInvites(invitesRes.ok ? invitesRes.data : []);
    }
    setLoadState('ready');
  }, [tripId]);

  // Subscribe to the native `open` event: load members/invites when shown.
  // Must run BEFORE the show/hide effect below: showModal() dispatches the
  // event synchronously, so the listener has to exist by then.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleOpen = () => {
      // No server configured: nothing to load, the dialog explains why.
      if (cloudEnabled) void refresh();
    };
    dialog.addEventListener('open', handleOpen);
    return () => dialog.removeEventListener('open', handleOpen);
  }, [cloudEnabled, refresh]);

  // Show/hide the native dialog.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Form state resets when the dialog closes (Esc, Cancel, or parent toggle).
  const handleClose = () => {
    setFormError('');
    setExpiresInDays('');
    setMaxUses('');
    onClose();
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied`);
    } catch {
      showToast(`Copy failed - select and copy manually`);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const days = expiresInDays.trim() === '' ? undefined : Number(expiresInDays);
    const uses = maxUses.trim() === '' ? undefined : Number(maxUses);
    if (days !== undefined && (!Number.isInteger(days) || days < 1)) {
      setFormError('Expiry must be a whole number of days (1 or more).');
      return;
    }
    if (uses !== undefined && (!Number.isInteger(uses) || uses < 1)) {
      setFormError('Use limit must be a whole number (1 or more).');
      return;
    }
    setBusy(true);
    const res = await createInvite(tripId, { role: inviteRole, expiresInDays: days, maxUses: uses });
    setBusy(false);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    showToast('Invite code created');
    void refresh();
  };

  const handleRevoke = async (invite: ShareInvite) => {
    setBusy(true);
    const res = await revokeInvite(tripId, invite.code);
    setBusy(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Invite revoked');
    void refresh();
  };

  const handleRoleChange = async (member: ShareMember, role: 'editor' | 'viewer') => {
    setBusy(true);
    const res = await setMemberRole(tripId, member.id, role);
    setBusy(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast('Role updated');
    void refresh();
  };

  const handleRemove = async (member: ShareMember) => {
    setBusy(true);
    const res = await removeMember(tripId, member.id);
    setBusy(false);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    showToast(`${member.name || member.email} removed`);
    void refresh();
  };

  const joinLink = (invite: ShareInvite) => `${window.location.origin}/?join=${encodeURIComponent(invite.code)}`;

  return (
    <dialog
      ref={dialogRef}
      className="share-dialog"
      aria-labelledby="share-dialog-title"
      onClose={handleClose}
    >
      <h3 id="share-dialog-title">Share "{tripName}"</h3>

      {!cloudEnabled ? (
        <p className="share-note" role="status">
          Trip sharing needs a sync server. Add one in Settings, then reopen this
          dialog.
        </p>
      ) : loadState === 'error' ? (
        <p className="share-error" role="alert">{loadError}</p>
      ) : loadState === 'loading' || !membersData ? (
        <p className="share-note" role="status">Loading members...</p>
      ) : (
        <>
          <section className="share-section" aria-labelledby="share-members-label">
            <h4 id="share-members-label" className="share-section-title">Members</h4>
            <ul className="share-member-list">
              {membersData.owner && (
                <li className="share-member-row">
                  <span className="share-member-info">
                    <span className="share-member-name">
                      {membersData.owner.name || membersData.owner.email}
                    </span>
                    <span className="share-member-email">{membersData.owner.email}</span>
                  </span>
                  <span className="role-badge role-badge--owner">Owner</span>
                </li>
              )}
              {membersData.members.map((member) => (
                <li key={member.id} className="share-member-row">
                  <span className="share-member-info">
                    <span className="share-member-name">
                      {member.name || member.email}
                    </span>
                    <span className="share-member-email">{member.email}</span>
                  </span>
                  {isOwner ? (
                    <span className="share-member-controls">
                      <label className="sr-only" htmlFor={`role-${member.id}`}>
                        Role for {member.name || member.email}
                      </label>
                      <select
                        id={`role-${member.id}`}
                        className="role-select"
                        value={member.role || 'viewer'}
                        disabled={busy}
                        onChange={(e) =>
                          void handleRoleChange(member, e.target.value as 'editor' | 'viewer')
                        }
                      >
                        <option value="editor">Can edit</option>
                        <option value="viewer">Can view</option>
                      </select>
                      <button
                        type="button"
                        className="member-remove-btn"
                        disabled={busy}
                        aria-label={`Remove ${member.name || member.email} from trip`}
                        onClick={() => void handleRemove(member)}
                      >
                        Remove
                      </button>
                    </span>
                  ) : (
                    <span className={`role-badge role-badge--${member.role === 'editor' ? 'editor' : 'viewer'}`}>
                      {member.role === 'editor' ? 'Can edit' : 'Can view'}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {!isOwner && (
              <p className="share-hint">Only the trip owner can change members and invites.</p>
            )}
          </section>

          {isOwner && (
            <section className="share-section" aria-labelledby="share-invites-label">
              <h4 id="share-invites-label" className="share-section-title">Invite codes</h4>
              <form className="share-invite-form" onSubmit={handleCreateInvite}>
                <div className="share-invite-fields">
                  <div className="form-group">
                    <label htmlFor="invite-role">Role</label>
                    <select
                      id="invite-role"
                      value={inviteRole}
                      disabled={busy}
                      onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}
                    >
                      <option value="editor">Can edit</option>
                      <option value="viewer">Can view</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="invite-expiry">Expires in (days, optional)</label>
                    <input
                      id="invite-expiry"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      placeholder="Never"
                      value={expiresInDays}
                      disabled={busy}
                      onChange={(e) => setExpiresInDays(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="invite-uses">Max uses (optional)</label>
                    <input
                      id="invite-uses"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      placeholder="1"
                      value={maxUses}
                      disabled={busy}
                      onChange={(e) => setMaxUses(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn-invite" disabled={busy}>
                    Create invite
                  </button>
                </div>
                {formError && (
                  <p className="share-error" role="alert">{formError}</p>
                )}
              </form>

              {invites.length > 0 && (
                <ul className="share-invite-list">
                  {invites.map((invite) => (
                    <li key={invite.code} className="share-invite-row">
                      <span className="share-invite-meta">
                        <code className="invite-code">{invite.code}</code>
                        <span className="invite-details">
                          {invite.role === 'editor' ? 'Can edit' : 'Can view'}
                          {' - '}
                          {invite.uses}/{invite.maxUses} used
                          {invite.expiresAt
                            ? ` - expires ${new Date(invite.expiresAt).toLocaleDateString()}`
                            : ''}
                        </span>
                      </span>
                      <span className="share-invite-actions">
                        <button
                          type="button"
                          className="btn-invite-action"
                          disabled={busy}
                          onClick={() => void copy(invite.code, 'Invite code')}
                        >
                          Copy code
                        </button>
                        <button
                          type="button"
                          className="btn-invite-action"
                          disabled={busy}
                          onClick={() => void copy(joinLink(invite), 'Join link')}
                        >
                          Copy link
                        </button>
                        <button
                          type="button"
                          className="btn-invite-action btn-invite-revoke"
                          disabled={busy}
                          onClick={() => void handleRevoke(invite)}
                        >
                          Revoke
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="share-hint">
                Share a code with someone who has an account here. They enter it
                under "Join trip" on their trips page.
              </p>
            </section>
          )}
        </>
      )}

      <div className="share-actions">
        <button type="button" className="share-close" onClick={() => dialogRef.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
};

export default ShareDialog;