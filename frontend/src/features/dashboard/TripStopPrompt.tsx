import { useEffect, useRef, useState } from 'react'
import { Camera, X } from 'lucide-react'
import { saveStopPhoto, type TripMemory } from './memoryAlbum'

export function TripStopPrompt({ stop, onSave, onDismiss }: {
  stop: TripMemory
  onSave: (photo: TripMemory) => void
  onDismiss: () => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { action.current?.focus() }, [])

  async function addPhoto(file?: File) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 25 * 1024 * 1024) {
      setError('Choose a JPG, PNG or WebP under 25 MB.')
      return
    }
    setError('')
    setSaving(true)
    try {
      onSave(await saveStopPhoto(file, stop))
    } catch {
      setError('Couldn’t save this photo. Check the image and available browser storage, then try again.')
      setSaving(false)
    }
  }

  return <section className="memory-notice" aria-label="Trip stop notification">
    <button className="memory-notice-close" type="button" onClick={onDismiss} aria-label="Dismiss notification"><X size={16} /></button>
    <small><i />Demo stop · {stop.location}</small>
    <h3>Keep this moment?</h3>
    <p>You’re parked. Add a photo to this trip’s memories.</p>
    {error && <p className="memory-error" role="alert">{error}</p>}
    <button type="button" ref={action} className="memory-save" disabled={saving} onClick={() => picker.current?.click()}>
      <Camera size={16} />{saving ? 'Saving…' : 'Add photo'}
    </button>
    <input ref={picker} type="file" hidden aria-label="Choose a trip photo" accept="image/jpeg,image/png,image/webp"
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void addPhoto(file) }} />
  </section>
}
