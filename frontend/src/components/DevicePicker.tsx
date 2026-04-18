import type { AudioDevice } from '../types'
import { Select, type SelectOption } from './Select'

interface Props {
  devices: AudioDevice[]
  value: number | null
  onChange: (v: number | null) => void
  disabled?: boolean
  label?: string
}

const SYSTEM_DEFAULT = -1 as const

export function DevicePicker({
  devices,
  value,
  onChange,
  disabled,
  label = 'Audio input',
}: Props) {
  const options: SelectOption<number>[] = [
    { value: SYSTEM_DEFAULT, label: 'System default', hint: 'Dùng mic mặc định của macOS' },
    ...devices.map((d) => ({
      value: d.index,
      label: d.name,
      hint: `${d.channels} ch · ${Math.round(d.sample_rate / 1000)} kHz`,
    })),
  ]

  return (
    <Select
      label={label}
      options={options}
      value={value ?? SYSTEM_DEFAULT}
      onChange={(v) => onChange(v === SYSTEM_DEFAULT ? null : v)}
      disabled={disabled}
      className="w-full sm:w-64"
    />
  )
}
