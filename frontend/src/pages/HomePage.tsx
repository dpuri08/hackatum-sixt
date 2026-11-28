import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { IdeaCloud } from '../components/IdeaCloud'
import { HeroIntro } from '../components/home/HeroIntro'
import { HeroVisual } from '../components/home/HeroVisual'
import { PromptBar } from '../components/home/PromptBar'
import { SuggestionChips } from '../components/home/SuggestionChips'
import { SiteHeader } from '../components/layout/SiteHeader'
import { TripFeedback } from '../components/bookings/TripFeedback'
import { useBookings } from '../store/bookings'
import { useChat } from '../store/chat'

export default function HomePage() {
  const { send, busy, view, pendingText, error, retry, reset, patchTrip, select, handoff, confirmCancel } = useChat()
  const started = Boolean(view)
  const tripToRate = useBookings((s) => s.bookings.find((b) => b.feedback_due))
  const [engaged, setEngaged] = useState(started)
  const [exploring, setExploring] = useState(started)
  const [revealed, setRevealed] = useState(false)
  const [resetError, setResetError] = useState('')
  const [draftKey, setDraftKey] = useState(0)
  const contentRef = useRef<HTMLDivElement>(null)
  const promptSlotRef = useRef<HTMLDivElement>(null)
  const visualSlotRef = useRef<HTMLDivElement>(null)
  const engage = useCallback((active: boolean) => {
    if (active) setEngaged(true)
  }, [])

  useEffect(() => {
    if (!exploring) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => setRevealed(true), reduced ? 0 : 1300)
    return () => window.clearTimeout(timer)
  }, [exploring])

  useLayoutEffect(() => {
    const content = contentRef.current
    const promptSlot = promptSlotRef.current
    const visualSlot = visualSlotRef.current
    if (!content || !promptSlot || !visualSlot) return
    const measure = () => {
      const promptRect = promptSlot.getBoundingClientRect()
      const visualRect = visualSlot.getBoundingClientRect()
      promptSlot.style.setProperty('--prompt-left', `${promptRect.left}px`)
      promptSlot.style.setProperty('--prompt-top', `${promptRect.top}px`)
      visualSlot.style.setProperty('--visual-left', `${visualRect.left}px`)
      visualSlot.style.setProperty('--visual-top', `${visualRect.top}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    observer.observe(promptSlot)
    observer.observe(visualSlot)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure)
    }
  }, [])

  function startChat(value: string) {
    const prompt = value.trim()
    if (!prompt || useChat.getState().busy) return
    setEngaged(true)
    setExploring(true)
    void send(prompt)
  }

  async function close() {
    if (busy) return
    setResetError('')
    try {
      await reset()
      setRevealed(false)
      setExploring(false)
      setEngaged(false)
      setDraftKey((key) => key + 1)
    } catch {
      setResetError('Could not reset the conversation. Please try again.')
    }
  }

  const lastCustomer = view?.messages.findLast((m) => m.role === 'customer')?.text ?? ''

  return (
    <div className={`orbit-page relative isolate flex min-h-dvh flex-col overflow-hidden bg-ink text-white${engaged ? ' orbit-page--engaged' : ''}${exploring ? ' orbit-page--exploring' : ''}`}>
      <SiteHeader />
      <main className="orbit-main">
        <div ref={contentRef} className="orbit-content">
          <div className="orbit-intro" inert={engaged}>
            {tripToRate && <div className="orbit-trip-check"><TripFeedback booking={tripToRate} compact /></div>}
            <HeroIntro />
          </div>
          <div ref={promptSlotRef} className="orbit-prompt-slot">
            <PromptBar
              key={draftKey}
              onSend={startChat}
              onEngagementChange={engage}
              engaged={engaged}
              onMicrophoneClick={(alreadyEngaged) => {
                setEngaged(true)
                if (alreadyEngaged) setExploring(true)
              }}
              busy={busy}
            >
              <div className="orbit-conversation-panel" inert={!engaged} aria-hidden={!engaged}>
                <div className="orbit-conversation-toolbar">
                  <span>{busy ? 'Connecting your ideas…' : exploring ? 'Keep exploring. Tell us more.' : 'YOUR JOURNEY STARTS HERE'}</span>
                  <button type="button" disabled={busy} onClick={() => void close()} aria-label={started ? 'New conversation' : 'Back to home'}>
                    {started ? <RotateCcw size={14} /> : <X size={16} />}
                    {started ? 'New conversation' : 'Close'}
                  </button>
                </div>
                {resetError && <p role="alert" className="text-sm text-red-400">{resetError}</p>}
              </div>
            </PromptBar>
          </div>
          <div className="orbit-suggestions" inert={engaged}><SuggestionChips onSelect={startChat} disabled={busy} /></div>
        </div>
        <div ref={visualSlotRef} className="orbit-visual-slot"><HeroVisual docked={engaged} hidden={exploring} /></div>
        {exploring && revealed && <IdeaCloud
          key={view?.conversation_id ?? 'listening'}
          view={view}
          busy={busy}
          error={error}
          prompt={pendingText || lastCustomer}
          onRetry={retry ? () => void retry() : undefined}
          onPatch={(patch) => void patchTrip(patch)}
          onSelect={select}
          onConfirm={() => void handoff()}
          onSend={(text) => void send(text)}
          onConfirmCancel={() => void confirmCancel()}
        />}
      </main>
    </div>
  )
}