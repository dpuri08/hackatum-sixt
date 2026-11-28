import { LayoutDashboard, RotateCcw } from 'lucide-react'
import { Activity, useEffect, useRef } from 'react'
import { BrowserRouter, Link, useMatch } from 'react-router-dom'
import Dashboard from './features/dashboard/Dashboard'
import { Composer } from './components/Composer'
import { MessageBubble } from './components/MessageBubble'
import { useChat } from './store/chat'

const SUGGESTIONS = [
  "What's coming up on my calendar? Do I need a car?",
  'I need a car at Munich Airport tomorrow 10:00 for 3 days',
  'Ski trip to Innsbruck with 4 people and skis',
]

function Concierge() {
  const { messages, busy, send, reset } = useChat()
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col px-4">
      <header className="flex items-center justify-between py-5">
        <h1 className="text-xl font-black tracking-tight">
          SIXT <span className="text-sixt-orange">CONCIERGE</span>
        </h1>
        <nav aria-label="Main navigation" className="flex items-center gap-5">
          <Link to="/dashboard" className="flex items-center gap-1.5 text-sm hover:text-sixt-orange">
            <LayoutDashboard size={15} /> Dashboard
          </Link>
          <button
            onClick={reset}
            className="flex items-center gap-1.5 text-sm text-sixt-muted hover:text-white"
            aria-label="New conversation"
          >
            <RotateCcw size={14} /> New
          </button>
        </nav>
      </header>

      <main className="flex-1 space-y-4 overflow-y-auto pb-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
            <h2 className="text-4xl font-black uppercase leading-none">
              Burn the <span className="text-sixt-orange">funnel</span>
            </h2>
            <p className="text-sixt-muted">Renting a car is a conversation, not a form.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-full border border-white/10 bg-sixt-card px-4 py-2 text-sm hover:border-sixt-orange"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <MessageBubble key={m.id} message={m} streaming={busy && i === messages.length - 1} />
          ))
        )}
        <div ref={bottomRef} />
      </main>

      <footer className="pb-5">
        <Composer onSend={send} disabled={busy} />
      </footer>
    </div>
  )
}

function AppPages() {
  const dashboard = useMatch('/dashboard')
  return (
    <>
      <Activity mode={dashboard ? 'hidden' : 'visible'}><Concierge /></Activity>
      {dashboard && <Dashboard />}
    </>
  )
}

export default function App() {
  return <BrowserRouter><AppPages /></BrowserRouter>
}
