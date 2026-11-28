// The pinned browser build ships its WebGL worker in the same distribution.
const cdn = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.1/dist/'
const styleUrl = 'https://tiles.openfreemap.org/styles/positron'
const region = [[5.5, 47.1], [17.15, 55.15]]
const emptyRoute = { type: 'FeatureCollection', features: [] }
const metresPerPixel = 2000 / (96 / 2.54) // Two kilometres per CSS centimetre at default browser zoom.
const earthCircumference = 40075016.686
let engine

function loadAsset(element, url) {
  return new Promise((resolve, reject) => {
    element.onload = resolve
    element.onerror = () => {
      element.remove()
      reject(new Error('Map library unavailable'))
    }
    if (element.tagName === 'LINK') {
      element.rel = 'stylesheet'
      element.href = url
    } else {
      element.src = url
      element.async = true
    }
    document.head.append(element)
  })
}

function loadEngine() {
  if (!engine) {
    engine = Promise.all([
      loadAsset(document.createElement('link'), cdn + 'maplibre-gl.css'),
      loadAsset(document.createElement('script'), cdn + 'maplibre-gl.js'),
    ]).then(() => window.maplibregl).catch(error => {
      engine = undefined
      throw error
    })
  }
  return engine
}

// A style supplied as an object has no server URL for resolving relative resources.
function resolveStyleUrl(value, base) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value
  return new URL(value, base).href.replaceAll('%7B', '{').replaceAll('%7D', '}')
}

async function loadStyle(signal) {
  const response = await fetch(styleUrl, { signal })
  if (!response.ok) throw new Error('Map style unavailable')
  const style = await response.json()
  const base = response.url || styleUrl
  if (style.glyphs) style.glyphs = resolveStyleUrl(style.glyphs, base)
  if (typeof style.sprite === 'string') style.sprite = resolveStyleUrl(style.sprite, base)
  else if (Array.isArray(style.sprite)) {
    for (const sprite of style.sprite) sprite.url = resolveStyleUrl(sprite.url, base)
  }
  for (const source of Object.values(style.sources)) {
    if (source.url) source.url = resolveStyleUrl(source.url, base)
    if (source.tiles) source.tiles = source.tiles.map(url => resolveStyleUrl(url, base))
  }
  style.layers = style.layers.filter(layer => !['poi', 'housenumber'].includes(layer['source-layer']))
  for (const layer of style.layers) {
    // In the regional view the four interactive city labels take precedence.
    if (layer['source-layer'] === 'place' && /city|town/i.test(layer.id)) {
      layer.minzoom = Math.max(layer.minzoom ?? 0, 7)
    }
    layer.paint ??= {}
    if (layer.type === 'background') layer.paint['background-color'] = '#eeeee8'
    if (layer.type === 'fill' && layer['source-layer'] === 'water') layer.paint['fill-color'] = '#b8cdd1'
    if (layer.type === 'fill' && layer['source-layer'] === 'park') layer.paint['fill-color'] = '#cdd7c3'
  }
  style.sources['rental-route'] = { type: 'geojson', data: emptyRoute }
  const index = style.layers.findIndex(layer => layer.type === 'symbol')
  style.layers.splice(index < 0 ? style.layers.length : index, 0, {
    id: 'rental-drive', type: 'line', source: 'rental-route',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#e35c13', 'line-width': 3 },
  })
  return style
}

export async function createRentalMap(container, cities, select, signal, onAvailability) {
  const [gl, style] = await Promise.all([loadEngine(), loadStyle(signal)])
  signal.throwIfAborted()
  const map = new gl.Map({
    container, style, bounds: region, fitBoundsOptions: { padding: 21 },
    maxBounds: [[-0.5, 45], [23, 57.2]],
    dragRotate: false, scrollZoom: false, doubleClickZoom: false, boxZoom: false,
    touchZoomRotate: false, touchPitch: false, keyboard: false, attributionControl: { compact: true }, renderWorldCopies: false,
  })
  const stage = container.parentElement.querySelector('.atlas-stage')
  let currentCity = null
  let currentRoute
  let ready = false

  const pins = cities.map(city => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'atlas-pin'
    button.setAttribute('role', 'button')
    button.setAttribute('aria-label', 'Explore ' + city.city)
    button.dataset.city = city.city
    const name = document.createElement('span')
    name.textContent = city.city
    button.append(name)
    button.onclick = () => select(city)
    return new gl.Marker({ element: button }).setLngLat(city.location).addTo(map)
  })

  function camera(duration) {
    map.resize()
    const top = stage.offsetTop
    const bottom = container.clientHeight - top - stage.offsetHeight
    container.style.setProperty('--atlas-bottom', bottom + 'px')
    if (!currentCity) {
      map.fitBounds(region, { padding: 21, duration, linear: true })
      return
    }
    const focus = currentRoute
      ? currentRoute.reduce((bounds, point) => bounds.extend(point), new gl.LngLatBounds()).getCenter()
      : gl.LngLat.convert(currentCity.location)
    const zoom = Math.log2(earthCircumference * Math.cos(focus.lat * Math.PI / 180) / (512 * metresPerPixel))
    map.easeTo({ center: focus, zoom, offset: [0, (top - bottom) / 2], duration })
  }

  function paintRoute() {
    if (!ready) return
    map.getSource('rental-route').setData(currentRoute
      ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: currentRoute } }
      : emptyRoute)
  }

  const baseSource = Object.keys(style.sources).find(id => style.sources[id].type === 'vector')
  function checkFirstFrame() {
    // A failed TileJSON request can leave a loaded style displaying only its background.
    ready = map.queryRenderedFeatures().some(feature => feature.source === baseSource)
    if (ready) {
      map.off('idle', checkFirstFrame)
      paintRoute()
    }
    onAvailability(ready)
  }
  map.on('idle', checkFirstFrame)
  const observer = new ResizeObserver(() => {
    if (!map.isMoving()) camera(0)
  })
  observer.observe(container)
  return {
    show(city, route) {
      const moved = city !== currentCity
      if (!moved && currentRoute === route) return
      currentCity = city
      const routeChanged = currentRoute !== route
      currentRoute = route
      paintRoute()
      for (const pin of pins) pin.getElement().hidden = Boolean(city)
      if (moved || routeChanged) {
        map.dragPan.disable()
        camera(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 760)
        if (!city) {
          if (map.isMoving()) map.once('moveend', () => { if (!currentCity) map.dragPan.enable() })
          else map.dragPan.enable()
        }
      }
    },
    focus(name) {
      pins.find(pin => pin.getElement().dataset.city === name)?.getElement().focus({ preventScroll: true })
    },
    remove() {
      observer.disconnect()
      map.remove()
    },
  }
}
