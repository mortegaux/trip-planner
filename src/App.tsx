import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import ThemeToggle from './components/ThemeToggle'
import SyncIndicator from './components/SyncIndicator'
import UpdatePrompt from './components/UpdatePrompt'
import OfflineIndicator from './components/OfflineIndicator'
import InstallPrompt from './components/InstallPrompt'
import './App.css'

const TripDashboard = lazy(() => import('./TripDashboard'))
const TripDetails = lazy(() => import('./TripDetails'))
const ShareImport = lazy(() => import('./components/ShareImport'))

export function AppRoutes() {
  return (
    <div className="App">
      <UpdatePrompt />
      <OfflineIndicator />
      <header className="app-topbar">
        <SyncIndicator />
        <ThemeToggle />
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
    </div>
  )
}

function App() {
  return (
    <BrowserRouter basename="/trip-planner">
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
