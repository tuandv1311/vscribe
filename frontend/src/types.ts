export interface AudioDevice {
  index: number
  name: string
  channels: number
  sample_rate: number
}

export interface TranscriptLine {
  id: string
  ts: number
  text: string
}

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'downloading-model'
  | 'initializing-model'
  | 'ready'
  | 'recording'
  | 'paused'
  | 'error'

export interface ModelProgress {
  phase: 'downloading' | 'initializing' | 'ready'
  downloaded: number
  total: number
}

export interface AudioLevel {
  rms: number
  gated: boolean
  threshold: number
}

export interface ServerMessage {
  type:
    | 'ready'
    | 'partial'
    | 'error'
    | 'stopped'
    | 'progress'
    | 'level'
    | 'threshold_updated'
    | 'paused'
    | 'resumed'
  text?: string
  ts?: number
  message?: string
  phase?: 'downloading' | 'initializing' | 'ready'
  downloaded?: number
  total?: number
  rms?: number
  gated?: boolean
  threshold?: number
  paused?: boolean
}

export interface ClientMessage {
  type: 'start' | 'stop' | 'pause' | 'resume' | 'set_threshold'
  device?: number | null
  model?: string | null
  threshold?: number
}
