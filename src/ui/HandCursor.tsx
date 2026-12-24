import { useEffect, useRef } from 'react'
import { motion, signals } from '../motion'

/**
 * 手势光标：空心圆环 → 捏合时变成实心呼吸小点。
 * 只在 rAF 里改 transform，不触发 React 渲染。
 */
export function HandCursor({ visible }: { visible: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const dot = useRef<HTMLDivElement>(null)
  const grab = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const el = root.current
      if (!el) return

      const active = signals.active && visible
      el.style.opacity = active ? '1' : '0'
      el.style.transform = `translate3d(${signals.x * window.innerWidth}px, ${signals.y * window.innerHeight}px, 0)`

      const pinch = signals.pinch
      const hovering = motion.hover >= 0 && motion.focus < 0

      if (ring.current) {
        const s = 1 - pinch * 0.28 + (hovering ? 0.18 : 0)
        ring.current.style.transform = `scale(${s})`
        ring.current.style.borderColor = hovering
          ? 'rgba(242,220,176,0.85)'
          : `rgba(129,216,208,${0.35 + pinch * 0.5})`
      }
      if (dot.current) {
        dot.current.style.opacity = String(Math.max(pinch, hovering ? 0.55 : 0))
        dot.current.style.transform = `scale(${0.6 + pinch * 1.1})`
      }
      if (grab.current) {
        grab.current.style.opacity = hovering ? '0.9' : '0'
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [visible])

  return (
    <div
      ref={root}
      className="pointer-events-none fixed left-0 top-0 z-40 will-change-transform"
      style={{ opacity: 0, transition: 'opacity 0.45s ease' }}
    >
      <div className="relative h-12 w-12" style={{ transform: 'translate(-50%, -50%)' }}>
        <div
          ref={ring}
          className="absolute inset-0 rounded-full border transition-[border-color] duration-300"
          style={{ borderColor: 'rgba(129,216,208,0.4)' }}
        />
        <div
          ref={dot}
          className="absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full bg-tiffany shadow-[0_0_16px_#81d8d0]"
          style={{ marginLeft: -5, marginTop: -5, opacity: 0, transform: 'scale(0.6)' }}
        />
        <div
          ref={grab}
          className="absolute inset-0 rounded-full border border-champagne/70 opacity-0 transition-opacity duration-300"
          style={{ transform: 'scale(1.35)' }}
        />
      </div>
    </div>
  )
}
