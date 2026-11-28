import { ArrowUp } from 'lucide-react'
import { useState, type FormEvent } from 'react'

type ComposerProps = {
  onSend: (text: string) => void
  disabled: boolean
  retryText?: string
}

export function Composer({ onSend, disabled, retryText = '' }: ComposerProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? retryText

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t || disabled) return
    onSend(t)
    setDraft(null)
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-sixt-card p-2">
      <input
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Where are you heading?"
        className="flex-1 bg-transparent px-3 py-2 outline-none placeholder:text-sixt-muted"
        autoFocus
      />
      <button
        type="submit"
        disabled={disabled || !text.trim()}
        aria-label="Send"
        className="grid size-9 place-items-center rounded-xl bg-sixt-orange text-white transition disabled:opacity-30"
      >
        <ArrowUp size={18} />
      </button>
    </form>
  )
}
