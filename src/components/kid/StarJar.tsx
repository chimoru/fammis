import { JarDecorations } from './christmas.tsx'
import { STAR_PATH } from './StarIcon.tsx'

// The allowance meter as a jar of stars: approved points fill it (yellow),
// points waiting for review sit on top (light, "på väg in").
export default function StarJar({
  approved,
  pending,
  goal,
  christmas = false,
}: {
  approved: number
  pending: number
  goal: number
  christmas?: boolean
}) {
  const inner = 186
  const bottom = 244
  const full = Math.min(1, approved / goal)
  const waiting = Math.min(1 - full, pending / goal)
  const approvedH = Math.round(inner * full)
  const pendingH = Math.round(inner * waiting)
  const clipId = 'jar-clip'

  return (
    <svg className="block h-auto w-full" viewBox="0 0 180 260" role="img" aria-label={`Stjärnburken: ${approved} av ${goal} stjärnor`}>
      <defs>
        <clipPath id={clipId}>
          <rect x="22" y="58" width="136" height="186" rx="34" />
        </clipPath>
      </defs>
      <rect x="22" y="58" width="136" height="186" rx="34" fill="#EEF4FF" />
      <g clipPath={`url(#${clipId})`}>
        <rect x="22" y={bottom - approvedH - pendingH} width="136" height={pendingH} fill="#FFE7A3" />
        <rect x="22" y={bottom - approvedH} width="136" height={approvedH} fill="#FFC53D" />
        {approvedH > 40 && <path transform="translate(44 196) scale(1.6)" d={STAR_PATH} fill="#FFF3C4" />}
        {approvedH > 80 && <path transform="translate(94 170) scale(1.3)" d={STAR_PATH} fill="#FFF3C4" />}
        {approvedH > 120 && <path transform="translate(62 132) scale(1.1)" d={STAR_PATH} fill="#FFF3C4" />}
      </g>
      <rect x="40" y="80" width="12" height="120" rx="6" fill="#FFFFFF" opacity=".7" />
      <rect x="22" y="58" width="136" height="186" rx="34" fill="none" stroke="#1F2A44" strokeWidth="6" />
      <rect x="36" y="26" width="108" height="34" rx="12" fill="#FF8A3D" stroke="#1F2A44" strokeWidth="6" />
      {christmas && <JarDecorations />}
    </svg>
  )
}
