type Props = { size?: number; onDark?: boolean }

/** SensoryLab mark: two petals and a seed. */
export default function Logo({ size = 30, onDark = false }: Props) {
  const tile = onDark ? '#7FD6C9' : '#3A1517'
  const left = onDark ? '#3A1517' : '#7FD6C9'
  const right = onDark ? '#0E6B66' : '#F4F1EC'
  const seed = onDark ? '#3A1517' : '#7FD6C9'
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill={tile} />
      <ellipse cx="14" cy="22" rx="5" ry="9" transform="rotate(-24 14 22)" fill={left} />
      <ellipse cx="26" cy="22" rx="5" ry="9" transform="rotate(24 26 22)" fill={right} />
      <circle cx="20" cy="11" r="3.5" fill={seed} />
    </svg>
  )
}