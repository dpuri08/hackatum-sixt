import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Camera, CarFront, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { date, routeLabel } from './activity'
import { album, loadSavedPhotos, type TripMemory } from './memoryAlbum'
import { TripStopPrompt } from './TripStopPrompt'

const spreadSize = 5

function MemoryCaption({ photo }: { photo: TripMemory }) {
  return <span className="memory-caption">
    <time dateTime={photo.takenOn}>{date(photo.takenOn)}</time>
    <strong>{photo.location}</strong>
    <span className="memory-route">{routeLabel(photo.rental)}</span>
    <span className="memory-car"><CarFront size={15} />Trip rental · {photo.rental.model}</span>
  </span>
}

export function MemoryGallery({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const demo = useRef<HTMLButtonElement>(null)
  const lastPhoto = useRef<string | null>(null)
  const closing = useRef(false)
  const [saved, setSaved] = useState<TripMemory[]>([])
  const [spread, setSpread] = useState(0)
  const [selected, setSelected] = useState<TripMemory | null>(null)
  const [prompt, setPrompt] = useState(false)
  const [status, setStatus] = useState('')
  const photos = [...album, ...saved]
  const spreads = Math.ceil(photos.length / spreadSize)
  const visible = photos.slice(spread * spreadSize, (spread + 1) * spreadSize)
  const stop = album.find(photo => photo.id === 'marienplatz')

  useLayoutEffect(() => {
    const element = dialog.current!
    const trigger = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    let active = true
    loadSavedPhotos().then(loaded => {
      if (active) setSaved(current => [...loaded, ...current.filter(photo => !loaded.some(item => item.id === photo.id))])
    }).catch(() => { if (active) setStatus('Photos saved on this device are unavailable.') })
    return () => { active = false }
  }, [])
  useLayoutEffect(() => {
    if (selected) {
      lastPhoto.current = selected.id
      back.current?.focus({ preventScroll: true })
    } else if (lastPhoto.current) {
      dialog.current?.querySelector<HTMLButtonElement>('[data-photo-id="' + lastPhoto.current + '"]')?.focus({ preventScroll: true })
      lastPhoto.current = null
    }
  }, [selected])

  function closeGallery() {
    if (closing.current) return
    closing.current = true
    const element = dialog.current
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose()
    element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(onClose, onClose)
  }
  function dismissPrompt() {
    setPrompt(false)
    demo.current?.focus()
  }

  return <dialog className="drive-dialog memory-gallery" ref={dialog} aria-labelledby="memory-gallery-title"
    onCancel={event => {
      event.preventDefault()
      if (prompt) dismissPrompt()
      else if (selected) setSelected(null)
      else closeGallery()
    }}>
    <div className="memory-room">
      <header className="memory-header">
        <h2 id="memory-gallery-title">Alex’s <em>memories.</em></h2>
        <button className="memory-round" type="button" aria-label="Close memories" onClick={closeGallery}><X size={21} /></button>
      </header>
      {selected ? <figure className="memory-enlarged" key={selected.id}>
        <img src={selected.src} alt={selected.alt} />
        <figcaption><MemoryCaption photo={selected} /></figcaption>
      </figure> : <div className="memory-wall" key={spread} data-count={visible.length}>
        {visible.map(photo => <button type="button" key={photo.id} className="memory-print" data-photo-id={photo.id}
          aria-label={'Open photo at ' + photo.location + ', ' + date(photo.takenOn)}
          aria-describedby={'caption-' + photo.id} onClick={() => { setPrompt(false); setSelected(photo) }}>
          <span className="memory-picture"><img src={photo.src} alt={photo.alt} />
            <span className="memory-overlay" id={'caption-' + photo.id}><MemoryCaption photo={photo} /></span>
          </span>
        </button>)}
      </div>}
      <footer className="memory-toolbar">
        {selected ? <button type="button" ref={back} className="memory-text-btn" onClick={() => setSelected(null)}>
          <ArrowLeft size={16} />All memories
        </button> : <span className="memory-total">{photos.length} photographs</span>}
        <span className="memory-status" role="status">{status}</span>
        {!selected && spreads > 1 && <nav aria-label="Gallery pages" className="memory-pages">
          <button type="button" aria-label="Previous page" disabled={spread === 0} onClick={() => setSpread(spread - 1)}><ChevronLeft size={17} /></button>
          <span>{spread + 1} / {spreads}</span>
          <button type="button" aria-label="Next page" disabled={spread === spreads - 1} onClick={() => setSpread(spread + 1)}><ChevronRight size={17} /></button>
        </nav>}
        {!selected && stop && <button type="button" ref={demo} className="memory-stop-btn"
          aria-expanded={prompt} onClick={() => setPrompt(!prompt)}><span className="memory-stop-icon"><Camera size={20} aria-hidden="true" /></span>Trip stop demo<ArrowRight size={17} aria-hidden="true" /></button>}
      </footer>
      {prompt && stop && <TripStopPrompt stop={stop} onDismiss={dismissPrompt} onSave={photo => {
        setSaved(current => [...current, photo])
        setSpread(Math.floor(photos.length / spreadSize))
        setPrompt(false)
        setStatus('Photo saved on this device.')
        setSelected(photo)
      }} />}
    </div>
  </dialog>
}
