import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import ThemeToggle from './components/ThemeToggle'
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
      <div className="app-topbar">
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="loading">Loading...</div>}>
        <Routes>
          <Route path="/" element={<TripDashboard />} />
          <Route path="/trip/:id" element={<TripDetails />} />
          <Route path="/share/:data" element={<ShareImport />} />
        </Routes>
      </Suspense>
      <InstallPrompt />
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
