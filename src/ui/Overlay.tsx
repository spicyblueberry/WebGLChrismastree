import { useRef, type ReactNode } from 'react'
import type { PhotosItem } from '../motion'
import type { GestureStatus } from '../gestures/GestureManager'

export interface OverlayState {
  entered: boolean
  powered: boolean
  galaxy: boolean
  photo: PhotosItem | null
  photoCount: number
  status: GestureStatus
  note: string
  cameraOn: boolean
  soundOn: boolean
  flashKey: number
}

export interface OverlayActions {
  onEnter: (withCamera: boolean) => void
  onTogglePower: () => void
  onToggleGalaxy: () => void
  onFiles: (files: FileList) => void
  onCloseFocus: () => void
  onDeletePhoto: () => void
  onToggleSound: () => void
}

const STATUS_LABEL: Record<GestureStatus, string> = {
  idle: 'MOUSE MODE',
  loading: 'CALIBRATING',
  ready: 'HAND TRACKING',
  error: 'MOUSE MODE',
}

function Divider() {
  return <div className="hairline my-6 h-px w-40" />
}

function Intro({ state, actions }: { state: OverlayState; actions: OverlayActions }) {
  const busy = state.status === 'loading'
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center px-6">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(30,89,89,0.28),rgba(1,1,2,0.86)_62%,#010102_100%)]" />
      <div className="absolute inset-0 backdrop-blur-[2px]" />

      <div className="relative w-full max-w-2xl text-center animate-fade-up">
        <p className="text-[9px] uppercase tracking-[0.55em] text-tiffany/55">a sensory keepsake</p>

        <h1 className="script mt-5 bg-[linear-gradient(180deg,#ffffff_0%,#d9fffa_42%,#81d8d0_100%)] bg-clip-text text-[clamp(3.2rem,9vw,6.4rem)] leading-[0.92] text-transparent drop-shadow-[0_0_40px_rgba(129,216,208,0.28)]">
          Kitten&rsquo;s
          <br />
          Magical Tree
        </h1>

        <Divider />

        <p className="mx-auto max-w-md text-[12px] font-light leading-relaxed tracking-[0.12em] text-white/55">
          Fifty thousand crystals, one small wish.
          <br />
          Pull the cord with your hand — and watch the tree become a galaxy.
        </p>

        <div className="mt-9 flex flex-col items-center gap-3">
          <button
            data-ui
            onClick={() => actions.onEnter(true)}
            disabled={busy}
            className="btn-ghost group flex w-72 items-center justify-center gap-3 rounded-full px-8 py-4 text-[10px] uppercase tracking-[0.42em] text-tiffany/90 disabled:opacity-60"
          >
            <span className="h-1 w-1 rounded-full bg-tiffany shadow-[0_0_12px_#81d8d0]" />
            {busy ? 'summoning the hand…' : 'begin with gesture'}
          </button>

          <button
            data-ui
            onClick={() => actions.onEnter(false)}
            className="text-[9px] uppercase tracking-[0.4em] text-white/30 transition hover:text-white/70"
          >
            enter with mouse &amp; keyboard
          </button>
        </div>

        <p className="mt-8 text-[10px] leading-relaxed tracking-[0.16em] text-white/25">
          摄像头仅在本机浏览器内处理，画面不会离开你的电脑。
          <br />
          Pull&nbsp;·&nbsp;Explode&nbsp;·&nbsp;Point&nbsp;·&nbsp;Pinch
        </p>
      </div>
    </div>
  )
}

function Hint({ state }: { state: OverlayState }) {
  let kicker = 'STEP 01'
  let title = 'Pull to ignite'
  let sub = '握拳向下拉动 · 或点击上方水晶拉手'

  if (state.photo) {
    kicker = 'A MEMORY'
    title = 'Pinch to release'
    sub = '捏合或按 ESC 放下 · Delete 删除这张照片'
  } else if (state.galaxy) {
    kicker = 'THE GALAXY'
    title = 'Pinch to view'
    sub = '捏合抓取照片 · 握拳旋转让树重新凝聚'
  } else if (state.powered) {
    kicker = 'THE TREE IS AWAKE'
    title = 'Open your hand'
    sub = '张手让粒子炸成星系 · 食指点向左右转动'
  }

  return (
    <div key={title} className="pointer-events-none fixed bottom-10 left-8 z-20 max-w-xs animate-fade-up">
      <p className="text-[9px] uppercase tracking-[0.5em] text-tiffany/45">{kicker}</p>
      <p className="script mt-2 text-4xl leading-none text-frost/90">{title}</p>
      <p className="mt-3 text-[11px] font-light tracking-[0.14em] text-white/40">{sub}</p>
    </div>
  )
}

function StatusPill({ state, actions }: { state: OverlayState; actions: OverlayActions }) {
  const tone =
    state.status === 'ready'
      ? 'bg-tiffany shadow-[0_0_10px_#81d8d0]'
      : state.status === 'loading'
        ? 'bg-champagne shadow-[0_0_10px_#f2dcb0] animate-pulse'
        : 'bg-white/30'

  return (
    <button
      data-ui
      onClick={() => actions.onEnter(true)}
      className="pointer-events-auto glass flex items-center gap-2.5 rounded-full px-4 py-2 text-[9px] uppercase tracking-[0.32em] text-white/60 transition hover:text-white/90"
      title={state.note || STATUS_LABEL[state.status]}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone}`} />
      {STATUS_LABEL[state.status]}
    </button>
  )
}

function ControlButton({
  label,
  onClick,
  active,
  children,
}: {
  label: string
  onClick: () => void
  active?: boolean
  children: ReactNode
}) {
  return (
    <button
      data-ui
      onClick={onClick}
      className={`btn-ghost pointer-events-auto flex h-11 items-center gap-2.5 rounded-full px-4 text-[9px] uppercase tracking-[0.3em] ${
        active ? 'border-champagne/60 text-champagne' : 'text-white/55'
      }`}
    >
      {children}
      {label}
    </button>
  )
}

function Hud({ state, actions }: { state: OverlayState; actions: OverlayActions }) {
  return (
    <>
      <div className="pointer-events-none fixed left-8 top-7 z-20">
        <p className="script text-2xl text-frost/85">Kitten&rsquo;s Magical Tree</p>
        <p className="mt-1 text-[8px] uppercase tracking-[0.42em] text-tiffany/40">
          crystals · gravity · memories
        </p>
      </div>

      <div className="fixed right-8 top-7 z-20 flex items-center gap-2">
        <StatusPill state={state} actions={actions} />
        <button
          data-ui
          onClick={actions.onToggleSound}
          className="btn-ghost pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full text-white/50"
          title="sound"
        >
          {state.soundOn ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M11 5 6 9H3v6h3l5 4z" />
              <path d="M16 8.5a4 4 0 0 1 0 7" />
              <path d="M19 6a8 8 0 0 1 0 12" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M11 5 6 9H3v6h3l5 4z" />
              <path d="m16 9 5 6M21 9l-5 6" />
            </svg>
          )}
        </button>
      </div>

      <Hint state={state} />

      <div className="fixed bottom-9 right-8 z-20 flex flex-wrap items-center justify-end gap-2">
        <ControlButton label={state.powered ? 'power off' : 'ignite'} onClick={actions.onTogglePower} active={state.powered}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 3v9" />
            <path d="M6.5 6.5a8 8 0 1 0 11 0" />
          </svg>
        </ControlButton>

        <ControlButton
          label={state.galaxy ? 'reform tree' : 'explode'}
          onClick={actions.onToggleGalaxy}
          active={state.galaxy}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <circle cx="12" cy="12" r="2.4" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.6 2.6M16.4 16.4 19 19M19 5l-2.6 2.6M7.6 16.4 5 19" />
          </svg>
        </ControlButton>

        <label
          data-ui
          htmlFor="photo-input"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('photo-input')?.click()
          }}
          className="btn-ghost pointer-events-auto flex h-11 cursor-pointer items-center gap-2.5 rounded-full px-4 text-[9px] uppercase tracking-[0.3em] text-white/55"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 16V4m0 0L7 9m5-5 5 5" />
            <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
          </svg>
          add photos
        </label>
      </div>
      <input
        id="photo-input"
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) actions.onFiles(e.target.files)
          e.target.value = ''
        }}
      />

      <p className="pointer-events-none fixed bottom-10 left-1/2 z-10 -translate-x-1/2 text-[8px] uppercase tracking-[0.42em] text-white/20">
        {state.photoCount} memories in orbit
      </p>

      {state.photo && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex flex-col items-center animate-fade-up">
          <div className="flex flex-col items-center rounded-[28px] border border-white/5 bg-black/35 px-12 py-5 backdrop-blur-sm">
            <p className="text-[8px] uppercase tracking-[0.5em] text-tiffany/50">a memory</p>
            <p className="script mt-2 text-4xl text-frost">{state.photo.title}</p>
            <p className="mt-1 text-[9px] uppercase tracking-[0.36em] text-white/35">{state.photo.subtitle}</p>
            <div className="pointer-events-auto mt-4 flex items-center gap-6">
              <button
                data-ui
                onClick={actions.onCloseFocus}
                className="text-[8px] uppercase tracking-[0.36em] text-white/25 transition hover:text-white/70"
              >
                release
              </button>
              <span className="h-3 w-px bg-white/10" />
              <button
                data-ui
                onClick={actions.onDeletePhoto}
                className="text-[8px] uppercase tracking-[0.36em] text-white/25 transition hover:text-red-300/80"
              >
                delete <span className="ml-1 text-white/15">del</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function Overlay({ state, actions }: { state: OverlayState; actions: OverlayActions }) {
  return (
    <div className="fixed inset-0 z-20">
      {!state.entered ? <Intro state={state} actions={actions} /> : <Hud state={state} actions={actions} />}

      {state.status === 'loading' && state.entered && (
        <div className="pointer-events-none fixed bottom-40 left-1/2 z-20 -translate-x-1/2 rounded-full border border-tiffany/20 bg-black/40 px-5 py-2 text-[8px] uppercase tracking-[0.4em] text-tiffany/60 backdrop-blur">
          calibrating hand tracker
        </div>
      )}

      {state.status === 'error' && state.note && (
        <div className="pointer-events-none fixed inset-x-0 top-24 z-20 flex justify-center">
          <p className="rounded-full border border-champagne/20 bg-black/50 px-5 py-2 text-[8px] uppercase tracking-[0.32em] text-champagne/70 backdrop-blur">
            {state.note}
          </p>
        </div>
      )}

      {state.flashKey > 0 && (
        <div
          key={state.flashKey}
          className="pointer-events-none fixed inset-0 z-30 animate-[flash_1.9s_cubic-bezier(0.16,1,0.3,1)_forwards] bg-[radial-gradient(circle_at_50%_45%,#ffffff_0%,#bdf6ef_38%,rgba(129,216,208,0)_72%)]"
        />
      )}
    </div>
  )
}
