import type { AudioLevel } from '../types'

interface Props {
  level: AudioLevel | null
}

/**
 * Maps linear RMS [0..1] onto a 0..100% bar using a log-style curve so the
 * useful range (0.001 → 0.3) is visible on a narrow meter.
 */
function rmsToPercent(rms: number): number {
  if (rms <= 0) return 0
  // Map ~0.001 → 0%, ~0.3 → 100% on a log scale.
  const minDb = -60
  const db = Math.max(minDb, 20 * Math.log10(rms))
  return Math.max(0, Math.min(100, ((db - minDb) / (0 - minDb)) * 100))
}

export function LevelMeter({ level }: Props) {
  const rms = level?.rms ?? 0
  const threshold = level?.threshold ?? 0.006
  const gated = level?.gated ?? true

  const pct = rmsToPercent(rms)
  const threshPct = rmsToPercent(threshold)

  return (
    <div className="flex items-center gap-3 min-w-[260px]">
      <span className="text-[10px] tracking-[0.22em] uppercase font-semibold text-paper-400">
        level
      </span>

      <div className="relative flex-1 h-2 rounded-full bg-ink-800 border border-ink-700 overflow-hidden">
        {/* Gated portion of the bar (below threshold) */}
        <div
          className="absolute inset-y-0 left-0 bg-paper-400/35 transition-[width] duration-75"
          style={{ width: `${Math.min(pct, threshPct)}%` }}
        />
        {/* Active portion (above threshold) */}
        {pct > threshPct && (
          <div
            className="absolute inset-y-0 bg-sage-400 transition-[width] duration-75"
            style={{
              left: `${threshPct}%`,
              width: `${pct - threshPct}%`,
            }}
          />
        )}
        {/* Threshold marker */}
        <span
          className="absolute inset-y-[-2px] w-[1.5px] bg-sage-500"
          style={{ left: `${threshPct}%` }}
          aria-hidden
        />
      </div>

      <div className="flex items-baseline gap-1 min-w-[54px] justify-end">
        <span
          className={`tabular-nums text-[11px] font-medium ${gated ? 'text-paper-400' : 'text-sage-400'}`}
        >
          {rms.toFixed(3)}
        </span>
      </div>
    </div>
  )
}
