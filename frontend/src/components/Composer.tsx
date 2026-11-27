import { ArrowUp } from 'lucide-react'
import { useState, type FormEvent } from 'react'

export function Composer({ onSend, disabled }: { onSend: (text: string) => void; disabled: boolean }) {
  const [text, setText] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t || disabled) return
    onSend(t)
    setText('')
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-sixt-card p-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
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
