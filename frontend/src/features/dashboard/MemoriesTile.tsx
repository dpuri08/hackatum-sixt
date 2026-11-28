import { useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Pause, Play } from 'lucide-react'
import { glassMotion } from './glassMotion'
import { album } from './memoryAlbum'
import { MemoryGallery } from './MemoryGallery'

export function MemoriesTile() {
  const paintId = useId()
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
          onClick={() => setOpen(true)} {...glassMotion}>
          <svg className="memories-paint" viewBox="0 0 140 44" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={paintId} gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="128" y2="44">
                <stop stopColor="#ef781f" stopOpacity=".85" />
                <stop offset=".63" stopColor="#b74709" stopOpacity=".86" />
                <stop offset="1" stopColor="#f58931" stopOpacity=".77" />
              </linearGradient>
            </defs>
            <path d="M 137 1 C 110 8 68 9 28 9 C 1 9 1 34 24 34 C 58 34 101 35 121 34 Q 136 33 136 17"
              pathLength="1" fill="none" stroke={`url(#${paintId})`} strokeWidth="33" strokeLinecap="round" />
          </svg>
          DIVE IN <ArrowUpRight size={16} />
        </button>
      </div>
      <button type="button" className="memories-pause" aria-label={paused ? 'Play filmstrip' : 'Pause filmstrip'}
        onClick={() => setPaused(!paused)}>{paused ? <Play size={14} /> : <Pause size={14} />}</button>
      {open && createPortal(<MemoryGallery onClose={() => setOpen(false)} />, document.body)}
    </section>
  )
}
