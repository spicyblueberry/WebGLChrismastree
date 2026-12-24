import { clamp, clamp01, signals } from '../motion'

export type GestureStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface GestureCallbacks {
  onPull: () => void
  onOpen: () => void
  onAssemble: () => void
  onPinch: () => void
  onStatus: (status: GestureStatus, detail?: string) => void
}

/* 用 BASE_URL 拼相对路径（vite base: './'）：本地根目录、GitHub Pages 子目录都能加载 */
const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe/wasm`
const MODEL_PATH = `${import.meta.env.BASE_URL}models/hand_landmarker.task`
/** 数字变焦：把手部微动放大 2 倍，操控更稳、更有“镜头感” */
const ZOOM = 2.0
const DETECT_FPS = 30

type Landmark = { x: number; y: number; z: number }

const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.4)

/**
 * GestureManager
 * ---------------
 * 1. 摄像头 → MediaPipe HandLandmarker（VIDEO 模式）
 * 2. 21 个关键点 → 拳头 / 张开 / 指向 / 捏合 / 下拉 / 旋转
 * 3. 坐标做镜像、2x 数码变焦、指数平滑，写入全局 signals
 */
export class GestureManager {
  private video: HTMLVideoElement
  private cb: GestureCallbacks
  private landmarker: unknown = null
  private stream: MediaStream | null = null
  private raf = 0
  private stopped = false
  private lastVideoTime = -1
  private lastDetect = 0
  private lastFrame = performance.now()
  private lastSeen = 0

  private smooth = { x: 0.5, y: 0.5 }
  private prev = { x: 0.5, y: 0.5 }

  private fistStartY = 0
  private fistSince = 0
  private lastFistAt = 0
  private lastRoll = 0
  private rollAccum = 0
  private spinAccum = 0
  private openSince = 0
  /** 本次捏合是否已经触发过（松开到阈值以下才重新上膛） */
  private pinching = false
  /** 本次张手动作是否已经处理过（只在“合 → 开”的上升沿触发一次） */
  private openFired = false
  /** 刚合上之后，把手放松张开不算“张手炸开”，要先再合一次 */
  private openSuppressed = false
  private lastAction = { pull: 0, open: 0, assemble: 0, pinch: 0 }

  constructor(video: HTMLVideoElement, cb: GestureCallbacks) {
    this.video = video
    this.cb = cb
  }

  async start() {
    if (this.stream) return
    this.stopped = false
    this.cb.onStatus('loading', 'WAKING THE CAMERA')

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      })
    } catch (err) {
      this.cb.onStatus('error', 'CAMERA BLOCKED — MOUSE MODE ACTIVE')
      console.warn('[gesture] getUserMedia failed', err)
      return
    }

    this.video.srcObject = this.stream
    this.video.muted = true
    this.video.playsInline = true
    try {
      await this.video.play()
    } catch {
      /* autoplay guard – user already clicked, usually fine */
    }

    this.cb.onStatus('loading', 'SUMMONING THE HAND TRACKER')

    try {
      const vision = await import('@mediapipe/tasks-vision')
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH)

      const create = async (delegate: 'GPU' | 'CPU') =>
        vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_PATH, delegate },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        })

      let landmarker
      try {
        landmarker = await create('GPU')
      } catch (gpuErr) {
        console.warn('[gesture] GPU delegate failed, falling back to CPU', gpuErr)
        landmarker = await create('CPU')
      }

      this.landmarker = landmarker
      this.cb.onStatus('ready', 'HAND TRACKING LIVE')
      this.loop()
    } catch (err) {
      console.warn('[gesture] tasks-vision failed', err)
      this.cb.onStatus('error', 'TRACKER OFFLINE — MOUSE MODE ACTIVE')
    }
  }

  stop() {
    this.stopped = true
    cancelAnimationFrame(this.raf)
    const lm = this.landmarker as { close?: () => void } | null
    lm?.close?.()
    this.landmarker = null
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    if (this.video.srcObject) this.video.srcObject = null
    signals.active = false
    signals.fist = signals.open = signals.pointing = false
    signals.pull = 0
    signals.pinch = 0
  }

  private loop = () => {
    if (this.stopped) return
    this.raf = requestAnimationFrame(this.loop)

    const now = performance.now()
    if (now - this.lastDetect < 1000 / DETECT_FPS) return
    this.lastDetect = now

    const video = this.video
    if (!this.landmarker || video.readyState < 2 || video.currentTime === this.lastVideoTime) {
      this.decay(now)
      return
    }
    this.lastVideoTime = video.currentTime

    let result: { landmarks?: Landmark[][] } | undefined
    try {
      result = (
        this.landmarker as {
          detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks?: Landmark[][] }
        }
      ).detectForVideo(video, now)
    } catch {
      return
    }

    const hand = result?.landmarks?.[0]
    if (!hand) {
      this.decay(now)
      return
    }

    this.lastSeen = now
    this.analyze(hand, now)
  }

  private decay(now: number) {
    if (now - this.lastSeen > 380) {
      signals.active = false
      signals.fist = false
      signals.open = false
      signals.pointing = false
      signals.pull = clamp(signals.pull - 0.06, 0, 1)
      signals.pinch *= 0.85
      signals.dx *= 0.8
      this.fistSince = 0
      this.lastFistAt = 0
      this.openSince = 0
      this.openFired = false
      this.openSuppressed = false
      this.pinching = false
      this.rollAccum = 0
      this.spinAccum = 0
    }
  }

  private analyze(hand: Landmark[], now: number) {
    const dt = Math.min(0.12, Math.max(0.008, (now - this.lastFrame) / 1000))
    this.lastFrame = now

    const wrist = hand[0]
    const palm = {
      x: (hand[0].x + hand[5].x + hand[9].x + hand[13].x + hand[17].x) / 5,
      y: (hand[0].y + hand[5].y + hand[9].y + hand[13].y + hand[17].y) / 5,
      z: 0,
    }
    const scale = Math.max(0.028, dist(wrist, hand[9]))

    /* ---------- 镜像 + 数码变焦 ---------- */
    const rawX = 1 - hand[8].x
    const targetX = clamp(0.5 + (rawX - 0.5) * ZOOM, 0.02, 0.98)
    const targetY = clamp(0.5 + (hand[8].y - 0.5) * ZOOM, 0.02, 0.98)

    const k = 1 - Math.exp(-16 * dt)
    this.smooth.x += (targetX - this.smooth.x) * k
    this.smooth.y += (targetY - this.smooth.y) * k

    signals.x = this.smooth.x
    signals.y = this.smooth.y
    signals.dx = clamp(this.smooth.x - this.prev.x, -0.08, 0.08)
    this.prev.x = this.smooth.x
    signals.active = true

    /* ---------- 手指伸展 ---------- */
    const tips = [8, 12, 16, 20]
    const pips = [6, 10, 14, 18]
    const ext = tips.map((t, i) => dist(hand[t], wrist) > dist(hand[pips[i]], wrist) * 1.12)
    const thumbExt = dist(hand[4], hand[9]) > dist(hand[2], hand[9]) * 1.2
    const count = ext.filter(Boolean).length

    const open = count >= 4 && thumbExt
    const pointing = ext[0] && !ext[1] && !ext[2] && !ext[3]
    const fist = count <= 1 && !thumbExt && dist(hand[8], palm) < scale * 1.5

    signals.open = open
    signals.pointing = pointing
    signals.fist = fist

    /* ---------- 捏合 ---------- */
    const pinchRatio = dist(hand[4], hand[8]) / scale
    const pinch = clamp01((0.95 - pinchRatio) / 0.55)
    signals.pinch = pinch

    /*
     * 捏合：滞回触发。
     * 以前要松开到 pinch < 0.28（拇指食指几乎完全伸直）才重新上膛，
     * 实际很多人捏完手只是半松，结果一辈子只能抓一张照片。
     * 现在松开到 0.45 以下就重新上膛；手离开画面也会重新上膛。
     */
    /* 握拳时拇指也会贴近食指：拳头不算捏合，否则一转手腕就会误抓照片 */
    if (fist) {
      this.pinching = false
    } else if (pinch > 0.62) {
      if (!this.pinching && now - this.lastAction.pinch > 500) {
        this.pinching = true
        this.lastAction.pinch = now
        this.cb.onPinch()
      }
    } else if (pinch < 0.45 || (pinch < 0.58 && now - this.lastAction.pinch > 1000)) {
      this.pinching = false
    }

    /*
     * 张手：超新星爆发。
     * 只在“合 → 开”的上升沿触发一次，手一直张着不会每 1.8 秒反复炸开；
     * 合上（重组）之后的第一次张手是「放松」，要先再合一次、再张开才会炸。
     */
    if (open) {
      if (this.openSince === 0) this.openSince = now
      if (!this.openFired && now - this.openSince > 240) {
        this.openFired = true
        if (this.openSuppressed) {
          this.openSuppressed = false
        } else if (now - this.lastAction.open > 800) {
          this.lastAction.open = now
          this.cb.onOpen()
        }
      }
    } else {
      this.openSince = 0
      this.openFired = false
    }

    /* ---------- 握拳下拉：拉灯 ---------- */
    if (fist) {
      /* 手部识别偶尔会掉一两帧：0.35 秒内的短暂丢失不清零旋转累计，否则永远转不够角度 */
      if (this.fistSince === 0 || now - this.lastFistAt > 350) {
        this.fistSince = now
        this.fistStartY = palm.y
        this.lastRoll = Math.atan2(hand[17].y - hand[5].y, hand[5].x - hand[17].x)
        this.rollAccum = 0
        this.spinAccum = 0
      }
      this.lastFistAt = now
      const pull = clamp01((palm.y - this.fistStartY) / 0.16)
      signals.pull = pull
      if (pull > 0.82 && now - this.lastAction.pull > 1400) {
        this.lastAction.pull = now
        this.fistSince = 0
        this.rollAccum = 0
        this.cb.onPull()
      }

      /* ---------- 握拳旋转：重新凝聚 ---------- */
      const roll = Math.atan2(hand[17].y - hand[5].y, hand[5].x - hand[17].x)
      let delta = roll - this.lastRoll
      if (delta > Math.PI) delta -= Math.PI * 2
      if (delta < -Math.PI) delta += Math.PI * 2
      this.lastRoll = roll
      /* 单帧跳变过大（关键点抖动）不计入 */
      if (Math.abs(delta) < 0.9) this.rollAccum += delta
      signals.spin = this.rollAccum

      if (Math.abs(this.rollAccum) > 0.95 && now - this.lastAction.assemble > 1500) {
        this.lastAction.assemble = now
        this.rollAccum = 0
        /* 合上之后的第一次张手算放松，不要马上又炸开 */
        this.openSuppressed = true
        this.cb.onAssemble()
      }
    } else {
      if (now - this.lastFistAt > 350) {
        this.fistSince = 0
        this.rollAccum = 0
        signals.pull = clamp(signals.pull - dt * 3.2, 0, 1)
        signals.spin = 0
      }
    }
  }
}
