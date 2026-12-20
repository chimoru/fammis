// Generates placeholder PWA icons (a white house on a teal background)
// as PNG files in public/icons. No dependencies: pixels are drawn by hand
// and encoded with Node's built-in zlib. Run with: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const TEAL = [0x0f, 0x76, 0x6e]
const WHITE = [0xff, 0xff, 0xff]

// Returns true if the point (x, y), in 0..1 coordinates, is part of the house.
function isHouse(x, y) {
  const roof = y >= 0.2 && y <= 0.48 && Math.abs(x - 0.5) <= (y - 0.2) * (0.33 / 0.28)
  const body = x >= 0.27 && x <= 0.73 && y >= 0.48 && y <= 0.8
  const door = x >= 0.44 && x <= 0.56 && y >= 0.6 && y <= 0.8
  return (roof || body) && !door
}

// scale < 1 shrinks the house towards the centre (safe zone for maskable icons).
function drawIcon(size, scale = 1) {
  const rows = []
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 3) // first byte = PNG filter type 0
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size - 0.5) / scale + 0.5
      const y = ((py + 0.5) / size - 0.5) / scale + 0.5
      const [r, g, b] = isHouse(x, y) ? WHITE : TEAL
      row.set([r, g, b], 1 + px * 3)
    }
    rows.push(row)
  }
  return encodePng(size, size, Buffer.concat(rows))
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
  'icon-192.png': drawIcon(192),
  'icon-512.png': drawIcon(512),
  'icon-512-maskable.png': drawIcon(512, 0.7),
  'apple-touch-icon.png': drawIcon(180),
}
for (const [name, png] of Object.entries(icons)) {
  writeFileSync(new URL(name, outDir), png)
  console.log(`Wrote public/icons/${name}`)
}
