import type { ConnectionStatus } from '../types'

interface Props {
  status: ConnectionStatus
  error: string | null
  elapsedMs: number
}

function formatElapsed(ms: number): string {
  const s = Math.floor(ms / 1000)
  const hh = Math.floor(s / 3600).toString().padStart(2, '0')
  const mm = Math.floor((s % 3600) / 60).toString().padStart(2, '0')
  const ss = (s % 60).toString().padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  disconnected: 'offline',
  connecting: 'connecting',
  connected: 'ready',
  'downloading-model': 'downloading model',
  'initializing-model': 'initializing',
  ready: 'ready',
  recording: 'recording',
  paused: 'paused',
  error: 'error',
}

const STATUS_DOT: Record<ConnectionStatus, string> = {
  disconnected: 'bg-paper-400/50',
  connecting: 'bg-sage-400',
  connected: 'bg-sage-500',
  'downloading-model': 'bg-sage-400',
  'initializing-model': 'bg-sage-400',
  ready: 'bg-sage-500',
  recording: 'bg-signal-red',
  paused: 'bg-paper-200',
  error: 'bg-signal-red',
}

export function StatusBar({ status, error, elapsedMs }: Props) {
  const label = error ?? STATUS_LABEL[status]
  const isPulsing =
    status === 'recording' ||
    status === 'paused' ||
    status === 'connecting' ||
    status === 'downloading-model' ||
    status === 'initializing-model'

  return (
    <div className="flex items-center gap-3 text-[11px] tracking-[0.2em] uppercase font-medium">
      <div className="flex items-center gap-2.5">
        <span className="relative grid place-items-center w-3 h-3">
          {isPulsing && (
            <span
              className={`absolute inset-0 rounded-full ${STATUS_DOT[status]} opacity-40 breathe`}
            />
          )}
          <span className={`relative w-1.5 h-1.5 rounded-full ${STATUS_DOT[status]}`} />
        </span>
        <span className={error ? 'text-signal-red' : 'text-paper-300'}>{label}</span>
      </div>

      {(status === 'recording' || status === 'paused') && (
        <>
          <span className="text-paper-500 tracking-normal">·</span>
          <span
            className={`tabular-nums tracking-wider ${
              status === 'paused' ? 'text-paper-300' : 'text-sage-400'
            }`}
          >
            {formatElapsed(elapsedMs)}
          </span>
        </>
      )}
    </div>
  )
}
