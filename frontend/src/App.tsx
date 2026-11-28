import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import HomePage from './pages/HomePage'

const ChatPage = lazy(() => import('./pages/ChatPage'))

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<main className="sr-only" role="status">Opening chat…</main>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
