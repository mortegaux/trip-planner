import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import ThemePicker from './components/ThemePicker'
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

export function AppRoutes() {
  const [accountOpen, setAccountOpen] = useState(false)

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
        <SyncIndicator onOpenAccount={() => setAccountOpen(true)} />
        <ThemePicker />
      </header>
      <main id="main-content">
        <Suspense fallback={<div className="loading" role="status">Loading...</div>}>
          <Routes>
            <Route path="/" element={<TripDashboard />} />
            <Route path="/trip/:id" element={<TripDetails />} />
            <Route path="/share/:data" element={<ShareImport />} />
          </Routes>
        </Suspense>
      </main>
      <InstallPrompt />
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
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App