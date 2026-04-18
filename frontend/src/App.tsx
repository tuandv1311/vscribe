import { useEffect, useMemo, useState } from 'react'
import { ActionBar } from './components/ActionBar'
import { DevicePicker } from './components/DevicePicker'
import { LevelMeter } from './components/LevelMeter'
import { ProgressOverlay } from './components/ProgressOverlay'
import { Select, type SelectOption } from './components/Select'
import { StartStopButton } from './components/StartStopButton'
import { StatusBar } from './components/StatusBar'
import {
  ThresholdControl,
  loadStoredThreshold,
} from './components/ThresholdControl'
import { TranscriptView } from './components/TranscriptView'
import { useDevices } from './hooks/useDevices'
import { useTranscription } from './hooks/useTranscription'

const MODELS: SelectOption<string>[] = [
  {
    value: 'CohereLabs/cohere-transcribe-03-2026',
    label: 'Cohere · Transcribe',
    hint: '~4.1 GB · SOTA 2026 · #1 Open ASR Leaderboard',
  },
  {
    value: 'vinai/PhoWhisper-small',
    label: 'PhoWhisper · small',
    hint: '~1 GB · nhanh, realtime mượt',
  },
  {
    value: 'vinai/PhoWhisper-medium',
    label: 'PhoWhisper · medium',
    hint: '~3 GB · cân bằng',
  },
  {
    value: 'vinai/PhoWhisper-large',
    label: 'PhoWhisper · large',
    hint: '~6 GB · tiếng Việt thuần, chính xác',
  },
  {
    value: 'openai/whisper-large-v3',
    label: 'Whisper · large-v3',
    hint: '~3 GB · multilingual, mix Anh-Việt',
  },
]

function App() {
  const { devices, error: deviceError } = useDevices()
  const {
    status,
    lines,
    error,
    progress,
    level,
    start,
    stop,
    pause,
    resume,
    clear,
    setThreshold,
  } = useTranscription()

  const [selectedDevice, setSelectedDevice] = useState<number | null>(null)
  const [model, setModel] = useState(MODELS[0].value)
  const [threshold, setThresholdLocal] = useState(() => loadStoredThreshold(0.006))
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    if (status === 'recording' && startedAt === null) {
      setStartedAt(Date.now())
    }
    if (
      status !== 'recording' &&
      status !== 'paused' &&
      status !== 'downloading-model' &&
      status !== 'initializing-model'
    ) {
      setStartedAt(null)
      setElapsedMs(0)
    }
  }, [status, startedAt])

  useEffect(() => {
    if (startedAt === null || status === 'paused') return
    const tick = () => setElapsedMs(Date.now() - startedAt)
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [startedAt, status])

  const handleStart = () => {
    clear()
    start(selectedDevice, model)
    // Push saved threshold right after connection settles
    setTimeout(() => setThreshold(threshold), 150)
  }

  const handleThresholdChange = (v: number) => {
    setThresholdLocal(v)
    setThreshold(v)
  }

  // Keyboard / menu bar shortcuts (Electron only)
  useEffect(() => {
    const bridge = window.vscribe
    if (!bridge) return
    const offToggle = bridge.onMenuCommand('menu:toggle-record', () => {
      if (status === 'recording') pause()
      else if (status === 'paused') resume()
      else if (status === 'ready' || status === 'connected' || status === 'error')
        handleStart()
    })
    const offStop = bridge.onMenuCommand('menu:stop-record', () => {
      if (status === 'recording' || status === 'paused') stop()
    })
    const offNew = bridge.onMenuCommand('menu:new-session', () => {
      if (status === 'recording' || status === 'paused') stop()
      clear()
    })
    return () => {
      offToggle()
      offStop()
      offNew()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  const controlsDisabled = useMemo(
    () =>
      status === 'recording' ||
      status === 'paused' ||
      status === 'downloading-model' ||
      status === 'initializing-model',
    [status],
  )

  return (
    <div className="relative flex flex-col h-screen">
      {/* ── Header ──────────────────────────────────────────────── */}
      <header
        className="relative flex items-center justify-between pl-24 pr-8 py-5 border-b border-ink-800"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-3">
          <div className="relative w-9 h-9 rounded-lg bg-linear-to-br from-sage-400 to-sage-700 grid place-items-center shadow-[0_4px_14px_-4px_rgba(143,168,140,0.5)]">
            <span
              aria-hidden
              className="absolute inset-x-1.5 top-0 h-px bg-linear-to-r from-transparent via-sage-200 to-transparent"
            />
            <span className="text-[18px] text-ink-950 font-extrabold leading-none tracking-[-0.04em]">
              V
            </span>
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[15px] text-paper-50 font-bold tracking-[-0.01em]">
              V · scribe
            </span>
            <span className="text-[10px] tracking-[0.22em] uppercase text-paper-400 font-semibold mt-1.5">
              realtime transcription
            </span>
          </div>
        </div>

        <div style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <StatusBar status={status} error={error ?? deviceError} elapsedMs={elapsedMs} />
        </div>

        {/* thin accent hairline */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-linear-to-r from-transparent via-sage-500/20 to-transparent"
        />
      </header>

      {/* ── Controls ────────────────────────────────────────────── */}
      <div className="px-8 py-6 border-b border-ink-800 flex items-end gap-5 flex-wrap">
        <DevicePicker
          devices={devices}
          value={selectedDevice}
          onChange={setSelectedDevice}
          disabled={controlsDisabled}
        />

        <Select
          label="Model"
          options={MODELS}
          value={model}
          onChange={setModel}
          disabled={controlsDisabled}
          className="w-full sm:w-72"
        />

        <div className="flex-1" />

        <StartStopButton
          status={status}
          onStart={handleStart}
          onPause={pause}
          onResume={resume}
          onStop={stop}
        />
      </div>

      {/* ── Transcript ──────────────────────────────────────────── */}
      <TranscriptView
        lines={lines}
        isRecording={status === 'recording' || status === 'paused'}
      />

      {/* ── Footer ──────────────────────────────────────────────── */}
      <footer className="flex items-center justify-between gap-6 px-8 py-4 border-t border-ink-800">
        <div className="flex items-center gap-6 flex-wrap">
          <div className="text-[11px] tracking-[0.2em] uppercase text-paper-400 font-medium tabular-nums">
            {lines.length > 0 ? (
              <>
                <span className="text-paper-200">{lines.length}</span> segments
              </>
            ) : (
              <span>—</span>
            )}
          </div>
          {(status === 'recording' || status === 'paused') && <LevelMeter level={level} />}
          <ThresholdControl value={threshold} onChange={handleThresholdChange} />
        </div>
        <ActionBar lines={lines} />
      </footer>

      {/* ── Overlays ────────────────────────────────────────────── */}
      <ProgressOverlay progress={progress} modelName={model} />
    </div>
  )
}

export default App
