import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import SettingsDialog from './components/SettingsDialog'
import SyncIndicator from './components/SyncIndicator'
import AccountDialog from './components/AccountDialog'
import UpdatePrompt from './components/UpdatePrompt'
import OfflineIndicator from './components/OfflineIndicator'
import InstallPrompt from './components/InstallPrompt'
import { isCloudEnabled } from './utils/cloudConfig'
import { getSession } from './utils/authClient'
import { migrateLocalIdentity, setCurrentUserId } from './db'
import { runSync } from './utils/syncEngine'
import './App.css'

const TripDashboard = lazy(() => import('./TripDashboard'))
const TripDetails = lazy(() => import('./TripDetails'))
const ShareImport = lazy(() => import('./components/ShareImport'))
const PublicSharePage = lazy(() => import('./PublicShare'))

/** Catch-all route: unknown paths get a clean, navigable 404 instead of a blank pane. */
export function NotFound() {
  return (
    <div className="dashboard-container">
      <h1>Page not found</h1>
      <p>The page you&apos;re looking for doesn&apos;t exist or has been moved.</p>
      <Link to="/">Back to My Adventures</Link>
    </div>
  )
}

export function AppRoutes() {
  const [accountOpen, setAccountOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Adopt a surviving server session on boot: the session cookie can outlive
  // local state, and local records must be re-attributed to that identity.
  useEffect(() => {
    if (!isCloudEnabled()) return
    let cancelled = false
    void (async () => {
      const session = await getSession()
      if (cancelled || !session) return
      await migrateLocalIdentity(session.user.id)
      setCurrentUserId(session.user.id)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="App">
      <UpdatePrompt />
      <OfflineIndicator />
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <Link to="/" className="brand-link">
            <Compass size={20} aria-hidden="true" />
            <span className="brand-name">Trip Planner</span>
          </Link>
          <div className="app-topbar-actions">
            <SyncIndicator onOpenAccount={() => setAccountOpen(true)} />
            <button
              type="button"
              className="topbar-icon-btn"
              aria-label="Settings"
              aria-haspopup="dialog"
              onClick={() => setSettingsOpen(true)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </div>
        </div>
      </header>
      <main id="main-content">
        <Suspense fallback={<div className="loading" role="status">Loading...</div>}>
          <Routes>
            <Route path="/" element={<TripDashboard />} />
            <Route path="/trip/:id" element={<TripDetails />} />
            <Route path="/share/:data" element={<ShareImport />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <InstallPrompt />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <AccountDialog
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        onSignedIn={() => {
          // Identity is adopted by the dialog; mirror data right away.
          void runSync()
        }}
      />
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* External share links: standalone page, no app chrome, no auth. */}
        <Route
          path="/view/:token"
          element={
            <Suspense fallback={<div className="loading" role="status">Loading...</div>}>
              <PublicSharePage />
            </Suspense>
          }
        />
        <Route path="/*" element={<AppRoutes />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App