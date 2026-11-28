export const tripSuggestions = [
  { label: 'Airport pickup', prompt: 'I need a car for an airport pickup.' },
  { label: 'Ski weekend', prompt: "I'm planning a ski weekend, which car do you recommend?" },
] as const satisfies ReadonlyArray<{ label: string; prompt: string }>

export const chatSuggestions = [
  "What's coming up on my calendar? Do I need a car?",
  'I need a car at Munich Airport tomorrow 10:00 for 3 days',
  'Ski trip to Innsbruck with 4 people and skis',
] as const
