import { useEffect, useRef, useState } from 'react'
import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react'

export interface SelectOption<T extends string | number> {
  value: T
  label: string
  hint?: string
}

interface Props<T extends string | number> {
  options: SelectOption<T>[]
  value: T
  onChange: (v: T) => void
  label?: string
  disabled?: boolean
  placeholder?: string
  className?: string
}

export function Select<T extends string | number>({
  options,
  value,
  onChange,
  label,
  disabled,
  placeholder = 'Chọn…',
  className = '',
}: Props<T>) {
  const [open, setOpen] = useState(false)
  const [focusIdx, setFocusIdx] = useState<number>(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  const current = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btnRef.current?.focus()
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setFocusIdx((i) => Math.min(options.length - 1, i + 1))
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setFocusIdx((i) => Math.max(0, i - 1))
      }
      if (e.key === 'Enter' && focusIdx >= 0) {
        e.preventDefault()
        onChange(options[focusIdx].value)
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, options, focusIdx, onChange])

  useEffect(() => {
    if (open) {
      const idx = options.findIndex((o) => o.value === value)
      setFocusIdx(idx >= 0 ? idx : 0)
    }
  }, [open, options, value])

  return (
    <div className={`relative ${className}`} ref={rootRef}>
      {label && (
        <div className="mb-2 text-[10px] uppercase tracking-[0.22em] font-medium text-paper-400">
          {label}
        </div>
      )}
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`
          group relative w-full h-11 pl-4 pr-3 rounded-lg
          bg-ink-900/80 border border-ink-700
          flex items-center justify-between gap-3 text-left
          transition-all
          hover:border-ink-600 hover:bg-ink-850
          focus:outline-none focus:border-sage-500/60 focus:ring-2 focus:ring-sage-500/15
          disabled:opacity-40 disabled:cursor-not-allowed
          ${open ? 'border-sage-500/60 ring-2 ring-sage-500/15 bg-ink-850' : ''}
        `}
      >
        <span className="truncate text-[14px] font-medium text-paper-100">
          {current?.label ?? placeholder}
        </span>
        <CaretDownIcon
          weight="bold"
          size={14}
          className={`
            shrink-0 text-paper-400 group-hover:text-paper-200 transition-all duration-200
            ${open ? 'rotate-180 text-sage-400' : ''}
          `}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-40
                     rounded-lg bg-ink-850 border border-ink-700
                     shadow-[0_20px_40px_-12px_rgba(0,0,0,0.7),0_0_0_1px_rgba(255,255,255,0.02)_inset]
                     soft-rise overflow-hidden"
        >
          <div
            aria-hidden
            className="absolute inset-x-4 top-0 h-px bg-linear-to-r from-transparent via-sage-500/40 to-transparent"
          />
          <ul className="py-1.5 max-h-64 overflow-y-auto">
            {options.map((o, i) => {
              const isSelected = o.value === value
              const isFocus = i === focusIdx
              return (
                <li key={String(o.value)}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setFocusIdx(i)}
                    onClick={() => {
                      onChange(o.value)
                      setOpen(false)
                    }}
                    className={`
                      group w-full flex items-center gap-3 px-3.5 py-2.5 text-left
                      transition-colors
                      ${isFocus ? 'bg-sage-500/8' : ''}
                      ${isSelected ? 'text-sage-400' : 'text-paper-100 hover:text-paper-50'}
                    `}
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block truncate text-[14px] font-medium leading-tight">
                        {o.label}
                      </span>
                      {o.hint && (
                        <span className="block truncate text-[11px] text-paper-400 mt-0.5 leading-tight">
                          {o.hint}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0">
                      {isSelected ? (
                        <CheckIcon
                          weight="bold"
                          size={14}
                          className="text-sage-400"
                        />
                      ) : (
                        <span className="block w-3.5" />
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
