import { useState } from 'react'
import {
  CheckIcon,
  CopyIcon,
  DownloadSimpleIcon,
  SparkleIcon,
} from '@phosphor-icons/react'
import type { TranscriptLine } from '../types'

interface Props {
  lines: TranscriptLine[]
}

const DEFAULT_PROMPT = `Đây là transcript meeting tiếng Việt.

Hãy output:
1. **Tóm tắt** 5-7 gạch đầu dòng các chủ đề chính
2. **Quyết định đã chốt** (kèm ai quyết, nếu phân biệt được)
3. **Action items** (ai làm gì, deadline nếu có)
4. **Câu quan trọng/gây tranh cãi** — quote nguyên văn
5. **Risk/vấn đề chưa giải quyết** cần follow-up

Trả lời bằng tiếng Việt, format markdown.

---TRANSCRIPT---

`

function buildTranscriptText(lines: TranscriptLine[]): string {
  return lines
    .map((l) => {
      const d = new Date(l.ts * 1000)
      const hh = d.getHours().toString().padStart(2, '0')
      const mm = d.getMinutes().toString().padStart(2, '0')
      const ss = d.getSeconds().toString().padStart(2, '0')
      return `[${hh}:${mm}:${ss}] ${l.text}`
    })
    .join('\n')
}

type Mode = 'prompt' | 'plain' | 'export'

interface PillProps {
  onClick: () => void
  disabled: boolean
  active: boolean
  icon: React.ReactNode
  activeIcon?: React.ReactNode
  children: React.ReactNode
  activeLabel?: string
  variant?: 'primary' | 'ghost'
}

function Pill({
  onClick,
  disabled,
  active,
  icon,
  activeIcon,
  children,
  activeLabel,
  variant = 'ghost',
}: PillProps) {
  const base =
    'h-10 px-4 rounded-full text-[12px] tracking-[0.08em] uppercase font-semibold flex items-center gap-2 transition-all disabled:opacity-30 disabled:cursor-not-allowed select-none'
  const styles =
    variant === 'primary'
      ? active
        ? 'bg-sage-500 text-ink-950 border border-sage-400 shadow-[0_8px_24px_-10px_rgba(143,168,140,0.6)]'
        : 'bg-sage-500/10 text-sage-400 border border-sage-500/40 hover:bg-sage-500/20 hover:border-sage-500/70'
      : active
        ? 'bg-paper-100 text-ink-950 border border-paper-100'
        : 'bg-transparent text-paper-300 border border-ink-700 hover:border-paper-400/50 hover:text-paper-100 hover:bg-ink-800/40'

  return (
    <button onClick={onClick} disabled={disabled} className={`${base} ${styles}`}>
      {active ? (activeIcon ?? icon) : icon}
      <span>{active ? activeLabel ?? 'copied' : children}</span>
    </button>
  )
}

export function ActionBar({ lines }: Props) {
  const [copiedMode, setCopiedMode] = useState<Mode | null>(null)

  const flash = (mode: Mode) => {
    setCopiedMode(mode)
    setTimeout(() => setCopiedMode(null), 1800)
  }

  const handleCopyWithPrompt = async () => {
    await navigator.clipboard.writeText(DEFAULT_PROMPT + buildTranscriptText(lines))
    flash('prompt')
  }

  const handleCopyPlain = async () => {
    await navigator.clipboard.writeText(buildTranscriptText(lines))
    flash('plain')
  }

  const handleExport = () => {
    const text = buildTranscriptText(lines)
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const now = new Date()
    const fname = `transcript-${now.toISOString().slice(0, 16).replace(':', '-')}.txt`
    a.href = url
    a.download = fname
    a.click()
    URL.revokeObjectURL(url)
    flash('export')
  }

  const disabled = lines.length === 0
  const check = <CheckIcon weight="bold" size={14} />

  return (
    <div className="flex items-center gap-2">
      <Pill
        variant="primary"
        onClick={handleCopyWithPrompt}
        disabled={disabled}
        active={copiedMode === 'prompt'}
        icon={<SparkleIcon weight="fill" size={14} />}
        activeIcon={check}
        activeLabel="copied for AI"
      >
        copy with prompt
      </Pill>
      <Pill
        onClick={handleCopyPlain}
        disabled={disabled}
        active={copiedMode === 'plain'}
        icon={<CopyIcon weight="regular" size={14} />}
        activeIcon={check}
        activeLabel="copied"
      >
        plain
      </Pill>
      <Pill
        onClick={handleExport}
        disabled={disabled}
        active={copiedMode === 'export'}
        icon={<DownloadSimpleIcon weight="regular" size={14} />}
        activeIcon={check}
        activeLabel="saved"
      >
        .txt
      </Pill>
    </div>
  )
}
