import { useEffect, useRef, useState } from 'react'
import { getRecipient } from './recipients'
import './fonts.css'
import './App.css'

// The whole experience lives in one pinned stage. Scroll first scrubs the
// curtain image sequence open, then crossfades text beats over the (now static)
// open-curtain parchment: salutation → greeting → note → invitation.
// Beat geometry mirrors the Figma frames (402×874) as viewport percentages.
const FRAME_COUNT = 61 // curtain opening (scroll-scrubbed)
const RING_COUNT = 49 // ring exchange — its first frame IS the curtain's last,
// so playing it on the same canvas makes the handoff invisible.
const RING_FPS = 12 // plays at its native rate (~4s), NOT scrubbed
const HERO_VH = 440
const EASE = 0.16
const OPEN_END = 0.38 // curtains finish opening at this scroll progress
const RING_TRIGGER = 0.9 // once the invitation is in, the ring clip plays itself
const RISE = 30 // px of upward drift across a beat's lifespan

const frameSrc = (i: number) =>
  `/frames/frame_${String(i + 1).padStart(3, '0')}.jpg`
const ringSrc = (i: number) =>
  `/ring/frame_${String(i + 1).padStart(3, '0')}.jpg`

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const band = (x: number, a: number, b: number, c: number, d: number) =>
  smoothstep(a, b, x) * (1 - smoothstep(c, d, x))
const rise = (x: number, a: number, d: number) =>
  RISE * (1 - 2 * clamp01((x - a) / (d - a)))

const recipient = getRecipient()

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scrollRootRef = useRef<HTMLDivElement>(null)
  const salRef = useRef<HTMLDivElement>(null)
  const salamRef = useRef<HTMLDivElement>(null)
  const msgRef = useRef<HTMLDivElement>(null)
  const inviteRef = useRef<HTMLDivElement>(null)
  const cueRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const startedRef = useRef(false)
  const [muted, setMuted] = useState(false)
  const [venueOpen, setVenueOpen] = useState(false)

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
    const salam = salamRef.current!
    const msg = msgRef.current!
    const invite = inviteRef.current!
    const cue = cueRef.current!
    const hint = hintRef.current!

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)

    const imgs: HTMLImageElement[] = []
    for (let i = 0; i < FRAME_COUNT; i++) {
      const im = new Image()
      im.src = frameSrc(i)
      imgs.push(im)
    }
    const ringImgs: HTMLImageElement[] = []
    for (let i = 0; i < RING_COUNT; i++) {
      const im = new Image()
      im.src = ringSrc(i)
      ringImgs.push(im)
    }

    let W = 0
    let H = 0
    let lastKey = ''

    // Figma frames the background image zoomed ~13% and anchored low (shown at
    // 448×987 within the 402×874 frame). Matching that framing puts the ring
    // hands where the design has them, clear of the VENUE button.
    const BG_ZOOM = 1.12
    const BG_ANCHOR = 0.34 // vertical crop anchor: <0.5 reveals more top / drops hands
    const drawCover = (img: HTMLImageElement | undefined): boolean => {
      if (!img || !img.complete || !img.naturalWidth) return false
      const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * BG_ZOOM
      const w = img.naturalWidth * s
      const h = img.naturalHeight * s
      ctx.clearRect(0, 0, W, H)
      ctx.drawImage(img, (W - w) / 2, (H - h) * BG_ANCHOR, w, h)
      return true
    }
    const drawFrom = (
      seq: HTMLImageElement[],
      tag: string,
      f: number,
      force = false,
    ): boolean => {
      const idx = Math.max(0, Math.min(seq.length - 1, Math.round(f)))
      const key = tag + idx
      if (key === lastKey && !force) return true
      // Only commit lastKey once the frame ACTUALLY draws. If its image isn't
      // decoded yet (common on mobile), leave lastKey so the loop retries it as
      // soon as the image arrives — instead of freezing on the previous frame.
      const drew = drawCover(seq[idx])
      if (drew) lastKey = key
      return drew
    }

    let ringStarted = false
    let ringT0 = 0

    /** Frames elapsed since the ring clip began playing. */
    const ringIdx = () =>
      Math.min(
        RING_COUNT - 1,
        ((performance.now() - ringT0) / 1000) * RING_FPS,
      )

    /**
     * Curtains scrub open with scroll → hold on the last frame → the ring clip
     * plays itself on a timer. Ring frame 0 is identical to curtain frame 60,
     * so the switch between sequences is invisible.
     */
    const drawBackground = (p: number, force = false): boolean => {
      if (ringStarted) {
        return drawFrom(ringImgs, 'r', ringIdx(), force)
      } else if (p <= OPEN_END) {
        return drawFrom(imgs, 'c', (p / OPEN_END) * (FRAME_COUNT - 1), force)
      }
      return drawFrom(imgs, 'c', FRAME_COUNT - 1, force)
    }

    let targetP = 0
    let vp = 0
    let running = false

    const render = () => {
      const drew = drawBackground(vp)

      // helper clears as the parchment reads open
      hint.style.opacity = String(
        1 - smoothstep(OPEN_END * 0.3, OPEN_END * 0.68, vp),
      )

      // four beats, handed off in place over the open curtains
      sal.style.opacity = String(band(vp, 0.22, 0.29, 0.38, 0.44))
      sal.style.transform = `translateY(${rise(vp, 0.22, 0.44)}px)`

      salam.style.opacity = String(band(vp, 0.44, 0.51, 0.58, 0.64))
      salam.style.transform = `translateY(${rise(vp, 0.44, 0.64)}px)`

      msg.style.opacity = String(band(vp, 0.64, 0.7, 0.8, 0.86))
      msg.style.transform = `translateY(${rise(vp, 0.64, 0.86)}px)`

      // invitation rises in and STAYS — the rings are exchanged beneath it
      const inP = smoothstep(0.87, 0.94, vp)
      invite.style.opacity = String(inP)
      invite.style.transform = `translateY(${RISE * (1 - inP)}px)`
      // only let the VENUE button catch taps once the invitation is present
      invite.style.pointerEvents = inP > 0.6 ? 'auto' : 'none'

      // shared keep-scrolling cue rides beats 1–3, gone by the invitation
      cue.style.opacity = String(
        smoothstep(0.24, 0.32, vp) * (1 - smoothstep(0.8, 0.86, vp)),
      )

      return drew
    }

    const loop = () => {
      vp += (targetP - vp) * EASE
      if (Math.abs(targetP - vp) < 0.0005) vp = targetP

      // fire the ring clip once the invitation has landed; rewinding past the
      // trigger re-arms it so it plays again on the way back down
      if (!ringStarted && vp >= RING_TRIGGER) {
        ringStarted = true
        ringT0 = performance.now()
      } else if (ringStarted && vp < RING_TRIGGER) {
        ringStarted = false
      }

      const drew = render()

      // keep looping while easing, while the ring plays, OR while the target
      // frame still hasn't drawn (its image is decoding) → retry until it lands
      const ringAnimating = ringStarted && ringIdx() < RING_COUNT - 1
      if (vp !== targetP || ringAnimating || !drew) requestAnimationFrame(loop)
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
      lastKey = ''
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

    // Whenever any frame finishes decoding, re-run the loop so the current
    // target frame paints as soon as its image is available (mobile networks
    // deliver these over time, not instantly).
    const onFrameLoad = () => kick()
    for (const im of [...imgs, ...ringImgs]) {
      if (!im.complete) im.addEventListener('load', onFrameLoad)
    }
    drawBackground(0, true)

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

          {/* Beat 1 — salutation */}
          <div className="beat beat--sal" ref={salRef}>
            <p className="t-display">
              For
              <br />
              {recipient.salutation}
            </p>
          </div>

          {/* Beat 2 — greeting */}
          <div className="beat beat--salam" ref={salamRef}>
            <p className="t-display">{recipient.greeting}</p>
          </div>

          {/* Beat 3 — personal note */}
          <div className="beat beat--msg" ref={msgRef}>
            <p className="t-note">{recipient.message}</p>
          </div>

          {/* Beat 4 — formal invitation */}
          <div className="beat beat--invite" ref={inviteRef}>
            <p className="invite__eyebrow">You are formally invited to</p>
            <div className="invite__names">
              <span className="names__isma">Isma</span>
              <span className="names__amp">&amp;</span>
              <span className="names__arshil">Arshil&rsquo;s</span>
            </div>
            <p className="invite__event">Engagement Ceremony</p>
            <p className="invite__date">24th JULY</p>
            <button
              type="button"
              className="invite__venue"
              onClick={() => setVenueOpen(true)}
            >
              VENUE
            </button>
          </div>

          {/* shared cue for beats 1–3 */}
          <div className="cue" ref={cueRef} aria-hidden="true">
            <div className="cue__gesture">
              <span className="cue__line" />
              <img className="cue__hand" src="/hand.png" alt="" />
            </div>
            <p className="cue__text">Keep scrolling</p>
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

      {venueOpen && (
        <div
          className="venue-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Venue"
          onClick={() => setVenueOpen(false)}
        >
          <button
            type="button"
            className="venue-close"
            aria-label="Close"
            onClick={() => setVenueOpen(false)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <a
            className="venue-card"
            href="https://maps.app.goo.gl/7zw91C8Qne5Gm63a8"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            <img className="venue-card__art" src="/venue-design.png" alt="" />
            <div className="venue-card__overlay">
              <div className="venue-card__name">
                <span>Backspin Ahmedabad</span>
              </div>
              <span className="venue-card__maps">
                <img className="venue-card__pin" src="/gmaps.svg" alt="" />
                <span className="venue-card__maps-label">Google Maps</span>
              </span>
            </div>
          </a>
        </div>
      )}
    </>
  )
}
