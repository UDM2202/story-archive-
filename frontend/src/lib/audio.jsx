import { createContext, useCallback, useContext, useEffect, useState } from 'react'

/*
 * Forge soundscape, synthesised with the Web Audio API (no audio files to ship):
 *   crackle  - looping fire bed: brown-noise rumble + randomly timed crackle pops
 *   roar     - enraged flame burst when the word cap is reached
 *   anvil    - heavy metallic strike when a story is sealed
 */

function noiseBuffer(ctx, seconds, fill) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  fill(buf.getChannelData(0), ctx.sampleRate)
  return buf
}

function brown(data, gain = 1) {
  let last = 0
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    data[i] += last * 3.5 * gain
  }
}

class ForgeAudio {
  ctx = null
  master = null
  crackle = null
  muted = false

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.9
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
    return this.ctx
  }

  setMuted(m) {
    this.muted = m
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05)
  }

  // ---------- crackling fire loop ----------
  startCrackle() {
    const ctx = this.ensure()
    if (!ctx || this.crackle) return
    const buf = noiseBuffer(ctx, 6, (d, sr) => {
      brown(d, 0.5)
      // crackle pops: short, sharp decaying noise bursts at random times
      const pops = 70
      for (let p = 0; p < pops; p++) {
        const start = Math.floor(Math.random() * (d.length - sr * 0.05))
        const len = Math.floor(sr * (0.002 + Math.random() * 0.012))
        const amp = 0.15 + Math.random() * 0.6
        for (let i = 0; i < len; i++) d[start + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (len / 4))
      }
    })
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 60
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 5200
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.6)
    src.connect(hp).connect(lp).connect(gain).connect(this.master)
    src.start()
    this.crackle = { src, gain, lp }
  }

  setCrackleIntensity(enraged) {
    if (!this.crackle) return
    const t = this.ctx.currentTime
    this.crackle.gain.gain.setTargetAtTime(enraged ? 0.55 : 0.35, t, 0.3)
    this.crackle.lp.frequency.setTargetAtTime(enraged ? 2600 : 5200, t, 0.3)
  }

  stopCrackle() {
    if (!this.crackle) return
    const { src, gain } = this.crackle
    const t = this.ctx.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setTargetAtTime(0, t, 0.25)
    src.stop(t + 1.2)
    this.crackle = null
  }

  // ---------- enraged roar ----------
  roar() {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const dur = 2.6
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer(ctx, dur, (d) => {
      brown(d, 1)
      for (let i = 0; i < d.length; i++) d[i] += (Math.random() * 2 - 1) * 0.25
    })
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 4
    lp.frequency.setValueAtTime(220, t)
    lp.frequency.exponentialRampToValueAtTime(1800, t + 0.35)
    lp.frequency.exponentialRampToValueAtTime(260, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(1.1, t + 0.18)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(lp).connect(g).connect(this.master)
    src.start(t)

    // low growl underneath
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(48, t)
    osc.frequency.linearRampToValueAtTime(70, t + 0.3)
    osc.frequency.linearRampToValueAtTime(40, t + dur)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 11
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 6
    lfo.connect(lfoGain).connect(osc.frequency)
    const olp = ctx.createBiquadFilter()
    olp.type = 'lowpass'
    olp.frequency.value = 320
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.0001, t)
    og.gain.exponentialRampToValueAtTime(0.45, t + 0.2)
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(olp).connect(og).connect(this.master)
    osc.start(t)
    lfo.start(t)
    osc.stop(t + dur)
    lfo.stop(t + dur)
  }

  // ---------- anvil seal ----------
  anvil() {
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime
    const base = 392
    // inharmonic partials of a struck steel block
    ;[
      [1, 0.5, 2.4],
      [2.32, 0.35, 1.7],
      [4.25, 0.22, 1.1],
      [6.63, 0.14, 0.7],
      [9.38, 0.08, 0.45],
    ].forEach(([ratio, amp, decay]) => {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = base * ratio
      const g = ctx.createGain()
      g.gain.setValueAtTime(amp, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
      o.connect(g).connect(this.master)
      o.start(t)
      o.stop(t + decay + 0.05)
    })
    // hammer transient
    const hit = ctx.createBufferSource()
    hit.buffer = noiseBuffer(ctx, 0.08, (d) => {
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length / 8))
    })
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 1800
    const hg = ctx.createGain()
    hg.gain.value = 0.9
    hit.connect(hp).connect(hg).connect(this.master)
    hit.start(t)
    // body thud
    const thud = ctx.createOscillator()
    thud.frequency.setValueAtTime(130, t)
    thud.frequency.exponentialRampToValueAtTime(45, t + 0.35)
    const tg = ctx.createGain()
    tg.gain.setValueAtTime(0.8, t)
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
    thud.connect(tg).connect(this.master)
    thud.start(t)
    thud.stop(t + 0.55)
  }
}

export const forgeAudio = new ForgeAudio()

const AudioCtx = createContext(null)
const MUTE_KEY = 'oa.muted'

export function AudioProvider({ children }) {
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1')
  useEffect(() => {
    forgeAudio.setMuted(muted)
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  }, [muted])
  const toggle = useCallback(() => setMuted((m) => !m), [])
  return <AudioCtx.Provider value={{ muted, toggle }}>{children}</AudioCtx.Provider>
}

export const useAudio = () => useContext(AudioCtx)
