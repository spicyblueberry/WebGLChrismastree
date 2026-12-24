import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Scene } from './scene/Scene'
import { HandCursor } from './ui/HandCursor'
import { Overlay } from './ui/Overlay'
import { DEFAULT_PHOTOS } from './lib/procedural'

/* 被删掉的示例照片记在这里，刷新后不会再冒出来 */
const HIDDEN_KEY = 'kitten.hidden-photos'

function readHidden(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]')
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

function hideDefault(id: string) {
  try {
    const list = readHidden()
    if (!list.includes(id)) {
      list.push(id)
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(list))
    }
  } catch {
    /* localStorage 不可用时忽略 */
  }
}
import { deleteUpload, loadUploads, MAX_STORED, saveUpload } from './lib/photoStore'
import { chime } from './lib/audio'
import { GestureManager, type GestureStatus } from './gestures/GestureManager'
import { motion, signals, type PhotosItem } from './motion'

/** 轨道上最多同时放多少张照片（示例 + 上传）。满了会明确提示，绝不偷偷移除旧照片 */
const MAX_PHOTOS = MAX_STORED

function readAsDataURL(file: File) {
  return new Promise<string>((resolve) => {
    try {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
      reader.onerror = () => resolve('')
      reader.readAsDataURL(file)
    } catch {
      resolve('')
    }
  })
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const managerRef = useRef<GestureManager | null>(null)
  const cameraOnRef = useRef(false)

  const [entered, setEntered] = useState(false)
  const [powered, setPowered] = useState(false)
  const [galaxy, setGalaxy] = useState(false)
  const [focused, setFocused] = useState<number | null>(null)
  const [photos, setPhotos] = useState<PhotosItem[]>(() => {
    const hidden = readHidden()
    return DEFAULT_PHOTOS.filter((p) => !hidden.includes(p.id))
  })
  const photosRef = useRef(photos)
  photosRef.current = photos
  const [status, setStatus] = useState<GestureStatus>('idle')
  const [note, setNote] = useState('')
  const [soundOn, setSoundOn] = useState(true)
  const [flashKey, setFlashKey] = useState(0)
  const [cameraOn, setCameraOn] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<number | undefined>(undefined)
  const restoredRef = useRef(false)

  /* 关掉浏览器再打开时，把上次上传的照片读回来 */
  useEffect(() => {
    if (restoredRef.current) return
    restoredRef.current = true
    let alive = true
    loadUploads()
      .then((list) => {
        if (!alive || !list.length) return
        setPhotos((prev) => {
          const seen = new Set(prev.map((p) => p.id))
          const extra: PhotosItem[] = list
            .filter((u) => !seen.has(u.id))
            .map((u) => ({
              id: u.id,
              src: u.url,
              seed: 0,
              title: u.title || 'a memory',
              subtitle: 'kept by you',
              aspect: u.aspect || 0.8,
            }))
          if (!extra.length) return prev
          return [...prev, ...extra].slice(-MAX_PHOTOS)
        })
      })
      .catch(() => {
        /* IndexedDB 不可用（隐私模式）时忽略 */
      })
    return () => {
      alive = false
    }
  }, [])

  const showNotice = useCallback((msg: string) => {
    setNotice(msg)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2400)
  }, [])

  const stateRef = useRef({ powered, galaxy, focused })
  stateRef.current = { powered, galaxy, focused }

  /* ------------------------------------------------------------------ */
  /*  状态机：熄灯 → 点亮 → 树 / 星系                                     */
  /* ------------------------------------------------------------------ */

  const ignite = useCallback(() => {
    if (stateRef.current.powered) return
    setPowered(true)
    setGalaxy(false)
    motion.powerTarget = 1
    motion.morphTarget = 0
    motion.surge = 1
    setFlashKey((k) => k + 1)
    chime.ignite()
  }, [])

  const powerOff = useCallback(() => {
    setPowered(false)
    setGalaxy(false)
    setFocused(null)
    motion.powerTarget = 0
    motion.morphTarget = 0
  }, [])

  const explode = useCallback(() => {
    if (!stateRef.current.powered) ignite()
    setGalaxy(true)
    setFocused(null)
    motion.morphTarget = 1
    chime.explode()
  }, [ignite])

  const assemble = useCallback(() => {
    setGalaxy(false)
    setFocused(null)
    motion.morphTarget = 0
  }, [])

  /** 捏合：抓起准心对准的照片；再次捏合放下 */
  const pinch = useCallback(() => {
    const s = stateRef.current
    if (!s.powered) {
      ignite()
      return
    }
    if (s.focused != null) {
      setFocused(null)
      chime.pinch()
      return
    }
    if (motion.hover >= 0) {
      setFocused(motion.hover)
      chime.pinch()
      return
    }
    if (!s.galaxy) explode()
  }, [explode, ignite])

  const actionsRef = useRef({ ignite, powerOff, explode, assemble, pinch })
  /* 删除当前聚焦照片（键盘 Delete / 按钮）——先占位，函数在下面定义后覆盖 */
  const removeRef = useRef<(index: number) => void>(() => {})
  actionsRef.current = { ignite, powerOff, explode, assemble, pinch }

  const togglePower = useCallback(() => {
    if (stateRef.current.powered) powerOff()
    else ignite()
  }, [ignite, powerOff])

  const toggleGalaxy = useCallback(() => {
    if (stateRef.current.galaxy) assemble()
    else explode()
  }, [assemble, explode])

  /* ------------------------------------------------------------------ */
  /*  手势引擎                                                            */
  /* ------------------------------------------------------------------ */

  const startCamera = useCallback(async () => {
    if (managerRef.current || !videoRef.current) return
    const manager = new GestureManager(videoRef.current, {
      onPull: () => actionsRef.current.ignite(),
      onOpen: () => actionsRef.current.explode(),
      onAssemble: () => actionsRef.current.assemble(),
      onPinch: () => actionsRef.current.pinch(),
      onStatus: (s, n) => {
        setStatus(s)
        if (n) setNote(n)
      },
    })
    managerRef.current = manager
    cameraOnRef.current = true
    setCameraOn(true)
    await manager.start()
  }, [])

  const stopCamera = useCallback(() => {
    managerRef.current?.stop()
    managerRef.current = null
    cameraOnRef.current = false
    setCameraOn(false)
    setStatus('idle')
  }, [])

  const handleEnter = useCallback(
    (withCamera: boolean) => {
      setEntered(true)
      chime.setEnabled(soundOn)
      if (withCamera) void startCamera()
    },
    [soundOn, startCamera],
  )

  useEffect(() => {
    return () => {
      managerRef.current?.stop()
    }
  }, [])

  /* 演示 / 展示模式：?demo=1 自动点亮并炸成星系（也方便做展台循环） */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)

    /* 单文件离线 demo：跳过开场，1 秒后自动点亮，鼠标就能玩 */
    const isDemoBuild =
      (window as unknown as { __KITTEN_DEMO__?: boolean }).__KITTEN_DEMO__ === true
    if (isDemoBuild && !params.has('still')) {
      setEntered(true)
      chime.setEnabled(soundOn)
      const t = window.setTimeout(() => actionsRef.current.ignite(), 900)
      return () => window.clearTimeout(t)
    }

    if (params.has('still')) {
      const galaxy = params.get('still') !== 'tree'
      setEntered(true)
      setPowered(true)
      setGalaxy(galaxy)
      motion.power = 1
      motion.powerTarget = 1
      motion.morph = galaxy ? 1 : 0
      motion.morphTarget = galaxy ? 1 : 0
      motion.surge = 0
      if (galaxy && params.has('focus')) setFocused(Number(params.get('focus')) || 0)
      return
    }
    if (!params.has('demo')) return
    setEntered(true)
    const t1 = window.setTimeout(() => actionsRef.current.ignite(), 500)
    const t2 = window.setTimeout(() => actionsRef.current.explode(), 5600)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [])

  /* ------------------------------------------------------------------ */
  /*  鼠标 / 键盘兜底交互                                                 */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    const drag = { down: false, x: 0, y: 0, moved: 0, at: 0 }

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-ui]')) return
      drag.down = true
      drag.x = e.clientX
      drag.y = e.clientY
      drag.moved = 0
      drag.at = performance.now()
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!cameraOnRef.current) {
        signals.x = e.clientX / window.innerWidth
        signals.y = e.clientY / window.innerHeight
        signals.active = true
      }
      if (!drag.down) return
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
      drag.moved += Math.abs(dx) + Math.abs(dy)
      motion.rotationVel += dx * 0.0009
      if (cameraOnRef.current) {
        signals.x = e.clientX / window.innerWidth
        signals.y = e.clientY / window.innerHeight
        signals.active = true
      }
      void dy
    }

    const onPointerUp = () => {
      if (!drag.down) return
      const isClick = drag.moved < 9 && performance.now() - drag.at < 520
      drag.down = false
      if (isClick) actionsRef.current.pinch()
    }

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (k === 'escape') setFocused(null)
      else if (k === 'delete' || k === 'backspace') {
        const i = stateRef.current.focused
        if (i != null) {
          e.preventDefault()
          removeRef.current(i)
        }
      } else if (k === 'e') actionsRef.current.explode()
      else if (k === 'a') actionsRef.current.assemble()
      else if (k === 'p') {
        if (stateRef.current.powered) actionsRef.current.powerOff()
        else actionsRef.current.ignite()
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  /* ------------------------------------------------------------------ */
  /*  上传照片                                                            */
  /* ------------------------------------------------------------------ */

  const handleFiles = useCallback(
    async (files: FileList) => {
      const picked = Array.from(files).filter((f) => f.type.startsWith('image/'))
      if (!picked.length) {
        showNotice('只支持图片文件')
        return
      }
      const room = MAX_PHOTOS - photosRef.current.length
      if (room <= 0) {
        showNotice(`轨道最多放 ${MAX_PHOTOS} 张照片，请先删除几张再上传`)
        return
      }
      const list = picked.slice(0, Math.min(8, room))

      const items: PhotosItem[] = []
      const saves: Array<Promise<string>> = []
      for (let i = 0; i < list.length; i++) {
        const file = list[i]
        let src = ''
        try {
          src = URL.createObjectURL(file)
        } catch {
          src = await readAsDataURL(file)
        }
        if (!src) src = await readAsDataURL(file)
        if (!src) continue
        const aspect = await new Promise<number>((resolve) => {
          const img = new Image()
          img.onload = () => resolve(img.naturalWidth / Math.max(1, img.naturalHeight) || 0.8)
          img.onerror = () => resolve(0.8)
          img.src = src
        })
        const item: PhotosItem = {
          id: `upload-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          src,
          seed: 0,
          title: file.name.replace(/\.[^.]+$/, '').slice(0, 30) || 'a memory',
          subtitle: 'kept by you',
          aspect,
        }
        items.push(item)
        /* 存进 IndexedDB，关掉浏览器再打开照片还在（用同一个 id，方便删除时对上号） */
        saves.push(saveUpload(file, item.title, aspect, item.id))
      }

      if (!items.length) {
        showNotice('照片读取失败，换几张试试')
        return
      }

      const results = await Promise.allSettled(saves)
      const failed = results.filter((r) => r.status === 'rejected').length

      setPhotos((prev) => [...prev, ...items].slice(-MAX_PHOTOS))

      const skipped = picked.length - list.length
      if (skipped > 0) {
        showNotice(`已加入 ${items.length} 张；轨道上限 ${MAX_PHOTOS} 张，另有 ${skipped} 张没加入`)
      } else if (failed > 0) {
        showNotice(`已加入 ${items.length} 张（其中 ${failed} 张没能存到本机，刷新后会消失）`)
      } else {
        showNotice(`${items.length} 张照片已加入轨道 · 已保存到本机`)
      }
      if (!stateRef.current.galaxy) explode()
    },
    [explode, showNotice],
  )

  /* 删除照片：从轨道移除；上传的照片同步从 IndexedDB 删掉，刷新后也不会回来 */
  const removePhoto = useCallback(
    (index: number) => {
      setPhotos((prev) => {
        const target = prev[index]
        if (!target) return prev
        if (target.src?.startsWith('blob:')) URL.revokeObjectURL(target.src)
        if (target.id.startsWith('upload-')) {
          deleteUpload(target.id).catch(() => {})
        } else {
          /* 示例照片：记下来，刷新后也不再出现 */
          hideDefault(target.id)
        }
        return prev.filter((_, i) => i !== index)
      })
      setFocused(null)
      showNotice('照片已删除')
    },
    [showNotice],
  )
  removeRef.current = removePhoto

  const toggleSound = useCallback(() => {
    setSoundOn((on) => {
      chime.setEnabled(!on)
      return !on
    })
  }, [])

  const focusPhoto = focused != null ? photos[focused] ?? null : null

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#010102] text-frost">
      <Canvas
        flat
        dpr={[1, 1.75]}
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ position: [0, 7.5, 21.6], fov: 42, near: 0.1, far: 220 }}
        onCreated={({ gl }) => gl.setClearColor('#010102')}
      >
        <Scene photos={photos} focused={focused} powered={powered} onIgnite={ignite} />
      </Canvas>

      {/* 氛围：暗角 + 胶片颗粒 */}
      <div className="pointer-events-none fixed inset-0 z-10 vignette" />
      <div className="pointer-events-none fixed inset-0 z-10 film-grain" />

      <Overlay
        state={{
          entered,
          powered,
          galaxy,
          photo: focusPhoto,
          photoCount: photos.length,
          status,
          note,
          cameraOn,
          soundOn,
          flashKey,
        }}
        actions={{
          onEnter: handleEnter,
          onTogglePower: togglePower,
          onToggleGalaxy: toggleGalaxy,
          onFiles: handleFiles,
          onCloseFocus: () => setFocused(null),
          onDeletePhoto: () => {
            if (focused != null) removePhoto(focused)
          },
          onToggleSound: toggleSound,
        }}
      />

      <HandCursor visible={entered} />

      {notice && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 rounded-full border border-tiffany/25 bg-black/65 px-5 py-2 text-[9px] uppercase tracking-[0.3em] text-tiffany/85 backdrop-blur animate-fade-up">
          {notice}
        </div>
      )}

      {/* 摄像头小窗（同时是 MediaPipe 的输入源） */}
      <video
        ref={videoRef}
        muted
        playsInline
        className={`pointer-events-none fixed right-8 top-24 z-20 h-24 w-32 rounded-xl border border-tiffany/20 object-cover transition-opacity duration-700 ${
          cameraOn ? 'opacity-60' : 'opacity-0'
        }`}
        style={{ transform: 'scaleX(-1)' }}
      />

      {cameraOn && (
        <div className="pointer-events-none fixed right-8 top-[204px] z-20 flex items-center gap-2">
          <span className="h-1 w-1 animate-pulse rounded-full bg-tiffany" />
          <span className="text-[7px] uppercase tracking-[0.4em] text-tiffany/50">live tracking</span>
        </div>
      )}
    </div>
  )
}
