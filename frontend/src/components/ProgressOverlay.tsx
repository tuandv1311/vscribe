import { CircleNotchIcon } from '@phosphor-icons/react'
import type { ModelProgress } from '../types'

interface Props {
  progress: ModelProgress | null
  modelName: string
}

function formatMB(bytes: number): string {
  const mb = bytes / (1024 * 1024)
  if (mb < 1024) return `${mb.toFixed(0)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

export function ProgressOverlay({ progress, modelName }: Props) {
  if (!progress || progress.phase === 'ready') return null

  const isDownloading = progress.phase === 'downloading'
  const isInitializing = progress.phase === 'initializing'
  const pct =
    progress.total > 0 ? Math.min(100, (progress.downloaded / progress.total) * 100) : 0

  const shortModel = modelName.replace('vinai/', '').replace('openai/', '')

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink-950/88 backdrop-blur-md fade-in">
      <div className="relative w-[460px] max-w-[92vw] mx-4 p-8 rounded-2xl bg-ink-900/90 border border-ink-700 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.7)] soft-rise">
        <div
          aria-hidden
          className="absolute inset-x-6 top-0 h-px bg-linear-to-r from-transparent via-sage-500/60 to-transparent"
        />

        <div className="flex items-center gap-3 mb-7">
          <span className="relative grid place-items-center w-9 h-9 rounded-lg bg-sage-500/10 border border-sage-500/30">
            <CircleNotchIcon
              weight="bold"
              size={16}
              className="spin-slow text-sage-400"
            />
          </span>
          <div className="leading-tight">
            <p className="text-[10px] tracking-[0.22em] uppercase text-paper-400 font-semibold">
              {isDownloading ? 'downloading' : 'initializing'}
            </p>
            <p className="text-[20px] font-bold text-paper-50 leading-tight mt-1 tracking-[-0.015em]">
              {isDownloading ? 'tải model' : 'khởi tạo'}
            </p>
          </div>
          <div className="flex-1" />
          <span className="text-[10px] tracking-wider text-paper-400 truncate max-w-[160px] font-medium">
            {shortModel}
          </span>
        </div>

        {isDownloading && (
          <>
            <div className="flex items-baseline justify-between mb-4">
              <div className="flex items-baseline gap-2">
                <span className="text-[44px] font-light leading-none text-paper-50 tabular-nums tracking-tight">
                  {formatMB(progress.downloaded)}
                </span>
                <span className="text-[12px] text-paper-400 tabular-nums font-medium">
                  / {progress.total ? formatMB(progress.total) : '— —'}
                </span>
              </div>
              <span className="text-[12px] text-sage-400 tabular-nums font-semibold">
                {pct.toFixed(1)}%
              </span>
            </div>

            <div className="relative h-[3px] rounded-full bg-ink-700 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-linear-to-r from-sage-600 via-sage-500 to-sage-300 rounded-full transition-[width] duration-500 ease-out"
                style={{ width: `${pct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 shimmer rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>

            <p className="mt-5 text-[10px] tracking-[0.18em] uppercase text-paper-400 font-medium">
              Lần đầu tải ~3–5 phút · lần sau <span className="text-paper-200">instant</span>
            </p>
          </>
        )}

        {isInitializing && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[12px] text-paper-300 font-medium tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-sage-400 breathe" />
              loading weights vào Metal GPU…
            </div>
            <div className="h-[3px] rounded-full bg-ink-700 overflow-hidden">
              <div className="h-full w-full bg-linear-to-r from-transparent via-sage-500 to-transparent shimmer" />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
