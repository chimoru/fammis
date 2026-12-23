// Our own retro "coin" sound, made in the browser so that no audio file is needed:
// two short steps up and a last note that rings out.
const NOTES = [
  { frequency: 784, start: 0, length: 0.06 },
  { frequency: 1175, start: 0.06, length: 0.06 },
  { frequency: 1568, start: 0.12, length: 0.45 },
]
const VOLUME = 0.12

let context: AudioContext | null = null

/** Plays the coin sound. Call it from a tap: iOS only allows sound after one. */
export async function playCoinSound() {
  try {
    context ??= new AudioContext()
    // iOS pauses the context when the app has been in the background.
    if (context.state !== 'running') await context.resume()
    scheduleCoin(context)
  } catch {
    // The sound is only decoration: never let it get in the way of the task.
  }
}

function scheduleCoin(ctx: AudioContext) {
  for (const { frequency, start, length } of NOTES) {
    const from = ctx.currentTime + start
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'square'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(VOLUME, from)
    gain.gain.exponentialRampToValueAtTime(length > 0.1 ? 0.001 : VOLUME * 0.7, from + length)
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start(from)
    oscillator.stop(from + length)
  }
}
