import { useNavigate } from 'react-router-dom'
import { HeroIntro } from '../components/home/HeroIntro'
import { HeroVisual } from '../components/home/HeroVisual'
import { PromptBar } from '../components/home/PromptBar'
import { SuggestionChips } from '../components/home/SuggestionChips'
import { SiteHeader } from '../components/layout/SiteHeader'
import { useChat } from '../store/chat'

export default function HomePage() {
  const navigate = useNavigate()
  const send = useChat((state) => state.send)
  const busy = useChat((state) => state.busy)

  function startChat(value: string) {
    const prompt = value.trim()
    if (!prompt || useChat.getState().busy) return
    void send(prompt)
    void navigate('/chat')
  }

  return (
    <div className="orbit-page relative isolate flex min-h-dvh flex-col overflow-hidden bg-ink text-white">
      <SiteHeader />
      <main className="orbit-main">
        <div className="orbit-content">
          <HeroIntro />
          <PromptBar onSend={startChat} busy={busy} />
          <SuggestionChips onSelect={startChat} disabled={busy} />
        </div>
        <HeroVisual />
      </main>
    </div>
  )
}
