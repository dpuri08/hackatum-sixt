import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Pause, Play } from 'lucide-react'
import { glassMotion } from './glassMotion'
import { album } from './memoryAlbum'
import { MemoryGallery } from './MemoryGallery'

export function MemoriesTile() {
  const [open, setOpen] = useState(false)
  const [paused, setPaused] = useState(false)
  return (
    <section className="dash-tile memories-tile" aria-labelledby="memories-title">
      <div className="memories-reel" aria-hidden="true" data-paused={open || paused}>
        {[0, 1].map(copy => (
          <div className="memories-strip" key={copy}>
            {album.map(photo => <span key={photo.id}><img src={photo.src} alt="" /></span>)}
          </div>
        ))}
      </div>
      <div className="memories-invite">
        <h2 id="memories-title">Memories. <em>Yours.</em></h2>
        <button type="button" className="memories-enter dash-glass" aria-haspopup="dialog"
          onClick={() => setOpen(true)} {...glassMotion}>DIVE IN <ArrowUpRight size={16} /></button>
      </div>
      <button type="button" className="memories-pause" aria-label={paused ? 'Play filmstrip' : 'Pause filmstrip'}
        onClick={() => setPaused(!paused)}>{paused ? <Play size={14} /> : <Pause size={14} />}</button>
      {open && createPortal(<MemoryGallery onClose={() => setOpen(false)} />, document.body)}
    </section>
  )
}
