// Generates the PWA icons (a pixel-art steaming pot, 16x16 pixels) as PNG
// files in public/icons, plus public/favicon.svg. No dependencies: pixels are
// drawn by hand and encoded with Node's built-in zlib. Run with: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BACKGROUND = '#FF8A3D'
const PALETTE = {
  K: '#1F2A44', // outline
  w: '#FFFFFF', // steam
  r: '#E0457B', // lid
  s: '#9AA3BA', // pot shadow
  S: '#D9DEEA', // pot
}
const SPRITE = [
  '................',
  '....w..w..w.....',
  '.....w..w..w....',
  '....w..w..w.....',
  '......KKKK......',
  '....KKKKKKKK....',
  '...KrrrrrrrrK...',
  '.KKKKKKKKKKKKKK.',
  'KsKSSSSSSSSSSKsK',
  'KKKSSSSSSSSSSKKK',
  '..KSSSSSSSSSSK..',
  '..KsSSSSSSSSsK..',
  '..KssSSSSSSssK..',
  '..KssssssssssK..',
  '...KKKKKKKKKK...',
  '................',
]

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

// The sprite drawn on a grid of `cells` x `cells` (16 = edge to edge; more
// cells = more background around it, e.g. the safe zone of a maskable icon).
function colorAt(px, py, size, cells) {
  const offset = (cells - 16) / 2
  const x = Math.floor((px / size) * cells - offset)
  const y = Math.floor((py / size) * cells - offset)
  const ch = SPRITE[y]?.[x]
  return ch && ch !== '.' ? PALETTE[ch] : BACKGROUND
}

function drawIcon(size, cells) {
  const rows = []
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 3) // first byte = PNG filter type 0
    for (let px = 0; px < size; px++) row.set(rgb(colorAt(px, py, size, cells)), 1 + px * 3)
    rows.push(row)
  }
  return encodePng(size, size, Buffer.concat(rows))
}

function faviconSvg() {
  const rects = SPRITE.flatMap((line, y) =>
    [...line].flatMap((ch, x) => (ch === '.' ? [] : [`<rect x="${x + 1}" y="${y + 1}" width="1" height="1" fill="${PALETTE[ch]}"/>`])),
  )
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" shape-rendering="crispEdges">',
    `<rect width="18" height="18" rx="4" fill="${BACKGROUND}"/>`,
    ...rects,
    '</svg>',
    '',
  ].join('\n')
}

function encodePng(width, height, raw) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 2 // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  return (c ^ 0xffffffff) >>> 0
}

const outDir = new URL('../public/icons/', import.meta.url)
mkdirSync(outDir, { recursive: true })
const icons = {
  'icon-192.png': drawIcon(192, 18),
  'icon-512.png': drawIcon(512, 18),
  'icon-512-maskable.png': drawIcon(512, 24),
  'apple-touch-icon.png': drawIcon(180, 18),
}
for (const [name, png] of Object.entries(icons)) {
  writeFileSync(new URL(name, outDir), png)
  console.log(`Wrote public/icons/${name}`)
}
writeFileSync(new URL('../public/favicon.svg', import.meta.url), faviconSvg())
console.log('Wrote public/favicon.svg')
