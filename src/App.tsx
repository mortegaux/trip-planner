import { BrowserRouter, Routes, Route } from 'react-router-dom'
import TripDashboard from './TripDashboard'
import TripDetails from './TripDetails'
import './App.css'

function App() {
  return (
    <BrowserRouter>
      <div className="App">
        <Routes>
          <Route path="/" element={<TripDashboard />} />
          <Route path="/trip/:id" element={<TripDetails />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
