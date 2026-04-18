import {
  CircleNotchIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
} from '@phosphor-icons/react'
import type { ConnectionStatus } from '../types'

interface Props {
  status: ConnectionStatus
  onStart: () => void
  onPause: () => void
  onResume: () => void
  onStop: () => void
}

export function StartStopButton({
  status,
  onStart,
  onPause,
  onResume,
  onStop,
}: Props) {
  const isBusy =
    status === 'connecting' ||
    status === 'downloading-model' ||
    status === 'initializing-model'
  const isRecording = status === 'recording'
  const isPaused = status === 'paused'

  if (isBusy) {
    const label =
      status === 'connecting'
        ? 'connecting'
        : status === 'downloading-model'
          ? 'downloading'
          : 'initializing'
    return (
      <button
        disabled
        className="h-12 pl-5 pr-7 rounded-full bg-ink-800 text-paper-300 text-[13px] tracking-[0.08em] uppercase font-medium flex items-center gap-3 cursor-not-allowed border border-ink-700"
      >
        <CircleNotchIcon weight="bold" size={16} className="spin-slow text-sage-400" />
        <span>{label}</span>
      </button>
    )
  }

  if (isRecording) {
    return (
      <div className="flex items-center gap-2">
        <button
          onClick={onPause}
          className="h-12 pl-5 pr-6 rounded-full bg-sage-500/12 text-sage-400 text-[13px] tracking-[0.08em] uppercase font-semibold flex items-center gap-2.5 border border-sage-500/40 hover:bg-sage-500/22 hover:border-sage-500/70 transition-all"
          aria-label="Pause"
        >
          <PauseIcon weight="fill" size={13} />
          <span>pause</span>
        </button>
        <StopButton onStop={onStop} />
      </div>
    )
  }

  if (isPaused) {
    return (
      <div className="flex items-center gap-2">
        <button
          onClick={onResume}
          className="h-12 pl-5 pr-7 rounded-full bg-sage-500 text-ink-950 text-[13px] tracking-[0.08em] uppercase font-bold flex items-center gap-2.5 shadow-[0_10px_28px_-10px_rgba(143,168,140,0.55)] hover:bg-sage-400 active:scale-[0.985] transition-all"
          aria-label="Resume"
        >
          <PlayIcon weight="fill" size={14} />
          <span>resume</span>
        </button>
        <StopButton onStop={onStop} />
      </div>
    )
  }

  return (
    <button
      onClick={onStart}
      className="group relative h-12 pl-5 pr-7 rounded-full bg-sage-500 text-ink-950 text-[13px] tracking-[0.08em] uppercase font-bold flex items-center gap-3 shadow-[0_10px_30px_-10px_rgba(143,168,140,0.55)] hover:bg-sage-400 hover:shadow-[0_14px_40px_-10px_rgba(163,189,159,0.8)] active:scale-[0.985] transition-all"
    >
      <span
        aria-hidden
        className="absolute inset-x-5 top-0 h-px bg-linear-to-r from-transparent via-sage-200 to-transparent opacity-80"
      />
      <PlayIcon weight="fill" size={14} />
      <span>start recording</span>
    </button>
  )
}

function StopButton({ onStop }: { onStop: () => void }) {
  return (
    <button
      onClick={onStop}
      className="h-12 pl-5 pr-6 rounded-full bg-signal-red/10 text-signal-red text-[13px] tracking-[0.08em] uppercase font-semibold flex items-center gap-2.5 border border-signal-red/35 hover:bg-signal-red/20 hover:border-signal-red/60 transition-all"
      aria-label="Stop"
    >
      <span className="relative grid place-items-center w-4 h-4">
        <span className="absolute inset-0 rounded-sm bg-signal-red/25 breathe" />
        <StopIcon weight="fill" size={12} className="relative" />
      </span>
      <span>stop</span>
    </button>
  )
}
