import { useEffect, useRef } from 'react'
import { useOrbitStore, type OrbitMood } from './orbitStore'
import './orbit-fx.css'

type RGB = readonly [number, number, number]

const FX = {
  parallax: 0, // keep the car plate still; the orbit and light effects remain animated
  breathe: 0,
  breathePeriod: 5.6, // s
  sweepPeriod: 8, // s between two light sweeps
  sweepLength: 2.6, // s, duration of one sweep
  particles: { desktop: 120, mobile: 52 },
  frostTintMax: 0.24, // opacity of the cold grade in "ski" mood
}

/** Per-mood targets. Everything eases toward them, nothing snaps. */
const MOODS: Record<OrbitMood, { warm: number; cool: number; frost: number }> = {
  neutral: { warm: 1, cool: 0.55, frost: 0 },
  airport: { warm: 1.25, cool: 0.4, frost: 0 },
  ski: { warm: 0.5, cool: 1.5, frost: 1 },
}

const TAU = Math.PI * 2
const ORANGE: RGB = [255, 90, 0]
const AMBER: RGB = [255, 123, 28]
const FROST: RGB = [143, 227, 255]
const WHITE: RGB = [255, 244, 232]

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
/** Frame-rate independent easing. */
const damp = (cur: number, target: number, k: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-k * dt))
const smooth = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const css = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`

const keywordMood = (text: string): OrbitMood => {
  if (/ski|snow|neige|winter|hiver/i.test(text)) return 'ski'
  if (/airport|a[ée]roport|flight/i.test(text)) return 'airport'
  return 'neutral'
}

interface Dust {
  x: number
  y: number
  z: number
  size: number
  phase: number
}

const rnd = Math.random
const makeDust = (n: number): Dust[] =>
  Array.from({ length: n }, () => ({ x: rnd(), y: rnd(), z: 0.2 + rnd() * 0.8, size: 0.5 + rnd() * 1.1, phase: rnd() * TAU }))

interface Props {
  /** Global strength of every effect: 0 = still image, 1 = default, up to ~1.5. */
  intensity?: number
}

/**
 * Place it as the LAST child of `.orbit-visual`; it adds ambient light and dust.
 */
export default function OrbitScene({ intensity = 1 }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const warmRef = useRef<HTMLDivElement>(null)
  const coolRef = useRef<HTMLDivElement>(null)
  const floorRef = useRef<HTMLDivElement>(null)
  const frostRef = useRef<HTMLDivElement>(null)
  const sweepRef = useRef<HTMLDivElement>(null)
  const sweepWarmRef = useRef<HTMLElement>(null)
  const sweepFrostRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const root = rootRef.current
    const cv = canvasRef.current
    const host = root?.parentElement
    const ctx = cv?.getContext('2d')
    if (!root || !cv || !host || !ctx) return

    const I = clamp(intensity, 0, 2)
    const warm = warmRef.current
    const cool = coolRef.current
    const floor = floorRef.current
    const frostTint = frostRef.current
    const sweep = sweepRef.current
    const sweepWarm = sweepWarmRef.current
    const sweepFrost = sweepFrostRef.current
    /* ───── layout: map plate coordinates to container pixels ───── */
    const view = { w: 1, h: 1, dpr: 1, ox: 0, oy: 0, dw: 1, dh: 1, desktop: true }
    const desktopMq = window.matchMedia('(min-width: 64rem)')
    let resizeTimer = 0
    let bufferReady = false

    const layout = () => {
      const { width: w, height: h } = host.getBoundingClientRect()
      if (!w || !h) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      view.w = w
      view.h = h
      view.dpr = dpr
      view.desktop = desktopMq.matches
      // Stretch the existing surface during the transition instead of clearing
      // and reallocating it on every ResizeObserver notification.
      window.clearTimeout(resizeTimer)
      const commitSize = () => {
        const width = Math.round(w * dpr)
        const height = Math.round(h * dpr)
        if (cv.width !== width) cv.width = width
        if (cv.height !== height) cv.height = height
        bufferReady = true
        // Restore cleared pixels immediately without advancing the animation.
        frame(0, running ? last / 1000 : 0)
      }
      if (!bufferReady || reducedMq.matches) commitSize()
      else resizeTimer = window.setTimeout(commitSize, 160)

      view.dw = w
      view.dh = h
      view.ox = 0
      view.oy = 0
      if (sweep) {
        Object.assign(sweep.style, {
          left: `${view.ox + view.dw * 0.08}px`,
          top: `${view.oy + view.dh * 0.27}px`,
          width: `${view.dw * 0.84}px`,
          height: `${view.dh * 0.48}px`,
        })
      }
    }

    /* ───── scene state ───── */
    const S = { warm: 1, cool: 0.55, frost: 0, talk: 0, type: 0 }
    const spring = { x: 0, y: 0, vx: 0, vy: 0 }
    const pointer = { x: 0, y: 0, active: false }
    const total = (window.matchMedia('(pointer: coarse)').matches ? FX.particles.mobile : FX.particles.desktop) * clamp(I, 0.3, 1.5)
    const dust = makeDust(Math.round(total))
    let sweepT = FX.sweepPeriod - 0.8 // first sweep shortly after load
    let burst = 0
    let quality = 1
    let ema = 0

    const frame = (dt: number, t: number) => {
      const st = useOrbitStore.getState()
      const m = MOODS[st.mood]
      const typing = st.typing ? 1 : 0

      burst = Math.max(0, burst - dt * 0.8)
      S.warm = damp(S.warm, m.warm * (1 + 0.15 * typing), 2.2, dt)
      S.cool = damp(S.cool, m.cool, 2.2, dt)
      S.frost = damp(S.frost, m.frost, 1.8, dt)
      S.talk = damp(S.talk, st.speaking ? 1 : 0, 4, dt)
      S.type = damp(S.type, typing, 3, dt)

      /* pointer → under-damped spring (slight overshoot = premium feel) */
      const tx = pointer.active ? pointer.x : Math.sin(t * 0.23) * 0.5
      const ty = pointer.active ? pointer.y : Math.cos(t * 0.19) * 0.35
      spring.vx += ((tx - spring.x) * 34 - spring.vx * 8.5) * dt
      spring.vy += ((ty - spring.y) * 34 - spring.vy * 8.5) * dt
      spring.x += spring.vx * dt
      spring.y += spring.vy * dt

      const breathe = Math.sin((t * TAU) / FX.breathePeriod)
      const shx = -spring.x * FX.parallax * I
      const shy = -spring.y * FX.parallax * 0.6 * I + breathe * FX.breathe * I

      sweepT += dt * (1 + 0.6 * S.talk + burst * 2)
      const level = 0.65 + 0.35 * Math.sin(t * 6.1) * Math.sin(t * 2.3 + 1)
      const glow = (0.9 + 0.1 * Math.sin(t * 0.9)) * (1 + 0.25 * S.talk * level + 0.12 * S.type + burst * 0.3)

      /* ───── DOM layers (opacity + translate only) ───── */
      const place = (el: HTMLElement | null, depth: number, opacity: number) => {
        if (!el) return
        el.style.opacity = String(clamp(opacity))
        el.style.translate = `${(-spring.x * FX.parallax * depth * I).toFixed(2)}px ${(-spring.y * FX.parallax * 0.6 * depth * I).toFixed(2)}px`
      }
      place(warm, 0.4, 0.85 * S.warm * glow * I)
      place(cool, 0.25, 0.8 * S.cool * (0.92 + 0.08 * Math.sin(t * 0.7 + 2)) * I)
      place(floor, 0.75, (0.55 + 0.2 * Math.sin(t * 1.1 + 1.2) + 0.3 * S.talk * level) * S.warm * I)
      if (frostTint) frostTint.style.opacity = String(S.frost * FX.frostTintMax * I)
      if (sweep) {
        const u = (sweepT % FX.sweepPeriod) / FX.sweepLength
        if (u < 1) {
          const e = u * u * (3 - 2 * u)
          sweep.style.opacity = String(Math.sin(Math.PI * u) * 0.9 * I)
          sweep.style.translate = `${shx.toFixed(2)}px ${shy.toFixed(2)}px`
          const band = `translateX(${(-60 + 53.3 * e).toFixed(2)}%)`
          if (sweepWarm) sweepWarm.style.transform = band
          if (sweepFrost) sweepFrost.style.transform = band
        } else {
          sweep.style.opacity = '0'
        }
        if (sweepWarm) sweepWarm.style.opacity = String(1 - S.frost)
        if (sweepFrost) sweepFrost.style.opacity = String(S.frost)
      }

      /* ───── canvas ───── */
      const { w, h } = view
      /* keep the text column clean: particles fade out toward the left edge on desktop */
      const edge = view.desktop ? (x: number) => smooth(0.02, 0.32, x / w) : () => 1

      const col = mix(mix(ORANGE, AMBER, 0.5 + 0.5 * Math.sin(t * 0.6)), FROST, S.frost * 0.85)
      const hot = mix(col, WHITE, 0.55)
      const power = I * (1 + 0.2 * S.talk)

      ctx.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineCap = 'round'

      /* dust: slow rising motes, they fall like snow in ski mood */
      const vy = -0.012 + S.frost * 0.03
      ctx.fillStyle = css(hot)
      let i = 0
      const nDust = Math.ceil(dust.length * quality)
      for (const d of dust) {
        if (i++ >= nDust) break
        d.y += dt * vy * (0.5 + d.z)
        d.x += dt * 0.004 * Math.sin(t * 0.3 + d.phase)
        d.x -= Math.floor(d.x)
        d.y -= Math.floor(d.y)
        const x = d.x * w + shx * d.z * 0.9
        const y = d.y * h + shy * d.z * 0.9
        ctx.globalAlpha = clamp((0.2 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.6 + d.phase))) * d.z * edge(x) * power)
        ctx.beginPath()
        ctx.arc(x, y, d.size * (0.7 + d.z * 0.6), 0, TAU)
        ctx.fill()
      }

      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }

    /* ───── loop: paused when hidden, off-screen or with reduced motion ───── */
    let raf = 0
    let last = 0
    let running = false
    let inView = true
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)')

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const raw = (now - last) / 1000
      last = now
      const dt = Math.min(0.05, raw)
      /* adaptive quality: thin the particles out if the device struggles */
      if (raw < 0.2) ema = ema ? ema * 0.95 + raw * 0.05 : raw
      if (ema > 0.024 && quality > 0.4) {
        quality -= 0.1
        ema = 0.016
      }
      frame(dt, now / 1000)
    }
    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }
    const sync = () => {
      const animate = inView && !document.hidden && !reducedMq.matches && I > 0.01
      if (animate && !running) {
        running = true
        last = performance.now()
        raf = requestAnimationFrame(loop)
      } else if (!animate) {
        stop()
        /* a calm still frame instead of an animation */
        if (inView && (reducedMq.matches || I <= 0.01)) frame(0, 0)
      }
    }

    /* ───── inputs ───── */
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      pointer.active = true
      pointer.x = (e.clientX / window.innerWidth - 0.5) * 2
      pointer.y = (e.clientY / window.innerHeight - 0.5) * 2
    }
    const onLeave = () => {
      pointer.active = false
      hover = 'neutral'
      applyMood()
    }

    /* Delegation on the existing markup (.orbit-chip, .orbit-input, .orbit-speak): HomePage needs no edit. */
    let hover: OrbitMood = 'neutral'
    let typed: OrbitMood = 'neutral'
    let typingTimer = 0
    const applyMood = () => {
      const next = hover !== 'neutral' ? hover : typed
      if (useOrbitStore.getState().mood !== next) useOrbitStore.getState().setMood(next)
    }
    const targetEl = (e: Event) => (e.target instanceof Element ? e.target : null)
    const chipMood = (el: Element | null): OrbitMood => keywordMood(el?.closest('.orbit-chip')?.textContent ?? '')
    const onOver = (e: Event) => {
      hover = chipMood(targetEl(e))
      applyMood()
    }
    const onFocusOut = () => {
      hover = 'neutral'
      applyMood()
    }
    const onClick = (e: MouseEvent) => {
      if (targetEl(e)?.closest('.orbit-chip, .orbit-send')) useOrbitStore.getState().fire()
    }
    const onInput = (e: Event) => {
      const el = targetEl(e)
      if (!el?.matches('.orbit-input')) return
      const value = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : ''
      typed = keywordMood(value)
      useOrbitStore.getState().setTyping(value.length > 0)
      window.clearTimeout(typingTimer)
      typingTimer = window.setTimeout(() => useOrbitStore.getState().setTyping(false), 1400)
      applyMood()
    }
    const syncSpeaking = () => {
      const on = !!document.querySelector('.orbit-listening')
      if (useOrbitStore.getState().speaking !== on) useOrbitStore.getState().setSpeaking(on)
    }

    const unsubscribe = useOrbitStore.subscribe((s, prev) => {
      if (s.pulse !== prev.pulse) {
        burst = 1
        sweepT = 0
      }
    })
    const observer = new MutationObserver(syncSpeaking)
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] })
    syncSpeaking()

    const resize = new ResizeObserver(() => {
      layout()
      if (!running) sync()
    })
    const visibility = new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting)
      sync()
    })

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    document.addEventListener('pointerover', onOver)
    document.addEventListener('focusin', onOver)
    document.addEventListener('focusout', onFocusOut)
    document.addEventListener('click', onClick)
    document.addEventListener('input', onInput)
    document.addEventListener('visibilitychange', sync)
    reducedMq.addEventListener('change', sync)
    desktopMq.addEventListener('change', layout)
    resize.observe(host)
    visibility.observe(host)
    layout()
    sync()

    return () => {
      stop()
      window.clearTimeout(resizeTimer)
      window.clearTimeout(typingTimer)
      unsubscribe()
      observer.disconnect()
      resize.disconnect()
      visibility.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('focusin', onOver)
      document.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('click', onClick)
      document.removeEventListener('input', onInput)
      document.removeEventListener('visibilitychange', sync)
      reducedMq.removeEventListener('change', sync)
      desktopMq.removeEventListener('change', layout)
      const store = useOrbitStore.getState()
      store.setMood('neutral')
      store.setTyping(false)
      store.setSpeaking(false)
    }
  }, [intensity])

  return (
    <div ref={rootRef} className="orbit-fx" aria-hidden="true">
      <div ref={warmRef} className="orbit-fx__layer orbit-fx__warm" />
      <div ref={coolRef} className="orbit-fx__layer orbit-fx__cool" />
      <div ref={floorRef} className="orbit-fx__layer orbit-fx__floor" />
      <div ref={frostRef} className="orbit-fx__layer orbit-fx__frost" />
      <div ref={sweepRef} className="orbit-fx__sweep">
        <i ref={sweepWarmRef} className="is-warm" />
        <i ref={sweepFrostRef} className="is-frost" />
      </div>
      <canvas ref={canvasRef} className="orbit-fx__canvas" />
    </div>
  )
}
