'use client'

import { Doto, Geist_Mono } from 'next/font/google'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import tracks from '@/data/music-playlist.json'

// Not preloaded: this renders on every page, but the fonts only matter once the player is used.
const mono = Geist_Mono({ subsets: ['latin'], display: 'swap', preload: false })
const dots = Doto({ subsets: ['latin'], weight: '700', display: 'swap', preload: false })

/* ---------- YouTube IFrame API (minimal types) ---------- */

type YTPlayer = {
  playVideo: () => void
  pauseVideo: () => void
  nextVideo: () => void
  previousVideo: () => void
  playVideoAt: (index: number) => void
  getPlaylist: () => string[] | null | undefined
  getPlaylistIndex: () => number
  seekTo: (s: number, allowSeekAhead: boolean) => void
  setShuffle: (on: boolean) => void
  setLoop: (on: boolean) => void
  getCurrentTime: () => number
  getDuration: () => number
  getVideoData: () => { video_id?: string; title?: string }
  destroy: () => void
}

type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      width?: string | number
      height?: string | number
      playerVars?: Record<string, string | number>
      events?: {
        onReady?: () => void
        onStateChange?: (e: { data: number }) => void
        onError?: () => void
      }
    }
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null
function loadYouTubeApi(): Promise<YTNamespace> {
  if (ytApiPromise) return ytApiPromise
  ytApiPromise = new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT)
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prev?.()
      resolve(window.YT as YTNamespace)
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    document.head.appendChild(s)
  })
  return ytApiPromise
}

/* ---------- position persistence ---------- */

type Pos = { x: number; y: number }
const STORAGE_KEY = 'music-player:v1'
const EDGE = 16 // margin from the viewport edge
const SNAP = 48 // distance within which we snap to an edge

function readStored(): { pos?: Pos; open?: boolean } {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}
function writeStored(v: { pos: Pos; open: boolean }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v))
  } catch {
    /* storage unavailable: position just won't persist */
  }
}

function clamp(pos: Pos, w: number, h: number): Pos {
  const maxX = Math.max(EDGE, window.innerWidth - w - EDGE)
  const maxY = Math.max(EDGE, window.innerHeight - h - EDGE)
  return {
    x: Math.min(Math.max(pos.x, EDGE), maxX),
    y: Math.min(Math.max(pos.y, EDGE), maxY),
  }
}

function snap(pos: Pos, w: number, h: number): Pos {
  const maxX = window.innerWidth - w - EDGE
  const maxY = window.innerHeight - h - EDGE
  let { x, y } = pos
  if (x - EDGE < SNAP) x = EDGE
  else if (maxX - x < SNAP) x = maxX
  if (y - EDGE < SNAP) y = EDGE
  else if (maxY - y < SNAP) y = maxY
  return clamp({ x, y }, w, h)
}

function fmt(t: number) {
  if (!isFinite(t) || t < 0) return '0:00'
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

/* ---------- icons ---------- */

const stroke = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

const Icon = {
  eye: (
    <svg {...stroke} className="h-3 w-3">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  play: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  ),
  pause: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
      <rect x="6" y="5" width="4" height="14" rx="1.2" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" />
    </svg>
  ),
  prev: (
    <svg viewBox="1 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
      <path d="M6 5h2v14H6zM20 6.2v11.6a.8.8 0 0 1-1.24.67L10 12.67a.8.8 0 0 1 0-1.34l8.76-5.8A.8.8 0 0 1 20 6.2Z" />
    </svg>
  ),
  next: (
    <svg viewBox="-1 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
      <path d="M16 5h2v14h-2zM4 6.2v11.6a.8.8 0 0 0 1.24.67L14 12.67a.8.8 0 0 0 0-1.34L5.24 5.53A.8.8 0 0 0 4 6.2Z" />
    </svg>
  ),
  shuffle: (
    <svg {...stroke} className="h-3.5 w-3.5">
      <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
    </svg>
  ),
  queue: (
    <svg {...stroke} className="h-3.5 w-3.5">
      <path d="M4 6h16M4 12h9M4 18h9" />
      <path d="M17 12.5v6l4.5-3z" fill="currentColor" />
    </svg>
  ),
  headphones: (
    <svg {...stroke} strokeWidth={1.8} className="mp-phones h-6 w-6" aria-hidden>
      <path d="M3.5 15.5V12a8.5 8.5 0 0 1 17 0v3.5" />
      <rect x="3.5" y="13.5" width="4" height="7" rx="1.8" fill="currentColor" />
      <rect x="16.5" y="13.5" width="4" height="7" rx="1.8" fill="currentColor" />
    </svg>
  ),
  minimize: (
    <svg {...stroke} strokeWidth={2.2} className="h-3.5 w-3.5">
      <path d="M6 12h12" />
    </svg>
  ),
}

/** The site's four-point star (path from public/static/images/4pointstar.svg). */
function Star({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 76 76" fill="currentColor" className={className} aria-hidden>
      <path d="M38 0L40.1528 13.0699C42.0783 24.7596 51.2404 33.9217 62.9301 35.8472L76 38L62.9301 40.1528C51.2404 42.0783 42.0783 51.2404 40.1528 62.9301L38 76L35.8472 62.9301C33.9217 51.2404 24.7596 42.0783 13.0699 40.1528L0 38L13.0699 35.8472C24.7596 33.9217 33.9217 24.7596 35.8472 13.0699L38 0Z" />
    </svg>
  )
}

/** One line of text that glides to its end and back when it doesn't fit. */
function Marquee({
  text,
  className,
  secondsPerChar,
  minSeconds,
  hidden,
}: {
  text: string
  className: string
  secondsPerChar: number
  minSeconds: number
  hidden?: boolean
}) {
  const animationDuration = `${Math.max(minSeconds, text.length * secondsPerChar)}s`
  return (
    <div className={`mp-marquee uppercase ${className}`} aria-hidden={hidden}>
      <span key={text} style={{ animationDuration }}>
        {text}
      </span>
    </div>
  )
}

/* ---------- component ---------- */

const titles = new Map(tracks.map((t) => [t.id, t.title]))

export default function MusicPlayer() {
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)
  // YouTube loads on first open, then the card stays mounted so music survives collapsing
  const [activated, setActivated] = useState(false)
  const [showVideo, setShowVideo] = useState(true)
  const [pos, setPos] = useState<Pos>({ x: EDGE, y: EDGE })
  // Where the visitor put the player. `pos` is this spot nudged on-screen for the current size, so the
  // player returns here when it shrinks again.
  const anchorRef = useRef<Pos>(pos)
  const moveTo = useCallback((next: Pos) => {
    anchorRef.current = next
    setPos(next)
  }, [])
  const [dragging, setDragging] = useState(false)

  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [title, setTitle] = useState(tracks[0]?.title ?? '')
  const [videoId, setVideoId] = useState(tracks[0]?.id ?? '')
  const [showQueue, setShowQueue] = useState(true)
  const [queue, setQueue] = useState<{ ids: string[]; index: number }>({ ids: [], index: 0 })
  // YouTube only reports a (un)shuffled order once the next track starts; hide the old order until then
  const [orderPending, setOrderPending] = useState(false)
  const [time, setTime] = useState({ cur: 0, dur: 0 })

  const rootRef = useRef<HTMLDivElement>(null)
  const playerHostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const dragRef = useRef<{
    startX: number
    startY: number
    origin: Pos
    moved: boolean
  } | null>(null)

  /* restore saved position / state (client only) */
  useEffect(() => {
    const saved = readStored()
    setOpen(!!saved.open)
    // default: bottom-left
    moveTo(saved.pos ?? { x: EDGE, y: window.innerHeight - 56 - EDGE })
    setMounted(true)
  }, [moveTo])

  useEffect(() => {
    if (open) setActivated(true)
  }, [open])

  /* keep the widget fully on-screen whenever its size or the viewport changes */
  const reclamp = useCallback(() => {
    const el = rootRef.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    setPos((p) => {
      const c = clamp(anchorRef.current, width, height)
      return c.x === p.x && c.y === p.y ? p : c
    })
  }, [])

  useLayoutEffect(() => {
    if (!mounted) return
    reclamp()
    const el = rootRef.current
    if (!el) return
    const ro = new ResizeObserver(reclamp)
    ro.observe(el)
    window.addEventListener('resize', reclamp)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', reclamp)
    }
  }, [mounted, reclamp])

  useEffect(() => {
    if (mounted && !dragging) writeStored({ pos: anchorRef.current, open })
  }, [mounted, dragging, pos, open])

  /* mirror the player's queue; its order and position only change when a track starts */
  const syncQueue = useCallback(() => {
    const ids = playerRef.current?.getPlaylist() ?? []
    const index = Math.max(playerRef.current?.getPlaylistIndex() ?? 0, 0)
    setQueue((q) =>
      q.index === index && q.ids.length === ids.length && q.ids.every((id, i) => id === ids[i])
        ? q
        : { ids, index }
    )
  }, [])

  /* create the YouTube player once */
  useEffect(() => {
    if (!activated || !playerHostRef.current) return
    let cancelled = false
    loadYouTubeApi().then((YT) => {
      if (cancelled || !playerHostRef.current) return
      playerRef.current = new YT.Player(playerHostRef.current, {
        width: '100%',
        height: '100%',
        playerVars: {
          // by video ID, because YouTube refuses to embed some playlists by playlist ID
          playlist: tracks.map((t) => t.id).join(','),
          controls: 0,
          rel: 0,
          playsinline: 1,
          iv_load_policy: 3,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            playerRef.current?.setLoop(true)
            setReady(true)
            syncQueue()
          },
          onStateChange: (e) => {
            // 1 = playing, 3 = buffering, 2 = paused, 5 = cued. Ended (0) and unstarted (-1) happen
            // between tracks, so they leave the state alone and the mini player doesn't flicker.
            if (e.data === 1 || e.data === 3) setPlaying(true)
            else if (e.data === 2 || e.data === 5) setPlaying(false)
            const pl = playerRef.current
            const data = pl?.getVideoData()
            if (data?.title) setTitle(data.title)
            if (data?.video_id) setVideoId(data.video_id)
            syncQueue()
          },
          // Some tracks (often label-owned) block embedding or are unavailable:
          // skip to the next one instead of getting stuck.
          onError: () => {
            window.setTimeout(() => playerRef.current?.nextVideo(), 600)
          },
        },
      })
    })
    return () => {
      cancelled = true
      playerRef.current?.destroy()
      playerRef.current = null
    }
  }, [activated, syncQueue])

  /* progress ticker */
  useEffect(() => {
    if (!playing || !open) return
    const tick = () => {
      const p = playerRef.current
      if (p) setTime({ cur: p.getCurrentTime(), dur: p.getDuration() })
    }
    tick()
    const id = window.setInterval(tick, 500)
    return () => window.clearInterval(id)
  }, [playing, open])

  useEffect(() => setOrderPending(false), [queue])

  /* upcoming tracks in play order; the playlist loops, so wrap around to the start */
  const upcoming = useMemo(() => {
    const { ids, index } = queue
    return ids.slice(1).map((_, i) => {
      const at = (index + 1 + i) % ids.length
      return { id: ids[at], at }
    })
  }, [queue])

  /* ---------- dragging ---------- */

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    // Don't start a drag from interactive controls inside the card.
    if ((e.target as HTMLElement).closest('[data-nodrag]')) return
    dragRef.current = { startX: e.clientX, startY: e.clientY, origin: pos, moved: false }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    if (!d.moved) {
      d.moved = true
      setDragging(true)
    }
    const { width, height } = rootRef.current!.getBoundingClientRect()
    moveTo(clamp({ x: d.origin.x + dx, y: d.origin.y + dy }, width, height))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current
    dragRef.current = null
    if (!d) return
    ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
    if (d.moved) {
      const { width, height } = rootRef.current!.getBoundingClientRect()
      moveTo(snap(anchorRef.current, width, height))
      setDragging(false)
    } else if (!open) {
      setOpen(true) // a tap (not a drag) on the orb opens it
    }
  }

  /* ---------- controls ---------- */

  const p = playerRef.current
  const togglePlay = () => (playing ? p?.pauseVideo() : p?.playVideo())
  const toggleShuffle = () => {
    const next = !shuffle
    p?.setShuffle(next)
    setShuffle(next)
    setOrderPending(true)
  }
  const seekTo = (t: number) => {
    if (!p || !time.dur) return
    const cur = Math.min(Math.max(t, 0), time.dur)
    p.seekTo(cur, true)
    setTime((s) => ({ ...s, cur }))
  }

  if (!tracks.length || !mounted) return null

  const pct = time.dur ? (time.cur / time.dur) * 100 : 0

  return (
    <div
      ref={rootRef}
      className={`mp-root fixed z-[60] font-sans select-none ${dragging ? 'mp-dragging' : ''} ${playing ? 'mp-playing' : ''}`}
      style={{ left: pos.x, top: pos.y }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* ----- collapsed: glowing headphones button ----- */}
      {!open && (
        <button
          type="button"
          aria-label={playing ? `Open music player — now playing ${title}` : 'Open music player'}
          title="Drag to move · click to open"
          className="mp-tile relative flex h-14 cursor-grab items-center"
          // keyboard and assistive-tech clicks; pointer taps are told apart from drags in onPointerUp
          onClick={(e) => e.detail === 0 && setOpen(true)}
        >
          <span className="grid h-full w-[3.375rem] shrink-0 place-items-center">
            {Icon.headphones}
          </span>
          {playing && title && (
            <Marquee
              text={title}
              className={`${mono.className} mp-mini-title mr-5 w-36 text-left text-[11px]`}
              secondsPerChar={0.2}
              minSeconds={6}
              hidden
            />
          )}
        </button>
      )}

      {/* ----- expanded panel ----- */}
      {(open || activated) && (
        <div className={`mp-card w-[17.5rem] ${open ? '' : 'mp-hidden'}`} inert={!open}>
          {/* header / drag handle */}
          <div className="mp-head flex cursor-grab items-center gap-2 px-3 py-2">
            <Star className="mp-star h-2.5 w-2.5" />
            <div className="ml-auto flex items-center gap-1" data-nodrag>
              <button
                type="button"
                aria-label={showVideo ? 'Hide artwork' : 'Show artwork'}
                aria-pressed={showVideo}
                onClick={() => setShowVideo((v) => !v)}
                className="mp-key"
              >
                {Icon.eye}
              </button>
              <button
                type="button"
                aria-label="Minimize music player"
                onClick={() => setOpen(false)}
                className="mp-key"
              >
                {Icon.minimize}
              </button>
            </div>
          </div>

          <div className="p-3">
            {/* video — always mounted so music keeps playing while minimized */}
            <div
              className={`mp-screen relative overflow-hidden ${showVideo && open ? 'mb-3' : 'mp-screen-hidden'}`}
            >
              <div ref={playerHostRef} className="absolute inset-0" />
              {/* artwork covers the embed, hiding YouTube's own title and buttons */}
              {videoId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                  alt={title ? `Artwork for ${title}` : ''}
                  draggable={false}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                dragging && <div className="absolute inset-0" />
              )}
            </div>

            {/* readout */}
            <Marquee
              text={title}
              className={`${dots.className} text-[28px] leading-none`}
              secondsPerChar={0.35}
              minSeconds={8}
            />
            <span className={`${mono.className} mt-2 block text-[11px] tabular-nums`}>
              {fmt(time.cur)}
            </span>

            {/* progress */}
            <div className="mt-3" data-nodrag>
              <div
                className="mp-track relative h-3 cursor-pointer"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  seekTo(((e.clientX - r.left) / r.width) * time.dur)
                }}
                role="slider"
                aria-label="Seek"
                aria-valuemin={0}
                aria-valuemax={Math.round(time.dur)}
                aria-valuenow={Math.round(time.cur)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (!p || !time.dur) return
                  const delta = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0
                  if (!delta) return
                  e.preventDefault()
                  seekTo(time.cur + delta)
                }}
              >
                <div className="mp-rail absolute inset-x-0 top-1/2" />
                <div className="mp-fill absolute top-1/2 left-0" style={{ width: `${pct}%` }} />
                <div className="mp-head-tick absolute top-0 bottom-0" style={{ left: `${pct}%` }} />
              </div>
            </div>

            {/* transport */}
            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center" data-nodrag>
              <button
                type="button"
                aria-label="Shuffle"
                aria-pressed={shuffle}
                onClick={toggleShuffle}
                disabled={!ready}
                className="mp-key"
              >
                {Icon.shuffle}
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Previous track"
                  onClick={() => p?.previousVideo()}
                  disabled={!ready}
                  className="mp-key mp-key-lg"
                >
                  {Icon.prev}
                </button>
                <button
                  type="button"
                  aria-label={playing ? 'Pause' : 'Play'}
                  onClick={togglePlay}
                  disabled={!ready}
                  className="mp-play grid h-11 w-11 place-items-center rounded-full"
                >
                  {playing ? Icon.pause : Icon.play}
                </button>
                <button
                  type="button"
                  aria-label="Next track"
                  onClick={() => p?.nextVideo()}
                  disabled={!ready}
                  className="mp-key mp-key-lg"
                >
                  {Icon.next}
                </button>
              </div>
              <button
                type="button"
                aria-label={showQueue ? 'Hide queue' : 'Show queue'}
                aria-pressed={showQueue}
                onClick={() => setShowQueue((v) => !v)}
                className="mp-key justify-self-end"
              >
                {Icon.queue}
              </button>
            </div>

            {/* queue */}
            {showQueue && (
              <div className="mp-queue mt-3 pt-3" data-nodrag>
                <div className="mp-queue-label flex justify-between text-[10px] uppercase">
                  <span>Up next</span>
                  <span className="tabular-nums">{upcoming.length || ''}</span>
                </div>
                {orderPending ? (
                  <p className="mp-queue-label mt-1.5 text-[11px]">
                    {shuffle ? 'Shuffled' : 'Shuffle off'}. New order shows when the next track
                    starts.
                  </p>
                ) : (
                  <ol className="mp-queue-list mt-1.5" aria-label="Up next">
                    {upcoming.map(({ id, at }, i) => (
                      <li key={at}>
                        <button
                          type="button"
                          onClick={() => p?.playVideoAt(at)}
                          title={titles.get(id)}
                          className="mp-queue-item flex w-full items-baseline gap-2 px-1.5 py-1 text-left text-[11px]"
                        >
                          <span className="mp-queue-num tabular-nums">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 truncate">{titles.get(id)}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
