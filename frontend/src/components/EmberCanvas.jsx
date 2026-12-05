import { useEffect, useRef } from 'react'

/*
 * Ember particles that rise around the Forge frame.
 *   idle    - a few dormant, dim embers drifting along the bottom edge
 *   active  - warm gold/orange embers streaming up all sides
 *   enraged - dense, fast, deep red embers
 */
const MODES = {
  idle: { rate: 0.12, hue: [28, 38], sat: 70, light: [35, 50], speed: [0.15, 0.35], size: [0.6, 1.4], life: [140, 220] },
  active: { rate: 1.4, hue: [26, 46], sat: 95, light: [50, 68], speed: [0.5, 1.3], size: [0.8, 2.2], life: [70, 140] },
  enraged: { rate: 3.2, hue: [355, 372], sat: 100, light: [42, 58], speed: [1.0, 2.4], size: [1, 2.8], life: [50, 110] },
}

const rand = (a, b) => a + Math.random() * (b - a)

export default function EmberCanvas({ mode }) {
  const canvasRef = useRef(null)
  const modeRef = useRef(mode)
  modeRef.current = mode

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0
    let h = 0
    let raf = 0
    let acc = 0
    const parts = []
    const PAD = 24 // canvas extends past the frame by this much on each side

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const r = canvas.getBoundingClientRect()
      w = r.width
      h = r.height
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()

    const spawn = (cfg, m) => {
      // emit from the frame edges; idle embers only smoulder at the base
      const edge = m === 'idle' ? 0 : Math.random()
      let x
      let y
      if (edge < 0.55) {
        x = rand(PAD, w - PAD)
        y = h - PAD + rand(-3, 3)
      } else if (edge < 0.775) {
        x = PAD + rand(-3, 3)
        y = rand(PAD, h - PAD)
      } else {
        x = w - PAD + rand(-3, 3)
        y = rand(PAD, h - PAD)
      }
      const life = rand(...cfg.life)
      parts.push({
        x,
        y,
        vx: rand(-0.3, 0.3),
        vy: -rand(...cfg.speed),
        r: rand(...cfg.size),
        hue: rand(...cfg.hue) % 360,
        sat: cfg.sat,
        light: rand(...cfg.light),
        life,
        max: life,
        wob: rand(0, Math.PI * 2),
      })
    }

    const tick = () => {
      const m = modeRef.current
      const cfg = MODES[m] || MODES.idle
      acc += reduced ? cfg.rate * 0.25 : cfg.rate
      while (acc >= 1) {
        spawn(cfg, m)
        acc -= 1
      }
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]
        p.life -= 1
        if (p.life <= 0 || p.y < -10) {
          parts.splice(i, 1)
          continue
        }
        p.wob += 0.08
        p.x += p.vx + Math.sin(p.wob) * 0.25
        p.y += p.vy
        const a = Math.max(0, p.life / p.max) * (m === 'idle' ? 0.45 : 0.95)
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4)
        g.addColorStop(0, `hsla(${p.hue}, ${p.sat}%, ${p.light + 20}%, ${a})`)
        g.addColorStop(0.35, `hsla(${p.hue}, ${p.sat}%, ${p.light}%, ${a * 0.6})`)
        g.addColorStop(1, `hsla(${p.hue}, ${p.sat}%, ${p.light}%, 0)`)
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalCompositeOperation = 'source-over'
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className="embers" aria-hidden="true" />
}
