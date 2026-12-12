/**
 * Account dialog: opt-in cloud sign-in / sign-up / sign-out plus server URL
 * configuration. Local-only mode (no server configured) never prompts for
 * credentials - it only offers the server connection.
 */
import { useEffect, useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import {
  getSession,
  signInWithEmail,
  signUpWithEmail,
  signOut,
  resetSignedOut,
  resetAuthClient,
} from '../utils/authClient';
import type { AuthSessionData } from '../utils/authClient';
import {
  getServerUrl,
  setServerUrl,
  clearServerUrl,
  isCloudEnabled,
} from '../utils/cloudConfig';
import { migrateLocalIdentity, setCurrentUserId } from '../db';
import './AccountDialog.css';

interface AccountDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called after a successful sign-in/sign-up with the signed-in user id. */
  onSignedIn?: (userId: string) => void;
  /** Called after an explicit sign-out. */
  onSignedOut?: () => void;
  /** Called after the configured server URL changes (connect or disconnect). */
  onServerChanged?: () => void;
}

/** Map better-auth error codes to human sentences. */
function friendlyAuthMessage(code: string | undefined, fallback: string | undefined): string {
  switch (code) {
    case 'INVALID_EMAIL':
      return 'Enter a valid email address.';
    case 'PASSWORD_TOO_SHORT':
      return 'Password must be at least 8 characters.';
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'INVALID_PASSWORD':
    case 'USER_NOT_FOUND':
      return 'Email or password is incorrect.';
    case 'USER_ALREADY_EXISTS':
      return 'An account with that email already exists.';
    default:
      return fallback || 'Something went wrong. Please try again.';
  }
}

const AccountDialog: React.FC<AccountDialogProps> = ({
  open,
  onClose,
  onSignedIn,
  onSignedOut,
  onServerChanged,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  const [session, setSession] = useState<AuthSessionData | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const cloudEnabled = isCloudEnabled();

  const loadSession = async () => {
    if (!isCloudEnabled()) {
      setSession(null);
      return;
    }
    setSessionLoading(true);
    const result = await getSession();
    setSession(result);
    setSessionLoading(false);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      // Reset transient state each time the dialog opens.
      setMode('signin');
      setEmail('');
      setPassword('');
      setName('');
      setAuthError(null);
      setUrlError(null);
      setUrlInput(getServerUrl() || '');
      dialog.showModal();
      firstFieldRef.current?.focus();
      void loadSession();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSaveUrl = () => {
    const candidate = urlInput.trim();
    if (!candidate) {
      clearServerUrl();
      setUrlError(null);
      showToast('Server disconnected. Local-only mode.');
      // Let other components (e.g. the sync indicator) refresh their mode.
      window.dispatchEvent(new Event('tp:server-changed'));
      onServerChanged?.();
      void loadSession();
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      setUrlError('Enter a valid URL, like https://trip.example.com');
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      setUrlError('URL must start with http:// or https://');
      return;
    }
    setUrlError(null);
    setServerUrl(candidate);
    // The cached client and signed-out flag belong to the previous server.
    resetSignedOut();
    resetAuthClient();
    showToast('Server saved.');
    window.dispatchEvent(new Event('tp:server-changed'));
    onServerChanged?.();
    void loadSession();
  };

  const handleAuthSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setAuthError(null);
    try {
      const result =
        mode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password, name);
      if (!result.ok) {
        setAuthError(friendlyAuthMessage(result.code, result.message));
        return;
      }
      // Read the canonical session back so local identity matches the server.
      const fresh = await getSession();
      if (!fresh) {
        setAuthError('Signed in, but the session could not be read. Please try again.');
        return;
      }
      await migrateLocalIdentity(fresh.user.id);
      setCurrentUserId(fresh.user.id);
      setSession(fresh);
      setEmail('');
      setPassword('');
      setName('');
      showToast(mode === 'signin' ? 'Signed in.' : 'Account created.');
      onSignedIn?.(fresh.user.id);
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signOut();
      setSession(null);
      showToast('Signed out. Your data stays on this device.');
      onSignedOut?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="account-dialog"
      aria-labelledby="account-dialog-title"
      onClose={onClose}
    >
      <h3 id="account-dialog-title">Account</h3>

      <section className="account-section" aria-label="Server connection">
        <label htmlFor="account-server-url" className="account-label">
          Sync server
        </label>
        <div className="account-row">
          <input
            id="account-server-url"
            ref={firstFieldRef}
            type="url"
            inputMode="url"
            placeholder="https://trip.example.com"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            aria-describedby={urlError ? 'account-url-error' : undefined}
            aria-invalid={urlError ? true : undefined}
          />
          <button type="button" onClick={handleSaveUrl} disabled={busy}>
            Save
          </button>
        </div>
        {urlError && (
          <p id="account-url-error" className="account-error" role="alert">
            {urlError}
          </p>
        )}
        <p className="account-hint">
          {cloudEnabled
            ? 'Cloud sync is enabled. Sign in to connect your trips.'
            : 'No server configured. Your data stays on this device (local-only mode).'}
        </p>
      </section>

      {cloudEnabled && (
        <section className="account-section" aria-label={session ? 'Signed in' : 'Sign in or create account'}>
          {sessionLoading ? (
            <p className="account-hint" role="status">
              Checking session...
            </p>
          ) : session ? (
            <div className="account-signed-in">
              <p className="account-email" aria-live="polite">
                Signed in as <strong>{session.user.email}</strong>
              </p>
              <button type="button" onClick={handleSignOut} disabled={busy}>
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="account-form">
              <div className="account-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  className={mode === 'signin' ? 'active' : ''}
                  onClick={() => setMode('signin')}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  className={mode === 'signup' ? 'active' : ''}
                  onClick={() => setMode('signup')}
                >
                  Create account
                </button>
              </div>

              {mode === 'signup' && (
                <label htmlFor="account-name" className="account-label">
                  Name
                  <input
                    id="account-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              )}

              <label htmlFor="account-email" className="account-label">
                Email
                <input
                  id="account-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>

              <label htmlFor="account-password" className="account-label">
                Password
                <input
                  id="account-password"
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              {authError && (
                <p className="account-error" role="alert">
                  {authError}
                </p>
              )}

              <button type="submit" disabled={busy}>
                {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            </form>
          )}
        </section>
      )}

      <div className="account-actions">
        <button type="button" className="account-close" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
};

export default AccountDialog;