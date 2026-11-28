import { tripSuggestions } from '../../lib/suggestions'

type SuggestionChipsProps = {
  onSelect: (prompt: string) => void
  disabled: boolean
}

export function SuggestionChips({ onSelect, disabled }: SuggestionChipsProps) {
  return (
    <div role="group" aria-label="Trip suggestions" className="orbit-enter orbit-chips">
      {tripSuggestions.map(({ label, prompt }) => (
        <button
          key={label}
          type="button"
          className="orbit-chip"
          disabled={disabled}
          onClick={() => onSelect(prompt)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
