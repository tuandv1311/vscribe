import { useEffect, useRef } from 'react'
import { MicrophoneIcon } from '@phosphor-icons/react'
import type { TranscriptLine } from '../types'

interface Props {
  lines: TranscriptLine[]
  isRecording: boolean
}

function formatTime(ts: number): string {
  const d = new Date(ts * 1000)
  const hh = d.getHours().toString().padStart(2, '0')
  const mm = d.getMinutes().toString().padStart(2, '0')
  const ss = d.getSeconds().toString().padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function EmptyState({ isRecording }: { isRecording: boolean }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-8 text-center fade-in">
      {isRecording ? (
        <>
          <span className="relative flex items-center justify-center w-14 h-14 mb-8">
            <span className="absolute inset-0 rounded-full bg-sage-500/15 breathe" />
            <span
              className="absolute inset-2 rounded-full bg-sage-500/25 breathe"
              style={{ animationDelay: '0.45s' }}
            />
            <span className="relative w-3 h-3 rounded-full bg-sage-400" />
          </span>
          <p className="text-[11px] tracking-[0.32em] uppercase text-sage-500 font-bold mb-4">
            live
          </p>
          <p className="text-[36px] leading-[1.1] text-paper-50 font-bold tracking-[-0.02em]">
            đang lắng nghe
          </p>
          <p className="mt-4 text-[13px] tracking-[0.12em] uppercase text-paper-400 font-medium">
            text sẽ hiện sau vài giây
          </p>
        </>
      ) : (
        <>
          <MicrophoneIcon
            weight="duotone"
            size={48}
            className="mb-8 text-paper-300/70"
          />
          <p className="text-[11px] tracking-[0.32em] uppercase text-paper-400 font-bold mb-4">
            ready
          </p>
          <p className="text-[40px] leading-[1.05] text-paper-50 font-bold tracking-[-0.025em]">
            sẵn sàng
          </p>
          <p className="mt-5 text-[14px] text-paper-300 max-w-sm leading-relaxed">
            Chọn nguồn âm thanh + model, rồi bấm{' '}
            <span className="text-paper-100 font-bold tracking-wide">
              start recording
            </span>{' '}
            để bắt đầu transcribe tiếng Việt realtime.
          </p>
        </>
      )}
    </div>
  )
}

export function TranscriptView({ lines, isRecording }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [lines.length])

  if (lines.length === 0) {
    return <EmptyState isRecording={isRecording} />
  }

  return (
    <div className="flex-1 overflow-y-auto relative">
      <div className="pointer-events-none sticky top-0 h-8 bg-linear-to-b from-ink-950 to-transparent z-10 -mb-8" />

      <div className="max-w-[760px] mx-auto px-10 py-10">
        {lines.map((line, i) => (
          <article
            key={line.id}
            className="group grid grid-cols-[72px_1fr] gap-6 items-baseline line-in py-2.5"
            style={{ animationDelay: `${Math.min(i, 5) * 40}ms` }}
          >
            <time
              className="text-[11px] tracking-[0.1em] text-paper-400 tabular-nums pt-1.5 font-medium
                         group-hover:text-sage-500 transition-colors"
            >
              {formatTime(line.ts)}
            </time>
            <p className="text-[17px] leading-[1.65] text-paper-100 font-normal selection:bg-sage-500/80 selection:text-ink-950">
              {line.text}
            </p>
          </article>
        ))}
        <div ref={bottomRef} className="h-4" />
      </div>

      <div className="pointer-events-none sticky bottom-0 h-10 bg-linear-to-t from-ink-950 to-transparent z-10 -mt-10" />
    </div>
  )
}
