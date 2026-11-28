import family from '../../assets/dashboard/memories/family.webp'
import marienplatz from '../../assets/dashboard/memories/marienplatz.webp'
import overlook from '../../assets/dashboard/memories/overlook.webp'
import copilot from '../../assets/dashboard/memories/copilot.webp'
import coffee from '../../assets/dashboard/memories/coffee.webp'
import { rentals } from './activity'
import type { MemoryFrame, Rental } from './activity'

const photographs: Record<MemoryFrame, { src: string; alt: string }> = {
  family: { src: family, alt: 'Alex and his family laughing together beside a limestone cliff' },
  marienplatz: { src: marienplatz, alt: 'Alex outside the Neues Rathaus on a sunny afternoon' },
  overlook: { src: overlook, alt: 'Alex and his partner sitting on a car bonnet above the lake' },
  copilot: { src: copilot, alt: 'A golden retriever nuzzling Alex in the parked car' },
  coffee: { src: coffee, alt: 'Alex with a takeaway coffee at a mountain overlook' },
}

export type TripMemory = {
  id: string
  src: string
  alt: string
  location: string
  takenOn: string
  rental: Rental
}

export const album = rentals.flatMap(rental => (rental.memories ?? []).map(moment => ({
  id: moment.frame, ...photographs[moment.frame], location: moment.location, takenOn: moment.takenOn, rental,
}))).sort((a, b) => Object.keys(photographs).indexOf(a.id) - Object.keys(photographs).indexOf(b.id))

type SavedPhoto = Pick<TripMemory, 'id' | 'src' | 'location' | 'takenOn'> & { rentalStart: string; savedAt: number }

async function albumStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('sixt-demo-memories', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('photos', mode)
      const request = action(transaction.objectStore('photos'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export async function loadSavedPhotos(): Promise<TripMemory[]> {
  const photos: SavedPhoto[] = await albumStore('readonly', store => store.getAll())
  return photos.sort((a, b) => a.savedAt - b.savedAt).flatMap(photo => {
    const rental = rentals.find(item => item.start === photo.rentalStart)
    return rental ? [{ ...photo, rental, alt: 'Your photo from ' + photo.location }] : []
  })
}

export async function saveStopPhoto(file: File, stop: TripMemory): Promise<TripMemory> {
  const source = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = source
    await img.decode()
    const scale = Math.min(1, 1680 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image conversion unavailable')
    context.drawImage(img, 0, 0, canvas.width, canvas.height)
    const photo: SavedPhoto = {
      id: crypto.randomUUID(), src: canvas.toDataURL('image/webp', .86), savedAt: Date.now(),
      rentalStart: stop.rental.start, location: stop.location, takenOn: stop.takenOn,
    }
    await albumStore('readwrite', store => store.add(photo))
    return { ...photo, rental: stop.rental, alt: 'Your photo from ' + photo.location }
  } finally {
    URL.revokeObjectURL(source)
  }
}
