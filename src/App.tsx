import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import './App.css'

export function AppRoutes() {
  return (
    <div className="App">
      <Routes>
        <Route path="/" element={<TripDashboard />} />
        <Route path="/trip/:id" element={<TripDetails />} />
      </Routes>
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
