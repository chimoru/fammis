// The five-point star used across the kids' screens.
export const STAR_PATH = 'M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z'

export default function StarIcon({ size = 22, fill = '#FFC53D', outline = true }: { size?: number; fill?: string; outline?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={STAR_PATH} fill={fill} stroke={outline ? '#1F2A44' : 'none'} strokeWidth={1.5} />
    </svg>
  )
}
