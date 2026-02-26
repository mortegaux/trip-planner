import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import ShareImport from './components/ShareImport'
import ThemeToggle from './components/ThemeToggle'
import UpdatePrompt from './components/UpdatePrompt'
import OfflineIndicator from './components/OfflineIndicator'
import InstallPrompt from './components/InstallPrompt'
import './App.css'

export function AppRoutes() {
  return (
    <div className="App">
      <UpdatePrompt />
      <OfflineIndicator />
      <div className="app-topbar">
        <ThemeToggle />
      </div>
      <Routes>
        <Route path="/" element={<TripDashboard />} />
        <Route path="/trip/:id" element={<TripDetails />} />
        <Route path="/share/:data" element={<ShareImport />} />
      </Routes>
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
