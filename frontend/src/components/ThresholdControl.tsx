import { useEffect, useState } from 'react'
import { MinusIcon, PlusIcon } from '@phosphor-icons/react'

interface Props {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
}

const LS_KEY = 'vscribe:gate_threshold'

export function ThresholdControl({
  value,
  onChange,
  min = 0,
  max = 0.05,
  step = 0.001,
}: Props) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v))
  const [local, setLocal] = useState(value.toFixed(3))

  useEffect(() => {
    setLocal(value.toFixed(3))
  }, [value])

  const commit = (v: number) => {
    const c = clamp(Number(v.toFixed(4)))
    onChange(c)
    localStorage.setItem(LS_KEY, String(c))
  }

  const bump = (delta: number) => commit(value + delta)

  const sliderPct = ((value - min) / (max - min)) * 100

  return (
    <div className="flex items-center gap-3">
      <span className="text-[10px] tracking-[0.22em] uppercase font-semibold text-paper-400">
        gate
      </span>

      <div className="flex items-center gap-1.5 bg-ink-900 border border-ink-700 rounded-full h-8 px-1.5">
        <button
          type="button"
          onClick={() => bump(-step)}
          disabled={value <= min}
          className="grid place-items-center w-6 h-6 rounded-full text-paper-300 hover:text-paper-100 hover:bg-ink-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          aria-label="Giảm threshold"
        >
          <MinusIcon weight="bold" size={12} />
        </button>

        <input
          type="text"
          inputMode="decimal"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => {
            const v = parseFloat(local)
            if (!Number.isNaN(v)) commit(v)
            else setLocal(value.toFixed(3))
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
          className="w-14 bg-transparent text-center tabular-nums text-[12px] font-medium text-paper-100 focus:outline-none focus:text-sage-400"
        />

        <button
          type="button"
          onClick={() => bump(step)}
          disabled={value >= max}
          className="grid place-items-center w-6 h-6 rounded-full text-paper-300 hover:text-paper-100 hover:bg-ink-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          aria-label="Tăng threshold"
        >
          <PlusIcon weight="bold" size={12} />
        </button>
      </div>

      <div className="relative w-24 h-1.5 rounded-full bg-ink-800 border border-ink-700 group cursor-pointer">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => commit(parseFloat(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div
          className="absolute inset-y-0 left-0 bg-sage-500 rounded-full pointer-events-none"
          style={{ width: `${sliderPct}%` }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-sage-400 border border-sage-300 rounded-full pointer-events-none -translate-x-1/2"
          style={{ left: `${sliderPct}%` }}
        />
      </div>
    </div>
  )
}

export function loadStoredThreshold(fallback: number = 0.008): number {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw === null) return fallback
    const n = parseFloat(raw)
    if (Number.isNaN(n)) return fallback
    return n
  } catch {
    return fallback
  }
}
