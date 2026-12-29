import type { ReactNode } from 'react'
import { taskIconKey, type TaskIconKey } from '../data/taskIcons.ts'

const INK = '#1F2A44'

/** Two eyes and a smile, centred on (x, y). */
function Face({ x, y, cheeks = true }: { x: number; y: number; cheeks?: boolean }) {
  return (
    <>
      {cheeks && <path d={`M${x - 7.5} ${y + 2.5}h.01M${x + 7.5} ${y + 2.5}h.01`} stroke="#FF8FB1" strokeWidth={3.6} />}
      <path d={`M${x - 4.5} ${y}h.01M${x + 4.5} ${y}h.01`} strokeWidth={3.6} />
      <path d={`M${x - 2.5} ${y + 2.5}q2.5 2.8 5 0`} strokeWidth={2} />
    </>
  )
}

// Sticker-style drawings on a 48×48 grid: dark outline, flat colours.
const DRAWINGS: Record<TaskIconKey, ReactNode> = {
  star: (
    <>
      <path d="M24 4.5l5.9 12 13.2 1.9-9.6 9.3 2.3 13.2L24 34.7l-11.8 6.2 2.3-13.2-9.6-9.3 13.2-1.9z" fill="#FFC53D" />
      <Face x={24} y={22.5} />
    </>
  ),
  bed: (
    <>
      <path d="M8 39v4M40 39v4" />
      <path d="M7 34V14q0-7 7-7h20q7 0 7 7v20z" fill="#C9731F" />
      <rect x="12" y="13" width="24" height="16" rx="5" fill="#FFFFFF" />
      <path d="M17.5 19.5q2 2 4 0M26.5 19.5q2 2 4 0" strokeWidth={2} />
      <path d="M4.5 30q0-4 4-4h31q4 0 4 4v9.5h-39z" fill="#5AB2FF" />
      <path d="M4.5 32.5V30q0-4 4-4h31q4 0 4 4v2.5z" fill="#CDEBFF" />
    </>
  ),
  sleep: (
    <>
      <path d="M35.5 3.5h8.5l-8.5 9.5h8.5" stroke="#5B2FC9" strokeWidth={3.4} />
      <path d="M26.5 10.5h5l-5 6h5" stroke="#5B2FC9" strokeWidth={2.8} />
      <path d="M5.5 40v4M42.5 40v4" />
      <rect x="9" y="27" width="16" height="9" rx="4" fill="#FFFFFF" />
      <circle cx="17.5" cy="24" r="8.5" fill="#FFE08A" />
      <path d="M12.5 23q1.5 1.8 3 0M19 23q1.5 1.8 3 0" strokeWidth={2} />
      <path d="M16.2 27.5q1.2 1 2.4 0" strokeWidth={2} />
      <path d="M21 36q0-14 11-14 12 0 12 14z" fill="#9B7BFF" />
      <rect x="3" y="33" width="42" height="8" rx="2.5" fill="#C9731F" />
      <path d="M5 18v20" stroke={INK} strokeWidth={7} />
      <path d="M5 18v20" stroke="#C9731F" strokeWidth={2} />
    </>
  ),
  alarm: (
    <>
      <path d="M13 38l-4 5M35 38l4 5M24 9V5M20 4.5h8" />
      <path d="M5 17q-3-8 4-11 5-2 9 3zM43 17q3-8-4-11-5-2-9 3z" fill="#FFC53D" />
      <circle cx="24" cy="26" r="16.5" fill="#FF6B6B" />
      <circle cx="24" cy="26" r="11.5" fill="#FFFFFF" />
      <path d="M24 19v7l5 3" strokeWidth={3} />
    </>
  ),
  broom: (
    <>
      <g transform="translate(1.5 -1.5) rotate(38 24 24)">
        <rect x="21.5" y="-2" width="5" height="26" rx="2.5" fill="#C9731F" />
        <path d="M16.5 28h15l4.5 17q-12 3.5-24 0z" fill="#FFC53D" />
        <path d="M20 37l-1 8.5M28 37l1 8.5M24 38v8.5" strokeWidth={2} />
        <rect x="15.5" y="22" width="17" height="7.5" rx="2.5" fill="#FF6B6B" />
      </g>
      <path d="M36 38h.01M42 41.5h.01M41 33.5h.01" stroke="#8A93A8" strokeWidth={4} />
    </>
  ),
  toyBox: (
    <>
      <circle cx="14" cy="17" r="9" fill="#5AB2FF" />
      <path d="M6 14q8 5 15-2" stroke="#FFFFFF" strokeWidth={3} />
      <circle cx="14" cy="17" r="9" />
      <g transform="rotate(14 33 16)">
        <rect x="25" y="7" width="16" height="18" rx="2.5" fill="#3DBE6E" />
        <path d="M30 18l3-7.5 3 7.5M31 15.8h4" strokeWidth={2.2} />
      </g>
      <path d="M7 25h34l-1.5 16q-.2 2.5-3 2.5h-25q-2.8 0-3-2.5z" fill="#FFC53D" />
      <rect x="4" y="21.5" width="40" height="7" rx="3" fill="#FF8A3D" />
      <Face x={24} y={34.5} />
    </>
  ),
  plate: (
    <>
      <circle cx="24" cy="24" r="13.5" fill="#FFFFFF" />
      <circle cx="24" cy="24" r="9.5" fill="#CDEBFF" stroke="none" />
      <Face x={24} y={22.5} cheeks={false} />
      <path d="M2.8 8v7q0 3.2 3 3.2t3-3.2V8M5.8 8v32" />
      <path d="M42 40V8q4 3 4 10 0 6-4 7z" fill="#C9D3E6" />
    </>
  ),
  vacuum: (
    <>
      <path d="M21 7Q37 1 35 24" stroke={INK} strokeWidth={7} />
      <path d="M21 7Q37 1 35 24" stroke="#C9D3E6" strokeWidth={2.4} />
      <path d="M11 37L21 7" stroke={INK} strokeWidth={7} />
      <path d="M11 37L21 7" stroke="#FFC53D" strokeWidth={2.4} />
      <path d="M2.5 43v-2q0-5 5-5h7q5 0 5 5v2z" fill="#5AB2FF" />
      <path d="M22 41v-7q0-12 12-12 11.5 0 11.5 12v7z" fill="#FF6B6B" />
      <Face x={34} y={30} cheeks={false} />
      <circle cx="28" cy="41" r="4" fill="#FFFFFF" />
      <circle cx="40" cy="41" r="4" fill="#FFFFFF" />
      <path d="M3 30h.01M7 24h.01M2.5 20h.01" stroke="#8A93A8" strokeWidth={3.6} />
    </>
  ),
  dishes: (
    <>
      <circle cx="21" cy="26" r="17.5" fill="#FFFFFF" />
      <circle cx="21" cy="26" r="12.5" fill="#CDEBFF" stroke="none" />
      <Face x={18} y={22} />
      <g transform="rotate(-18 34 35)">
        <rect x="22" y="29" width="23" height="13" rx="3.5" fill="#FFC53D" />
        <path d="M22 36h23v2.5q0 3.5-3.5 3.5h-16q-3.5 0-3.5-3.5z" fill="#3DBE6E" />
      </g>
      <g fill="#FFFFFF" strokeWidth={2}>
        <circle cx="39" cy="9" r="5" />
        <circle cx="43" cy="20" r="2.8" />
        <circle cx="25" cy="33" r="3.6" />
        <circle cx="31" cy="29.5" r="4.4" />
        <circle cx="38" cy="27.5" r="3.4" />
      </g>
    </>
  ),
  openBook: (
    <>
      <path d="M3 13h42v29H28q-4 3-8 0H3z" fill="#FF6B6B" />
      <path d="M24 12Q17 6 7 8v28q10-1.5 17 3z" fill="#FFFFFF" />
      <path d="M24 12q7-6 17-4v28q-10-1.5-17 3z" fill="#FFFFFF" />
      <path d="M11.5 14q4-.3 8 1.8M36.5 14q-4-.3-8 1.8" stroke="#8A93A8" strokeWidth={2} />
      <path d="M15.5 22h.01M32.5 22h.01" strokeWidth={4} />
      <path d="M12 27h.01M36 27h.01" stroke="#FF8FB1" strokeWidth={4} />
      <path d="M20 27q4 4.5 8 0" strokeWidth={2.2} />
    </>
  ),
  pot: (
    <>
      <path d="M17 12q-3-3 0-5.5t0-4M25 12q-3-3 0-5.5t0-4" stroke="#8A93A8" />
      <path d="M33 20l7-14" stroke={INK} strokeWidth={6.5} />
      <path d="M33 20l7-14" stroke="#C9731F" strokeWidth={2} />
      <path d="M8 27H4.5q-2 0-2 2.5t2 2.5H8M40 27h3.5q2 0 2 2.5t-2 2.5H40" />
      <path d="M8 21h32v15q0 7-7 7H15q-7 0-7-7z" fill="#5AB2FF" />
      <rect x="5.5" y="17" width="37" height="6.5" rx="3" fill="#CDEBFF" />
      <Face x={24} y={31} />
    </>
  ),
  laundry: (
    <>
      <path d="M8 22l3-11 8-5q4 4 9 0l7 5 1 11z" fill="#FF6B6B" />
      <path d="M19 6q4 7 9 0" strokeWidth={2} />
      <path d="M7 22h34l-3.5 18.5q-.5 3-3.5 3H14q-3 0-3.5-3z" fill="#CDEBFF" />
      <rect x="4" y="18" width="40" height="7" rx="3.5" fill="#5AB2FF" />
      <Face x={19} y={32} cheeks={false} />
      <path d="M14 39v.5M19 39v.5M24 39v.5" />
      <path d="M29 14h9v15.5q0 7-6.5 7-4 0-4-3.5 0-2 1.5-3.5z" fill="#FFC53D" />
      <path d="M29 19h9" />
    </>
  ),
  plant: (
    <>
      <path d="M24 27v-4" />
      <path d="M24 24C12 25 6 19 6 10c10-1 17 4 18 14z" fill="#3DBE6E" />
      <path d="M24 21C24 11 31 4 42 5c0 10-7 16-18 16z" fill="#7ADB9A" />
      <path d="M11 29h26l-3 12.5q-.5 2.5-3 2.5H17q-2.5 0-3-2.5z" fill="#FF8A3D" />
      <rect x="8.5" y="24.5" width="31" height="6.5" rx="2.5" fill="#FFA766" />
      <Face x={24} y={36} cheeks={false} />
    </>
  ),
  tooth: (
    <>
      <path d="M21 10c4-3 8-4 12-2 6 3 6 11 3 18-2 5-2 16-6 17-4 .8-3-11-8-11s-4 11.8-8 11c-4-1-4-12-6-17C5 19 5 11 11 8c4-2 6-1 10 2z" fill="#FFFFFF" transform="translate(-1 1)" />
      <Face x={21} y={19} />
      <g transform="rotate(-38 34 33)">
        <path d="M17 27v-5h11v5z" fill="#CDEBFF" />
        <rect x="14" y="27" width="35" height="6" rx="3" fill="#2BB39A" />
      </g>
    </>
  ),
  books: (
    <>
      <path d="M41 32H9.5q-5 0-5 5.5t5 5.5H41z" fill="#5AB2FF" />
      <path d="M41 35H12q-2.5 0-2.5 2.5T12 40h29z" fill="#FFFFFF" strokeWidth={2} />
      <path d="M7 19h31.5q5 0 5 6.5t-5 6.5H7z" fill="#FF6B6B" />
      <Face x={25} y={24} cheeks={false} />
      <path d="M38 8H13.5q-5 0-5 5.5t5 5.5H38z" fill="#3DBE6E" />
      <path d="M38 11H16q-2.5 0-2.5 2.5T16 16h22z" fill="#FFFFFF" strokeWidth={2} />
    </>
  ),
  backpack: (
    <>
      <path d="M18 9V7q0-3.5 6-3.5T30 7v2" />
      <rect x="4" y="23" width="9" height="16" rx="4" fill="#5B2FC9" />
      <rect x="35" y="23" width="9" height="16" rx="4" fill="#5B2FC9" />
      <path d="M9 22q0-14 15-14t15 14v17q0 5-5 5H14q-5 0-5-5z" fill="#9B7BFF" />
      <Face x={24} y={18} />
      <rect x="14" y="28" width="20" height="16" rx="4" fill="#FFC53D" />
      <path d="M14 34h20M24 34v3" />
    </>
  ),
  bin: (
    <>
      <path d="M10 18h28l-2.5 23q-.3 3-3.5 3H16q-3.2 0-3.5-3z" fill="#7ADB9A" />
      <g transform="rotate(-8 24 13)">
        <path d="M19 9V7q0-2.5 2.5-2.5h5Q29 4.5 29 7v2" />
        <rect x="6" y="9" width="36" height="7" rx="3" fill="#3DBE6E" />
      </g>
      <Face x={24} y={28} />
      <path d="M18 38v1M24 38v1M30 38v1" />
    </>
  ),
  shower: (
    <>
      <path d="M41 44V13q0-8-8-8t-8 7" stroke={INK} strokeWidth={7.5} />
      <path d="M41 44V13q0-8-8-8t-8 7" stroke="#C9D3E6" strokeWidth={2.8} />
      <path d="M7 24q0-13 16-13t16 13z" fill="#9FB4D9" transform="translate(-2 0)" />
      <rect x="2.5" y="22" width="37" height="5" rx="2.5" fill="#C9D3E6" />
      <path d="M10 32v3M21 32v3M32 32v3M15.5 38v4M26.5 38v4" stroke="#2B8FEF" strokeWidth={4} />
    </>
  ),
  shirt: (
    <>
      <path d="M17 6L5 12.5 3.5 23l8 1.5V41q0 2 2 2h21q2 0 2-2V24.5l8-1.5L43 12.5 31 6q-7 6-14 0z" fill="#FF6B6B" />
      <path d="M17 6q7 12 14 0-7 6-14 0z" fill="#FFFFFF" />
      <path d="M24 19l2.6 5.2 5.8.8-4.2 4 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.2-4 5.8-.8z" fill="#FFC53D" strokeWidth={2} />
    </>
  ),
  piano: (
    <>
      <path d="M20 14V5l11-2v9" />
      <ellipse cx="17.5" cy="14" rx="3" ry="2.4" fill={INK} />
      <ellipse cx="28.5" cy="12" rx="3" ry="2.4" fill={INK} />
      <rect x="3.5" y="20" width="41" height="23" rx="4" fill="#9B7BFF" />
      <path d="M8 26h32v17H8z" fill="#FFFFFF" />
      <path d="M16 36v7M24 36v7M32 36v7" strokeWidth={2} />
      <path d="M16 27.5V35M24 27.5V35M32 27.5V35" strokeWidth={5} strokeLinecap="butt" />
    </>
  ),
}

/** The picture of a task (its stored emoji decides which drawing is shown). */
export default function TaskIcon({ emoji, className = 'h-9 w-9' }: { emoji: string | null; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke={INK}
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {DRAWINGS[taskIconKey(emoji)]}
    </svg>
  )
}
