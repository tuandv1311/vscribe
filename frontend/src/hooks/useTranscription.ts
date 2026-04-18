import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AudioLevel,
  ClientMessage,
  ConnectionStatus,
  ModelProgress,
  ServerMessage,
  TranscriptLine,
} from '../types'

const WS_URL = 'ws://127.0.0.1:58472/ws'

export function useTranscription() {
  const [status, setStatus] = useState<ConnectionStatus>('disconnected')
  const [lines, setLines] = useState<TranscriptLine[]>([])
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<ModelProgress | null>(null)
  const [level, setLevel] = useState<AudioLevel | null>(null)
  const wsRef = useRef<WebSocket | null>(null)

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return
    setStatus('connecting')
    setError(null)

    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    // Guard against stale handlers firing (StrictMode double-mount, reconnects)
    const isCurrent = () => wsRef.current === ws

    ws.onopen = () => {
      if (!isCurrent()) return
      setStatus('connected')
      setError(null)
    }

    ws.onmessage = (evt) => {
      if (!isCurrent()) return
      try {
        const msg = JSON.parse(evt.data) as ServerMessage
        switch (msg.type) {
          case 'progress':
            if (msg.phase === 'downloading') {
              setStatus('downloading-model')
              setProgress({
                phase: 'downloading',
                downloaded: msg.downloaded ?? 0,
                total: msg.total ?? 0,
              })
            } else if (msg.phase === 'initializing') {
              setStatus('initializing-model')
              setProgress({
                phase: 'initializing',
                downloaded: msg.downloaded ?? 0,
                total: msg.total ?? 0,
              })
            } else if (msg.phase === 'ready') {
              setProgress({ phase: 'ready', downloaded: 0, total: 0 })
            }
            break
          case 'ready':
            setStatus('recording')
            setProgress(null)
            break
          case 'partial':
            if (msg.text) {
              setLines((prev) => [
                ...prev,
                {
                  id: `${msg.ts ?? Date.now()}-${prev.length}`,
                  ts: msg.ts ?? Date.now() / 1000,
                  text: msg.text!,
                },
              ])
            }
            break
          case 'level':
            if (typeof msg.rms === 'number') {
              setLevel({
                rms: msg.rms,
                gated: msg.gated ?? false,
                threshold: msg.threshold ?? 0.006,
              })
            }
            break
          case 'threshold_updated':
            setLevel((prev) =>
              prev
                ? { ...prev, threshold: msg.threshold ?? prev.threshold }
                : prev,
            )
            break
          case 'error':
            setError(msg.message ?? 'Unknown error')
            setStatus('error')
            setProgress(null)
            break
          case 'stopped':
            setStatus('connected')
            setProgress(null)
            setLevel(null)
            break
          case 'paused':
            setStatus('paused')
            break
          case 'resumed':
            setStatus('recording')
            break
        }
      } catch (e) {
        console.error('Parse error:', e)
      }
    }

    ws.onerror = () => {
      if (!isCurrent()) return
      setError('Không kết nối được backend. Python server đã chạy chưa?')
      setStatus('error')
    }

    ws.onclose = () => {
      if (!isCurrent()) return
      setStatus('disconnected')
      wsRef.current = null
    }
  }, [])

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg))
    }
  }, [])

  const start = useCallback(
    (device: number | null = null, model: string | null = null) => {
      connect()
      const doStart = () => {
        setStatus('downloading-model')
        send({ type: 'start', device, model })
      }

      const ws = wsRef.current
      if (ws?.readyState === WebSocket.OPEN) {
        doStart()
      } else if (ws) {
        ws.addEventListener('open', doStart, { once: true })
      }
    },
    [connect, send],
  )

  const stop = useCallback(() => {
    send({ type: 'stop' })
  }, [send])

  const pause = useCallback(() => {
    send({ type: 'pause' })
  }, [send])

  const resume = useCallback(() => {
    send({ type: 'resume' })
  }, [send])

  const setThreshold = useCallback(
    (threshold: number) => {
      send({ type: 'set_threshold', threshold })
    },
    [send],
  )

  const clear = useCallback(() => {
    setLines([])
  }, [])

  // Auto-connect WebSocket on mount so the UI shows "ready" as soon as the
  // backend is reachable, instead of waiting for the first START click.
  useEffect(() => {
    connect()
    return () => {
      wsRef.current?.close()
    }
  }, [connect])

  return {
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
  }
}
