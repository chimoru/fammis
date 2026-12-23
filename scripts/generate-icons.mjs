// Generates the app icons (four sticker-style faces, one per coloured tile) as PNG
// files in public/icons, plus public/favicon.svg. Run with: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

const INK = '#1F2A44'
const SKIN = '#F3C39B'
const CHEEK = '#FF8F8F'
const BOBBLE = '#FF6B6B'
const TILES = ['#FFB3A7', '#A9D3B9', '#FFC53D', '#9CCBF5'] // left to right, top to bottom

const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`
const circle = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`
// The same shape on the left and right side of the face.
const both = (draw) => draw(-1) + draw(1)

// Each face is drawn around (0, 0) with a head about 100 units wide.
const HEAD = `<ellipse cy="4" rx="47" ry="49" fill="${SKIN}"/>`
const EARS = both((side) => circle(side * 46, 6, 9, SKIN))
const EYES = `<g stroke="none">${both((side) => circle(side * 17, 0, 6, INK))}</g>`
const CHEEKS = `<g stroke="none" opacity=".75">${both((side) => circle(side * 30, 15, 7.5, CHEEK))}</g>`
const SMILE = `<path d="M-12 18Q0 32 12 18" fill="none" stroke-width="5.5"/>`

const FACES = {
  mum: (hair) =>
    path('M0-62C-44-62-62-34-62 4C-62 34-68 52-58 72C-44 82-28 78-20 56L20 56C28 78 44 82 58 72C68 52 62 34 62 4C62-34 44-62 0-62Z', hair) +
    HEAD +
    `<path d="M-50 12C-58-34-30-58 2-58C34-58 58-34 50 12C44-2 34-24 10-36C-8-20-38-14-50 12Z" fill="${hair}" stroke="none"/>` +
    '<path d="M-49 12C-38-14-8-20 10-36C34-24 44-2 49 12" fill="none"/>' +
    EYES + CHEEKS + SMILE,
  dad: (hair) =>
    EARS +
    HEAD +
    path('M-46 8C-40 18-34 18-26 13C-14 7 14 7 26 13C34 18 40 18 46 8C48 38 28 54 0 54C-28 54-48 38-46 8Z', hair) +
    path('M-50 6C-60-40-34-66 6-62C44-62 58-34 50 6C44-2 42-12 38-22C14-16-14-18-34-26C-42-16-46-6-50 6Z', hair) +
    EYES +
    '<path d="M-14 22H14Q12 37 0 37Q-12 37-14 22Z" fill="#FFFFFF" stroke="none"/>',
  girl: (hair) =>
    both((side) =>
      `<g transform="scale(${side} 1)">${path('M44-20C62-44 92-30 88 4C86 22 78 34 66 38C64 20 50 8 44-20Z', hair)}</g>`,
    ) +
    HEAD +
    path('M-49 6C-56-34-32-54 0-54C32-54 56-34 49 6C44-6 40-14 34-18C12-12-12-12-34-18C-40-14-44-6-49 6Z', hair) +
    both((side) => circle(side * 50, -22, 10, BOBBLE)) +
    EYES + CHEEKS + SMILE,
  boy: (hair) =>
    EARS +
    HEAD +
    path('M-49 4C-58-34-38-56-14-56C-12-64-2-72 12-72C8-66 10-60 14-56C42-54 56-32 49 4C44-6 42-12 38-18L24-12L14-24L0-12L-12-24L-26-12L-38-18C-42-12-45-6-49 4Z', hair) +
    EYES + CHEEKS + SMILE,
}

function face(name, hair, x, y, scale, outline) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" stroke="${INK}" stroke-width="${outline}" stroke-linejoin="round" stroke-linecap="round">${FACES[name](hair)}</g>`
}

// 512x512 drawing. `zoom` below 1 shrinks the faces towards the middle (the safe zone of
// a maskable icon) while the tiles still fill the whole icon.
function iconSvg({ zoom = 1, radius = 0 } = {}) {
  const tiles = TILES.map(
    (fill, i) => `<rect x="${(i % 2) * 256}" y="${Math.floor(i / 2) * 256}" width="256" height="256" fill="${fill}"/>`,
  ).join('')
  const faces =
    face('mum', '#C08A48', 132, 130, 1.5, 6.5) +
    face('dad', '#15151A', 380, 140, 1.5, 6.5) +
    face('girl', '#5B3724', 132, 386, 1.3, 7.5) +
    face('boy', '#4A2D1F', 380, 390, 1.4, 7)
  const drawing = `${tiles}<g transform="translate(256 256) scale(${zoom}) translate(-256 -256)">${faces}</g>`
  const clipped = radius
    ? `<clipPath id="r"><rect width="512" height="512" rx="${radius}"/></clipPath><g clip-path="url(#r)">${drawing}</g>`
    : drawing
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${clipped}</svg>\n`
}

const png = (svg, width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()

const outDir = new URL('../public/icons/', import.meta.url)
mkdirSync(outDir, { recursive: true })
const icons = {
  'icon-192.png': png(iconSvg(), 192),
  'icon-512.png': png(iconSvg(), 512),
  'icon-512-maskable.png': png(iconSvg({ zoom: 0.72 }), 512),
  'apple-touch-icon.png': png(iconSvg(), 180),
}
for (const [name, data] of Object.entries(icons)) {
  writeFileSync(new URL(name, outDir), data)
  console.log(`Wrote public/icons/${name}`)
}
writeFileSync(new URL('../public/favicon.svg', import.meta.url), iconSvg({ radius: 115 }))
console.log('Wrote public/favicon.svg')
