import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Suspense } from 'react'
import './orbit/orbit-fx.css'
import OrbitScene from './orbit/OrbitScene'
import { WakeWordListener } from './components/WakeWordListener'
import BookingsPage from './pages/BookingsPage'
import HomePage from './pages/HomePage'
import ProtectionPassPage from './pages/ProtectionPassPage'

export default function App() {
  return (
    <BrowserRouter>
      <WakeWordListener />
      <Suspense fallback={<main className="sr-only" role="status">Loading…</main>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/bookings" element={<BookingsPage />} />
          {/* Concept only: static, not linked from the booking flow or checkout */}
          <Route path="/protection-pass" element={<ProtectionPassPage />} />
          <Route path="/chat" element={<Navigate to="/" replace />} />
          <Route path="/orbit" element={<OrbitScene />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}