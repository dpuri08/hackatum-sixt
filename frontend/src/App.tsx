import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import './orbit/orbit-fx.css'
import OrbitScene from './orbit/OrbitScene'
import { WakeWordListener } from './components/WakeWordListener'
import BookingsPage from './pages/BookingsPage'
import HomePage from './pages/HomePage'
import ProtectionPassPage from './pages/ProtectionPassPage'

// Miracle's personal rental dashboard (maps, photos): loaded only when opened.
const Dashboard = lazy(() => import('./features/dashboard/Dashboard'))

export default function App() {
  return (
    <BrowserRouter>
      <WakeWordListener />
      <Suspense fallback={<main className="sr-only" role="status">Loading…</main>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/bookings" element={<BookingsPage />} />
          <Route path="/dashboard" element={<Dashboard />} />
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
