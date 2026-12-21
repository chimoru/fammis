// Prepares a photo for upload: centre-crops to portrait 4:5, scales to
// 1024×1280 and encodes as WebP of roughly 100–120 KB. Runs in the browser, so
// multi-MB phone photos are never uploaded as they are.

export const IMAGE_WIDTH = 1024
export const IMAGE_HEIGHT = 1280
const TARGET_BYTES = 130_000

export async function processRecipeImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })

  // Centre crop to 4:5.
  const targetRatio = IMAGE_WIDTH / IMAGE_HEIGHT
  let sx = 0
  let sy = 0
  let sw = bitmap.width
  let sh = bitmap.height
  if (sw / sh > targetRatio) {
    sw = sh * targetRatio
    sx = (bitmap.width - sw) / 2
  } else {
    sh = sw / targetRatio
    sy = (bitmap.height - sh) / 2
  }

  const canvas = document.createElement('canvas')
  canvas.width = IMAGE_WIDTH
  canvas.height = IMAGE_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, IMAGE_WIDTH, IMAGE_HEIGHT)
  bitmap.close()

  // 1) The browser's own WebP encoder (Chrome, Firefox, Edge).
  let best: Blob | null = null
  for (const quality of [0.8, 0.7, 0.6, 0.5]) {
    const blob = await canvasToBlob(canvas, 'image/webp', quality)
    if (blob.type !== 'image/webp') break // Not supported (e.g. Safari): returns PNG.
    best = blob
    if (blob.size <= TARGET_BYTES) return blob
  }
  if (best) return best

  // 2) Fallback: WebAssembly WebP encoder, loaded only when needed.
  const { default: encode } = await import('@jsquash/webp/encode')
  const imageData = ctx.getImageData(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT)
  let buffer: ArrayBuffer | null = null
  for (const quality of [75, 65, 55, 45]) {
    buffer = await encode(imageData, { quality })
    if (buffer.byteLength <= TARGET_BYTES) break
  }
  return new Blob([buffer!], { type: 'image/webp' })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), type, quality)
  })
}
