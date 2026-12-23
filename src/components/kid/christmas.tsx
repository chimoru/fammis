// Decorations for the Christmas theme on the kids' screens. Everything here is
// for show only: hidden from screen readers and never in the way of a tap.

const LIGHTS = ['#FF5C5C', '#FFC53D', '#3DBE6E', '#5AB2FF', '#FF8FB1']
const INK = '#1F2A44'

function Bulb({ x, y, index, rotate = 0 }: { x: number; y: number; index: number; rotate?: number }) {
  const color = LIGHTS[index % LIGHTS.length]
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <circle className="kid-twinkle" style={{ animationDelay: `${(index % 4) * -0.7}s` }} cy="13" r="15" fill={color} />
      <path d="M0 3c5 3 7.5 7 7.5 11a7.5 7.5 0 0 1-15 0C-7.5 10-5 6 0 3z" fill={color} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M-3.5 14a4 4 0 0 1 2-4" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <rect x="-4" y="-2" width="8" height="7" rx="2" fill="#178A47" stroke={INK} strokeWidth="2" />
    </g>
  )
}

const SWAG = 160
const SWAGS = 14 // wide enough for the largest iPad and a desktop window
// [x, y, rotation] of the bulbs along one swag (points on the wire's curve).
const BULBS = [
  [20, 13, 10],
  [60, 22, 4],
  [100, 22, -4],
  [140, 13, -10],
] as const

/** String of lights across the top of the screen. */
export function LightString() {
  return (
    <div aria-hidden="true" className="pointer-events-none flex h-14 w-full shrink-0 justify-center overflow-hidden">
      <svg width={SWAG * SWAGS} height="56" viewBox={`0 0 ${SWAG * SWAGS} 56`} className="shrink-0">
        {Array.from({ length: SWAGS }, (_, s) => (
          <g key={s} transform={`translate(${s * SWAG} 0)`}>
            <path d={`M0 3Q${SWAG / 2} 46 ${SWAG} 3`} fill="none" stroke={INK} strokeWidth="3.5" />
            {BULBS.map(([x, y, rotate], i) => (
              <Bulb key={x} x={x} y={y + 2} rotate={rotate} index={s * BULBS.length + i} />
            ))}
          </g>
        ))}
      </svg>
    </div>
  )
}

/** Lights wound around the star jar. Drawn inside StarJar's SVG (180×260). */
export function JarDecorations() {
  return (
    <g>
      <path d="M22 98Q92 138 158 92M22 172Q92 212 158 166" fill="none" stroke={INK} strokeWidth="3.5" />
      <Bulb x={46} y={109} index={0} />
      <Bulb x={90} y={117} index={1} />
      <Bulb x={134} y={106} index={2} />
      <Bulb x={46} y={183} index={3} />
      <Bulb x={90} y={191} index={4} />
      <Bulb x={134} y={180} index={0} />
      <path
        d="M34 38c-6-14 8-22 20-18 8-12 28-14 38-4 12-8 28-6 32 4 14-4 28 4 22 18-4 8-12 6-15 0-4 10-15 10-19 1-4 14-19 13-22 0-5 8-15 8-19-1-4 12-18 11-20 1-4 6-14 6-17-1z"
        fill="#FFFFFF"
        stroke={INK}
        strokeWidth="5"
        strokeLinejoin="round"
      />
    </g>
  )
}

/** Snow lying on the top edge of a card. The card must be positioned (relative). */
export function SnowCap({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 34"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-x-4 -top-3.5 h-7 w-[calc(100%-2rem)] overflow-visible ${flip ? '-scale-x-100' : ''}`}
    >
      <path
        d="M3 18C3 9 22 6 50 7Q100 -1 150 6Q210 -2 270 6Q320 0 352 7C380 6 397 9 397 18C397 27 379 28 372 20C362 32 344 31 336 21Q316 26 298 20C288 34 266 33 258 21Q222 26 184 20C174 32 154 32 146 20Q128 25 110 20C100 34 80 33 72 20Q50 25 30 20C22 28 3 27 3 18z"
        fill="#FFFFFF"
        stroke={INK}
        strokeWidth="4"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

/** Snowdrifts with spruces and a snowman at the bottom of the page, behind the content, so
    they never make the page longer. */
export function SnowGround() {
  return (
    <div aria-hidden="true" className="kid-snow-ground pointer-events-none absolute inset-x-0 -z-10 h-44 overflow-hidden">
      <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-28 w-full">
        <path d="M0 50C200 0 420 20 640 48s400 20 560-22v94H0z" fill="#E4F1FC" />
      </svg>
      <Spruce className="absolute bottom-12 left-[5%] h-28" />
      <Spruce className="absolute bottom-10 left-[calc(5%+4rem)] h-20" />
      <Snowman className="absolute right-[27%] bottom-10 h-28" />
      <svg viewBox="0 0 1200 80" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-16 w-full">
        <path d="M0 24C180 50 380 4 620 24s420 24 580-8v64H0z" fill="#FFFFFF" />
      </svg>
    </div>
  )
}

function Spruce({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 100 140" className={className}>
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
        <rect x="42" y="112" width="16" height="25" fill="#8A5A2B" />
        <path d="M50 58L92 116H8z" fill="#178A47" />
        <path d="M50 32L82 82H18z" fill="#1F9D54" />
        <path d="M50 5L72 50H28z" fill="#3DBE6E" />
        <path d="M50 5l12 25c-5 6-9 1-12-1-4 5-9 5-12 1z" fill="#FFFFFF" />
      </g>
    </svg>
  )
}

function Snowman({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 110 150" className={className}>
      <g stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M26 92L6 76M84 92l20-16" fill="none" />
        <circle cx="55" cy="110" r="36" fill="#FFFFFF" />
        <circle cx="55" cy="54" r="25" fill="#FFFFFF" />
        <path d="M36 74q19 10 38 0l3 10q-9 5-14 5l4 18-12 2-3-19q-10 0-19-6z" fill="#FF5C5C" />
        <rect x="37" y="6" width="36" height="24" rx="3" fill="#2B5FD9" />
        <path d="M27 31h56" fill="none" strokeWidth="7" />
        <path d="M55 54l22 6-22 5z" fill="#FF8A3D" strokeWidth="3.5" />
      </g>
      <circle cx="46" cy="48" r="3.5" fill={INK} />
      <circle cx="64" cy="48" r="3.5" fill={INK} />
    </svg>
  )
}

// Fixed "random" values, so the snow looks the same on every render.
const FLAKES = Array.from({ length: 40 }, (_, i) => {
  const random = (salt: number) => Math.abs(Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453) % 1
  const size = 6 + Math.round(random(3) * 9)
  return {
    left: `${((i * 61.8) % 100).toFixed(1)}%`,
    width: size,
    height: size,
    animationDuration: `${(9 + random(1) * 9).toFixed(1)}s`,
    animationDelay: `${(random(2) * -18).toFixed(1)}s`,
  }
})

/** Falling snow over the whole screen. Hidden when the device asks for less motion. */
export function Snowfall() {
  return (
    <div aria-hidden="true" className="kid-snowfall pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {FLAKES.map((style, i) => (
        // Fewer flakes on phones, so the text stays easy to read.
        <span key={i} className={`kid-snowflake ${i >= 26 ? 'hidden sm:block' : ''}`} style={style} />
      ))}
    </div>
  )
}
