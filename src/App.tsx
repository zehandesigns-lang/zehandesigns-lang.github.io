import { useEffect, useRef, useState } from 'react'
import { getRecipient } from './recipients'
import './fonts.css'
import './App.css'

// The whole experience lives in one pinned stage. Scroll first scrubs the
// curtain image sequence open, then crossfades text beats over the (now static)
// open-curtain parchment background: salutation → personal note → invitation.
// Each beat rises from below and drifts upward as it crossfades.
const FRAME_COUNT = 61
const HERO_VH = 380
const EASE = 0.16
const OPEN_END = 0.38 // curtains finish opening at this scroll progress
const RISE = 30 // px of upward drift across a beat's lifespan

const frameSrc = (i: number) =>
  `/frames/frame_${String(i + 1).padStart(3, '0')}.jpg`

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
// opacity: ramp up over [a,b], hold, ramp down over [c,d]
const band = (x: number, a: number, b: number, c: number, d: number) =>
  smoothstep(a, b, x) * (1 - smoothstep(c, d, x))
// upward drift: +RISE (below) at the start of [a..d] → -RISE (above) at the end
const rise = (x: number, a: number, d: number) =>
  RISE * (1 - 2 * clamp01((x - a) / (d - a)))

const recipient = getRecipient()

function ScrollCue() {
  return (
    <div className="cue">
      <span className="cue__text">Keep scrolling</span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M6 10l6 6 6-6"
          stroke="currentColor"
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scrollRootRef = useRef<HTMLDivElement>(null)
  const salRef = useRef<HTMLDivElement>(null)
  const msgRef = useRef<HTMLDivElement>(null)
  const inviteRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const startedRef = useRef(false)
  const [muted, setMuted] = useState(false)

  // Background music: try to autoplay, and (since browsers block sound until a
  // gesture) also start on the first interaction. Tapping the record mutes it.
  useEffect(() => {
    const audio = audioRef.current!
    audio.volume = 0.7
    const play = () => {
      audio.play().then(() => (startedRef.current = true)).catch(() => {})
    }
    play()
    const onFirst = () => {
      if (!startedRef.current) play()
    }
    window.addEventListener('pointerdown', onFirst, { passive: true })
    window.addEventListener('scroll', onFirst, { passive: true })
    window.addEventListener('keydown', onFirst)
    return () => {
      window.removeEventListener('pointerdown', onFirst)
      window.removeEventListener('scroll', onFirst)
      window.removeEventListener('keydown', onFirst)
    }
  }, [])

  const toggleMute = () => {
    const audio = audioRef.current!
    if (!startedRef.current) audio.play().then(() => (startedRef.current = true)).catch(() => {})
    const next = !audio.muted
    audio.muted = next
    setMuted(next)
  }

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    const sal = salRef.current!
    const msg = msgRef.current!
    const invite = inviteRef.current!
    const hint = hintRef.current!

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)

    const imgs: HTMLImageElement[] = []
    for (let i = 0; i < FRAME_COUNT; i++) {
      const im = new Image()
      im.src = frameSrc(i)
      imgs.push(im)
    }

    let W = 0
    let H = 0
    let lastIdx = -1

    const drawCover = (img: HTMLImageElement | undefined) => {
      if (!img || !img.complete || !img.naturalWidth) return
      const s = Math.max(W / img.naturalWidth, H / img.naturalHeight)
      const w = img.naturalWidth * s
      const h = img.naturalHeight * s
      ctx.clearRect(0, 0, W, H)
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h)
    }
    const drawFrame = (f: number, force = false) => {
      const idx = Math.max(0, Math.min(FRAME_COUNT - 1, Math.round(f)))
      if (idx === lastIdx && !force) return
      lastIdx = idx
      drawCover(imgs[idx])
    }

    let targetP = 0
    let vp = 0
    let running = false

    const render = () => {
      const frameP = Math.min(1, vp / OPEN_END)
      drawFrame(frameP * (FRAME_COUNT - 1))

      // Helper persists while the curtains are still shut / just parting, and is
      // gone by the time the parchment actually reads as open. (The clip is
      // visually open well before the final frame, so this fades on the way.)
      hint.style.opacity = String(
        1 - smoothstep(OPEN_END * 0.3, OPEN_END * 0.68, vp),
      )

      // Salutation picks up right where the helper leaves off (~0.26) — it does
      // not wait for the curtains to reach their final frame.
      sal.style.opacity = String(band(vp, 0.22, 0.31, 0.52, 0.6))
      sal.style.transform = `translateY(${rise(vp, 0.22, 0.6)}px)`

      msg.style.opacity = String(band(vp, 0.6, 0.67, 0.8, 0.87))
      msg.style.transform = `translateY(${rise(vp, 0.6, 0.87)}px)`

      // invitation rises in from below and settles (does not drift away)
      const inP = smoothstep(0.88, 0.96, vp)
      invite.style.opacity = String(inP)
      invite.style.transform = `translateY(${RISE * (1 - inP)}px)`
    }

    const loop = () => {
      vp += (targetP - vp) * EASE
      if (Math.abs(targetP - vp) < 0.0005) vp = targetP
      render()
      if (vp !== targetP) requestAnimationFrame(loop)
      else running = false
    }
    const kick = () => {
      if (!running) {
        running = true
        requestAnimationFrame(loop)
      }
    }

    const resize = () => {
      W = window.innerWidth
      H = window.innerHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      canvas.style.width = W + 'px'
      canvas.style.height = H + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      lastIdx = -1
      render()
    }

    const onScroll = () => {
      const root = scrollRootRef.current
      const heroEnd = root
        ? root.offsetHeight - window.innerHeight
        : window.innerHeight * 2
      targetP = heroEnd > 0 ? Math.min(1, Math.max(0, window.scrollY / heroEnd)) : 0
      kick()
    }

    if (imgs[0].complete) drawFrame(0, true)
    else imgs[0].onload = () => drawFrame(0, true)

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', resize)
    resize()
    onScroll()

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <>
      <div
        className="scroll-root"
        ref={scrollRootRef}
        style={{ height: `${HERO_VH}vh` }}
      >
        <div className="stage">
          <canvas ref={canvasRef} className="curtain-canvas" />

          {/* Beat 1 — personal salutation */}
          <div className="beat" ref={salRef}>
            <p className="beat__salutation">For {recipient.salutation}</p>
            <ScrollCue />
          </div>

          {/* Beat 2 — personal note */}
          <div className="beat" ref={msgRef}>
            <p className="beat__message">{recipient.message}</p>
            <ScrollCue />
          </div>

          {/* Beat 3 — formal invitation */}
          <div className="beat" ref={inviteRef}>
            <p className="invite__eyebrow">You are formally invited to</p>
            <div className="invite__names">
              <span className="names__isma">Isma</span>
              <span className="names__amp">&amp;</span>
              <span className="names__arshil">Arshil&rsquo;s</span>
            </div>
            <p className="invite__event">Engagement Ceremony</p>
          </div>
        </div>
      </div>

      <audio ref={audioRef} src="/music.mp3" loop preload="auto" />

      <button
        type="button"
        className={`disc${muted ? ' disc--muted' : ''}`}
        onClick={toggleMute}
        aria-label={muted ? 'Unmute music' : 'Mute music'}
      >
        <img src="/cd.png" alt="" />
      </button>

      <div className="hint" ref={hintRef}>
        <div className="hint__gesture">
          <span className="hint__line" aria-hidden="true" />
          <img className="hint__hand" src="/hand.png" alt="" />
        </div>
        <p className="hint__text">
          Scroll slowly
          <br />
          to reveal
        </p>
      </div>
    </>
  )
}
