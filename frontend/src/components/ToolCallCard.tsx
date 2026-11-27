import { CheckCircle2, ChevronRight, Loader2, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { ToolCall } from '../store/chat'

/** Collapsible row showing one tool the agent called (SIXT MCP or mock) and its raw result. */
export function ToolCallCard({ call }: { call: ToolCall }) {
  const [open, setOpen] = useState(false)
  const pending = call.result === undefined

  return (
    <div className="rounded-lg border border-white/10 bg-sixt-card text-xs">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sixt-muted hover:text-white"
      >
        <ChevronRight size={14} className={open ? 'rotate-90 transition' : 'transition'} />
        <Wrench size={14} />
        <span className="font-mono">{call.name}</span>
        <span className="ml-auto">
          {pending ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <CheckCircle2 size={14} className="text-sixt-orange" />
          )}
        </span>
      </button>
      {open && (
        <div className="space-y-2 border-t border-white/10 px-3 py-2 font-mono">
          <pre className="overflow-x-auto whitespace-pre-wrap text-sixt-muted">
            {JSON.stringify(call.arguments, null, 2)}
          </pre>
          {!pending && (
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-white/80">
              {JSON.stringify(call.result, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}
