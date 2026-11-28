import { RotateCcw } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Composer } from '../components/Composer'
import { MessageBubble } from '../components/MessageBubble'
import { chatSuggestions } from '../lib/suggestions'
import { useChat } from '../store/chat'

export default function ChatPage() {
  const { messages, busy, send, reset } = useChat()
  const bottomRef = useRef<HTMLDivElement>(null)

  const previous = messages.at(-2)
  const retryText = messages.at(-1)?.error && previous?.role === 'user' ? previous.text : ''

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    bottomRef.current?.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth' })
  }, [messages])

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col px-4">
      <header className="flex items-center justify-between py-5">
        <h1 className="text-xl font-black tracking-tight">
          SIXT <span className="text-sixt-orange">CONCIERGE</span>
        </h1>
        <button
          disabled={busy}
          onClick={reset}
          className="flex items-center gap-1.5 text-sm text-sixt-muted hover:text-white"
          aria-label="New conversation"
        >
          <RotateCcw size={14} /> New
        </button>
      </header>

      <main className="flex-1 space-y-4 overflow-y-auto pb-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
            <h2 className="text-4xl font-black uppercase leading-none">
              Burn the <span className="text-sixt-orange">funnel</span>
            </h2>
            <p className="text-sixt-muted">Renting a car is a conversation, not a form.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {chatSuggestions.map((s) => (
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
        <Composer onSend={send} disabled={busy} retryText={retryText} />
      </footer>
    </div>
  )
}
